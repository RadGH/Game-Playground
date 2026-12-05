# Planet Kit — one seamless planet, from your feet to orbit

**Status:** experiment, M5 built (2026-12-05): Tellmor and its moon Ossel, seamless from 2 m to orbit (M1), a painted
skyship (M2), the kits at ground level (M3, M3.5), on foot as a Tabard traveller (M4), and now **playing together**: make
a room, share its code / link / QR, and fly, land and walk with the others — their ships and travellers drawn smoothly,
on one shared world clock, with no time speed-up in a room (the owner's rule) and the **cruise drive** taking the
autopilot to Ossel in ~42 minutes instead of ~7 hours. Plan for all of it: [PLAN.md](PLAN.md).
**Play:** http://localhost:8401/planetkit/ on this PC (phone on the LAN: http://192.168.1.111:8401/planetkit/). For rooms,
start the room server first: `node planetkit/server/server.mjs` (ports 8700 ws / 8701 wss; local only, not deployed).
**Next:** M6 — polish and look (PLAN.md §3).
**Parked:** M6 (PLAN.md §3); open: the desktop near-ground cost (~11 ms, not under 9), no climb / board animation, the room
server has no package.json of its own yet (it borrows Oathwild's `ws`), no reconnect by itself, the fingerprint covers
the generator only. Not a game yet: no ☰ menu, What's new or accounts on purpose.

Owner, 2026-12-04: *"set up an experiment … a truly seamless transition from ground, atmosphere, low orbit, space. Like
No Man's Sky and Kerbal Space Program. No current plan for a game using this system, but it's something I want to nail
down properly."* His answers are in `agent/planetkit-checklist.md`; the plan follows them.

## Names

The planet is **Tellmor** and its moon is **Ossel** (owner 2026-12-04: original names; in `data/bodies.json`).

## What M2 adds (the ship)

- **One flight model from the ground to the moon** (`js/sim/ship.js`, pure and repeatable — same start and controls,
  the same flight to the last digit; no Math.sin / cos / exp in it, `js/sim/dmath.js` instead):
  - in thick air it flies like an arcade plane: the air swings the ship's path towards its nose, the wings hold it up
    once it is fast (above ~90 m/s), drag caps its speed;
  - the air thins with height (8 km scale height) and is gone by 70 km, so those helpers fade out by ~25 km and what is
    left is gravity and thrust — **real orbits** (leapfrog steps: an orbit holds within 0.1 % for 10 laps);
  - **the moon's pull takes over** inside its sphere of influence (~2,430 km round Ossel): the ship's position and speed
    are re-expressed relative to Ossel, with no jump (tested), and back again on the way out;
  - the moon goes round Tellmor on a real circular orbit (12,000 km, ~38.6 hours) in the equator plane;
  - **take-off and landing**: four lift thrusters push the ship straight up (14 m/s², more than Tellmor's 9.81), the ship
    stands on the ground until the engines lift it, touches down softly under ~3.5 m/s (harder counts as a hard landing),
    and levels itself on the ground. Tellmor's sea counts as solid for now (it floats; the Water Kit sea will plug into
    `js/sea.js`).
- **The autopilot** (`js/sim/autopilot.js`) uses only the player's controls: lift off → climb east, tipping over with
  height → coast to the top → round out a 100 km orbit → wait for Ossel to line up (~111° ahead) → one burn for the
  ~7-hour crossing → adjust the pass to 30–80 km → brake into orbit at the closest point → burn off the orbit → fall,
  braking on the main engine, then settle on the lift thrusters.
- **Time speed-up**: 1×, 4×, 25×, 100×, 1,000× — fast only while coasting above the air (4× in the air or when
  falling, 1× while the engines push).
- **Controls:**
  - keyboard: W / S nose down / up, A / D roll, Q / E turn, Shift / Ctrl engine up / down, Z / X full / off,
    Space / C lift up / down, T steady (hold this heading), comma / period time;
  - touch: the stick steers, an Engine slider, a Lift button (hold), Steady;
  - drag looks round the ship; the wheel or a pinch zooms from 9 m to 25,000 km.
- **The instruments**: speed, climb rate, the orbit's high and low points (or "leaving" on an escape path), engine,
  time speed-up, and what the autopilot is doing in plain words. The predicted path is drawn as a line once you are
  above 20 km.
- **The day**: the sun moves on its own, a whole day in 30 real minutes (whatever the time speed-up); the Time of day
  slider still sets it, and "The sun moves" can be switched off for testing.
- **Launch site**: near the equator (so the moon's orbit plane is reachable without a plane change), on land near a
  coast; the page opens there, in the ship.
- **The ship model**: see "Ship model" below.

## What M3 adds (the kits at ground level)

- **The planet pass** (`js/planetpass.js`, ~0.75 s once per seed, pure — the page and every worker run it and get
  the same answer): water flows downhill on a ~10 km grid over the whole sphere (priority flood from the sea, flow
  accumulation), giving ~150 rivers (~14,000 km) that wind (a smooth meander pinned at each grid point), get wider
  downstream (30–160 m) and never climb; ~120 towns on flat land by rivers or the coast (market town, farming village,
  frontier outpost, farmstead — House Kit presets), moved off any channel; ~100 roads joining near towns over land.
- **Carved and tinted into the one ground** (`js/planetgen.js`): river channels and their valleys cut into the
  heights (bed below the water, banks just above it, the valley widening with the land's height), towns' ground eased
  halfway level; rivers, roads and towns tinted into the ground colour by how much of a vertex they cover — a river is
  a ribbon near you, a line from 20 km, a faint thread from orbit; a town is a slightly-larger-than-life mark by day
  (owner: "a slight daytime exaggeration"). Both still morph exactly into their parents (tested), so no pops.
- **The near ground** (`js/near.js`, `js/nearplan.js`, `js/frame.js`): ~230 m chunks planned in the workers by the
  **Biome Kit's `planRegion`** with the planet's own biome map, in a flat local frame (x east, y up, z south) laid on
  the sphere so every kit works unchanged; Tree Kit trees, painted rocks, props and leaf piles drawn by `buildBiome`
  within ~210 m (full detail within ~100 m, the kit's light models beyond; Low: 150 m, light models), the **same trees** as cheap painted crowns
  out to ~1 km, then the biome colour. New chunks fade in (dithered) over the crowns that stood for them.
  Kept off rivers, roads, towns, the sea and the launch pad. **Fauna Kit** birds and small animals per chunk.
- **Rivers and roads near you** (`js/lines.js`): water ribbons at the carved water level (a painted water shader with
  ripples and sun glints until the Water Kit sea lands), packed-earth road ribbons pressed on the ground, simple plank
  decks where a road crosses a river.
- **Towns** (`js/towns.js`): see "Towns" below.
- **Look:** the land from orbit keeps its colour (richer biome colours, lighter haze from high up); the night side has
  a cool moonlight fill and a faint night sky instead of black.
- **Water:** the ship splashes down, floats and bobs on a gentle swell, and takes off from the water (`js/sim/env.js`).

## What M5 adds (playing together, 2026-12-05)

- **Rooms** (helper: `server/server.mjs` + `server/hub.mjs`, `js/net.js`, `js/netcodec.js`; README "Multiplayer (M5)"
  below): **Play together** in the side panel — **Make a room** (a 4-letter code, an invite link `…/planetkit/?room=CODE`
  and its QR) or type a code and **Join**; opening an invite link joins after the first view. The server keeps the room's
  clock (the moon stands where everyone sees it), checks every state (known bodies, speeds, no jumps, no time speed-up)
  and sends each player the others at 20 / 5 / 1 updates a second or a map dot every 15 s, by distance AND height.
  A generator fingerprint must match (same seed, same world).
- **The others** (`js/remote.js`, `js/multi.js`): their ships (the painted ship) and, on foot, their Tabard travellers
  with the walk / run / swim clips at their speed, ~120 ms behind for smooth motion, a name tag over each; a walker's
  ship stays where it was left. Landing, taking off, stepping out and boarding are sent as events.
- **No time speed-up in a room** (owner): the speed-up buttons go grey and the flight is held at 1× (the server refuses
  more too).
- **The cruise drive** (`js/sim/autopilot.js`, `data/bodies.json` `ship.cruiseAccel` 19.6 = 2 g): to the moon the
  autopilot now pushes steadily all the way — round the planet first if the moon is behind it, faster half way, slower
  the other half, holding against gravity — and arrives nearly at rest 60 km over Ossel, then lands as before: **~42
  minutes across, ~52 minutes pad to moon** (was ~7 hours of coasting). Alone, time may still run 25× faster on the way;
  in a room it doesn't. `cruiseAccel: 0` brings back the old path.
- **The walk run** now stops in the middle of the nearest real bridge deck (not a ford) for its picture
  (`m5walk-desktop-05-on-bridge.png`).

## M5 results (2026-12-05)

**Unit tests:** `node --test planetkit/tests/*.test.mjs` — 98, all passing (new: 11 room tests — the codec, deltas over
a 500-step flight exact to the cm, smoothing across the planet → moon boundary and through a jump, the four tiers, the
server's checks, two real clients on a real server — and the cruise trip: across in 42.1 minutes, pad to Ossel 52).

**Two players in one room** (`node planetkit/tools/together.mjs`: a desktop page makes the room, a phone-sized page joins
by the invite link; B climbs to ~760 m and comes back down, both step out, A walks up to B): each saw the other's ship
while flying and the other's Tabard traveller on foot, **0 errors** on both pages. Pictures:
`test-results/planetkit/together-A-sees-B-walking.png`, `together-B-sees-A-walking.png` (B came down on the sea: both
swimming beside B's floating ship), `together-A-sees-B-flying.png`.

**Bandwidth per player:** in that run 0.4–0.7 KB/s down and 0.2–0.4 KB/s up (JSON before compression). The bot soak
(`node planetkit/tools/netsoak.mjs`, 16 bots, `README` "Multiplayer (M5)" below): 1.5–3.3 KB/s down, 0.3–0.9 KB/s up
before compression; on the wire 0.4–1.0 KB/s each way — ground 1.0, climbing 0.6, 50 km 0.7, orbit 0.6, at Ossel 0.4 KB/s down.

**Flight with the cruise drive** (`tools/flight.mjs`, alone: time 25× on the way): pad → orbit → cruise → Ossel, landed on
both devices at 0.02 m/s, 0 errors, 10 minutes of real time each. **Walk run:** unchanged (0 m feet vs drawn ground),
and its bridge picture now stands on the deck (`m5walk-desktop-05-on-bridge.png`).

**Honest list:**
- **Local only:** the room server runs on this PC (`node planetkit/server/server.mjs`); not deployed (as asked). It borrows
  Oathwild's copy of the `ws` package; it needs its own package.json before it goes anywhere.
- **The server checks; it does not fly anyone's ship itself.** A changed page could still cheat within the speed limits.
- **The browser test covered the ground and low flight**; orbit and the moon were covered by the bot soak, not by two
  browsers.
- **No reconnect by itself** (joining again with the same code within 60 s gets the same seat).
- **In a room the trip to Ossel is ~42 minutes of real time** (no speed-up, by the owner's rule); a "shorter trips"
  world setting (moon closer) is planned, not tried.

## What M4 adds (on foot, 2026-12-05)

- **Step out / board:** when the ship has landed, **Step out** (or **F**, controller **B**) puts you beside it as a
  Tabard traveller (`js/hero.js`, helper: the dressing room's saved traveller if there is one, else a Trailwarden
  explorer with a cape; the new walk and run clips played at exactly the walking speed, jump start / air / land, wading
  with the arms out, swim and tread-water clips). Within 7 m of the ship, **Board the ship** takes you back in; take off
  as before. On Ossel too (no water there).
- **The ground you walk on is the ground that is drawn** (`js/drawnground.js`): the same grid points the ground mesh
  is built from, at the level the terrain draws there, and the same flat triangle under your feet — within 2 mm of the
  mesh (tested), where the smooth generator height was a few cm off. Under the sea the walker stands on the sea floor
  (the drawn sea surface is flat).
- **Walking** (`js/walk.js`, pure, tested): walk 1.6 m/s, run 5.2 m/s, jump 4.2 m/s up (~0.9 m), steps up to 0.55 m
  climbed and anything higher stops you; it walks round tree trunks, rocks and props (the Biome Kit's own colliders, the
  same plan the trees are drawn from), house walls, fences, wells, stalls and castle pieces (the House Kit's own collider
  boxes, `towns.colliders`, helper) and bridge parapets and piers (`crossings.colliders`); on a bridge it walks the
  deck's own walked line (`crossings.deckLevel`) and the Net Kit's graded ramps; water: wading 0.35–1.3 m deep (slower),
  deeper it swims with the head out (1.4 m/s, no jumping) — rivers at their carved level, lakes, the sea with its waves.
- **Camera and controls** (`js/onfoot.js`): a third-person camera behind and above the head that never goes under the
  ground; keys **W A S D**, **Shift** run, **Space** jump, drag or arrows to look, wheel closer / further; on phones the
  UI Kit stick walks (pushed all the way: run) with **Jump** and **Run** buttons; a controller: left stick walks, right
  stick looks, **A** jumps, **B** steps out / boards, a trigger runs.
- **Tabard townsfolk near you** (helper, `js/towns.js`): the townsfolk within 20 m (Low: 16 m) become real dressed
  Tabard people — up to 6 (Low: 3), each dressed for their job, faded in over their cheap figure; ~1 ms for 5 on desktop.
- **Brooks, streams and lakes** (helper; README "Brooks, streams and lakes" below): 684 channels instead of 152, 16 lakes,
  road tiers — so the Net Kit now chooses fords, stepping stones, timber, covered and stone bridges as well as viaducts.
- **The scene's lights follow the day where the camera is** (they followed the ship: trees went black when the camera was
  in daylight and the ship in the night).
- **Tried, not kept:** the outer near trees (100–210 m) as the painted crowns instead of Tree Kit trees (`?standins=1`):
  25 % fewer triangles at the pad but no lower frame time.

## M4 results (2026-12-05)

**Unit tests:** `node --test planetkit/tests/*.test.mjs` — 86, all passing (new: the drawn ground equals the mesh to
2 mm; the walker walks / runs / jumps, stops at trunks and high steps, climbs kerbs, stays on a deck over a river, wades
slower and swims with the head out; the hero's clip choice; lakes and streams; town colliders). Net Kit 29.

**The on-foot run** (`node planetkit/tools/walk.mjs`: step out → into the home town → over the nearest bridge → the
river → the sea → back to the ship → board → take off; ms with the GPU waited on):

| | Metres walked | Feet vs drawn ground (on land) | On a deck | Wading | Swimming | Into town | In town | Over the bridge | Errors |
|---|---|---|---|---|---|---|---|---|---|
| Desktop | 894 | **0 m** (506 metres checked) | 165 | 44 | 158 | 18.9 (p95 31) | 13.0 | 14.6 | 0 |
| Phone-sized | 877 | **0 m** (490) | 165 | 42 | 160 | 9.8 (p95 14) | 8.4 | 8.1 | 0 |

Both boarded and took off (590–605 m up after 12 s). ~96 % of the metres were on the finest ground patches.
**Sweep:** 0 errors, 0 cracks, 0 pops; desktop 2 m 12.8 / 200 m 10.2 / 5 km 6.7 / 300 km 4.0; phone-sized 9.6 / 6.8 /
3.7 / 2.9. **Landing near the town:** 0 errors, 0 cracks, 0 pops; desktop 400 km 6.2 … 60 m 10.6; phone-sized 3.7 … 7.9.
**Flight:** both devices landed on Ossel, 0 errors.
Pictures: `test-results/planetkit/m4walk-desktop-*.png` (step out, into town, in town, bridge, over the bridge, river,
sea, back, board, take off) and `m4walk-phone-*.png`; the hero's clips `hero-*.png`; townsfolk `towns-folk-tabard*.png`;
streams and lakes `streams-*.png`.

**Honest list:**
- **Running into a town costs most** (desktop 18.9 ms, p95 31): the town and its first Tabard townsfolk are being built
  as you arrive. Standing in the town: 13 ms desktop, 8.4 phone-sized.
- **No climb / board animation** (Tabard has none): you appear beside the ship and vanish into it.
- **Not run in the browser: stepping out on Ossel** (the code takes the moon's own ground and moving frame; untested).
- **The walker never climbs onto anything above 0.55 m** (crates, walls); house floors are inside the house colliders.
- **Into the sea** the scripted swim stops after 120 s (it swims ~160 m); fine for the check.
- The desktop pad is still ~11 ms (M3.5); the stand-in trial did not lower it.

## What M3.5 adds (polish, 2026-12-05)

- **Forests from altitude** (owner: "from ~1 km up the forest fades to flat green"):
  - `js/forest.js`: past the near crowns (~1 km) a forest is drawn as clumps of canopy — round domes the size of a
    group of trees, one instanced draw — in three rings that get sparser and bigger with distance (80, 170, 340 m
    apart) out to ~20 km (Low ~5.5 km). The clumps come from the workers per ~1.8 km tile (`planForestTile`), only
    where the ground says forest and never in towns or rivers.
  - The ground colour now carries a **canopy share** (its alpha, from the Tree Kit planting of each biome:
    `canopyOf`), and the ground shader paints that forest beyond ~450 m: lit crowns and dark gaps at 32 m and
    128 m, and from ~2 km up lighter and darker woods at 1 km and 4 km (their own 4 km wrap, so no seams) out to
    ~100 km; from orbit the biome colour with its own soft variation carries it. Each layer is read only at the
    distances it shows.
  - Every ring fades in and out over a band (dithered), the first where the near crowns fade out: no pops.
- **A lighter near ground:**
  - All near chunks share one set of tree draws (`js/treepool.js`): each kind of tree is one instanced draw for every
    chunk, its shape built once. Below High, one look per species and young / old trees use the mature shape at their
    own height. Tree draws at the pad: 222 → 91.
  - The ground's 200-odd patches now send only their own five numbers to the GPU after the first one (the air, sun and
    light ones were re-sent for every patch).
  - The level of detail is chosen again every 90 frames when nothing moved (was every 8).
  - A half-size sky pass was built and measured (`?halfsky=1`): no gain here — the sky is only worked out where the
    ground left the screen empty, so it is off by default. Half-size clouds were not built (they cost 0.3–0.8 ms).
- **Bridges** (Net Kit, `js/crossings.js`): every place a planet road crosses a planet river (156) is planned by the
  Net Kit in a ~640 m frame there, with the pass's river and road **pinned** (the Net Kit's new pinned mode — its own
  tests prove nothing changes without it); the kit chooses the bridge and the House Kit builds it within ~2 km. Roads
  stop at the deck and follow the kit's graded ramps (`js/lines.js`). The road and river ribbons now face up (they
  were wound face-down) and are drawn both sides.
- **Water Kit** (`js/sea.js`, `js/seawave.js`): the sea round the camera (1.6–3.6 km by tier) is a patch of Water
  Kit water in its sea style for the climate there (tropical lagoon, temperate, cold northern), fading into the
  ground's far sea; rivers wear the kit's river style for their biome (depth from the middle to the banks, flow
  downstream). Its waves are laid in a fixed ~15 km tile frame, and the ship floats on the very same numbers (the kit's
  wave sums redone with the flight sim's own sine, so a flight stays the same on every machine). A splashdown rings the
  water. River mouths no longer raise sand ridges in the sea.
- **Castles** (`js/towns.js`, helper): a House Kit keep, bailey and walls on the most prominent rise 0.6–2 km from the
  home town and every market town that has one (10), off rivers and roads; real near, stand-in blocks mid, keep lights
  at night.
- **Townsfolk** (`js/towns.js`, helper): the Schedule Kit runs the nearest town's day in a second worker once you are
  within ~1.2 km; 30 people (12 on Low) walk within 400 m of the town, the clock from the sun there. Bodies are one
  instanced low-poly painted figure (Tabard bodies cost ~4.5 ms for 48 — too much here).
- **First view ~8 s** (was ~18 s): while the cover is up the workers build only the ground, nearest first, never waiting
  for the page; the page shows once the ground within 4 km is final and the rest in broad strokes; the trees, towns
  and water stream in after (they fade in).

## Brooks, streams and lakes (2026-12-05)

- **Narrower water** (`js/planetpass.js`): the drainage now keeps every channel from ~600 km² of land (was ~2,500):
  **brooks** 3–8 m wide (0.4–0.6 m deep), **streams** 8–28 m, **rivers** 28 m and up, all one list (`pass.rivers`, each
  with a `kind`). Width and depth grow downstream; a tributary keeps its own width to the point where it joins (it
  used to widen into the bigger river over its last 10 km); it never climbs and meets the bigger water at or under
  its level. About 680 channels, ~42,600 km (was ~150, ~14,400 km).
- **Lakes** (`pass.lakes`, `pass.lakeNear(dir)`): the 16 deepest basins the drainage filled, at least 40 km apart, each
  get a lake in the bottom, on the river through it: from the river's lowest point there the land under a rising level
  is taken (on a 100 m grid), lowest first, until 9, 3.5 or 1.4 km² (the biggest that closes before it spills over a
  pass); its shore is that land's edge with a small wobble. Every river reaching it must arrive at its level, else the
  lake is lowered (and shrinks) to the river. The rivers stop at the shore and a new river leaves from the outlet at
  the lake's level. 1.4–9 km² each, ~80 km² in all, 35 m to 3,300 m up.
- **Carved and tinted** (`js/planetgen.js`): the bed below the level inside (the land's own deeper ground kept), a beach
  from the shore, a low rim where the land beside it lies lower (a river's channel cuts through it); the far ground
  shows the lake as water colour (darker where deep) with no forest. Brooks carve narrower valleys. On land a dip
  beside a channel now gets its banks (the water never stands over the land between a river's points).
- **Near the camera** (`js/lakes.js`): each lake within ~3 km (Low 2 km) is a Water Kit surface in its lake style for
  the biome there (clear mountain, glacial, lowland, peat tarn…) at the lake's level, fading into the far ground.
- **The ship floats on lakes** (`js/sim/env.js`: the lake's level inside one); planting, forest clumps, towns, roads and
  the pad keep off them.
- **Ways get tiers**: market town ↔ market town a highway, a farmstead or outpost at either end a track, the link to a
  town's second-nearest one step humbler (a road becomes a track, a track a footpath). Where a track or a footpath meets
  a river (28 m+) the Net Kit plans a road bridge. So the 210 crossings (was 156) now get (all planned, `FULL=1`):
  127 stone viaducts, 42 fords, 17 timber bridges, 14 stepping stones, 4 covered bridges, 4 stone bridges, 2 footbridges.
- **Pass time** ~1.3 s (was ~0.75 s), in every worker and on the page.

## M3.5 results (2026-12-05)

**Unit tests:** 65 in `node --test planetkit/tests/` (new: forest tiles and the canopy share, the sea surface = the
Water Kit wave to 1e-9 m and the ship floats on it, crossings), Net Kit 29 (5 new pinned-mode tests: unchanged without
it, by fingerprint), Water Kit 13 — all passing.

**Look** (`node planetkit/tools/look.mjs`, desktop Medium 1280 × 720 / phone-sized Low 390 × 844, ms with the GPU
waited on — this adds ~1.5–2 ms a frame over normal play; the machine was shared with other helpers' jobs, so numbers
moved by ~1 ms between runs):

| | First view | Pad (rainforest) | Forest 1 km | 3 km | 12 km | 40 km | Orbit 180 km | Sea 6 m | Sea 120 m |
|---|---|---|---|---|---|---|---|---|---|
| Desktop | 8.3 s (was ~18) | 10.8 (p95 13.2; was 12–16, p95 22) | 8.2 | 7.9 | 6.9 | 6.5 | 6.3 | 11.4 | 11.4 |
| Phone-sized | 8.5 s | 8.1 (p95 8.7) | 4.3 | 4.1 | 3.7 | 3.4 | 3.4 | 5.4 | 5.0 |

Pad draws 383 (tree draws 222 → 91), 4.0 M triangles; the near ground's own CPU work 0.2–0.9 ms, the ground's
level-of-detail work 0.5 ms.

**Altitude sweep** (`tools/sweep.mjs`): 0 errors, 0 crack pixels at six views, 0 pop spikes (worst step 1.42× / 1.56×)
on both. Desktop 2 m 13.7 (p95 20.8 — that view looks across the forest to the horizon), 200 m 11.5, 5 km 6.6, 50 km
5.6, 300 km 4.0, 2,000 km 3.9; phone-sized 8.3, 7.1, 3.6, 3.2, 2.8, 3.2.
**Land near a town** (`tools/landing.mjs`): 0 errors, 0 cracks over the town, 0 pop spikes (worst 1.17× / 1.45×).
Desktop 400 km 6.1, 60 km 7.4, 12 km 8.8, 3 km 9.8, 900 m 10.0, 250 m 8.9, 60 m 10.7 (p95 13.1); phone-sized 3.9, 4.2,
4.4, 5.1, 5.0, 7.1, 8.4. Strip: `test-results/planetkit/m35landing-desktop-strip.png` — forest from 900 m to 60 km.
**Scripted flight** (`tools/flight.mjs`): both devices flew pad → orbit → Ossel and landed (touchdown 0.02 m/s), 0 errors.

Pictures (`test-results/planetkit/`): `m35-desk-forest-1k.png`, `-3k`, `-12k`, `-40k`, `m35-desk-sea-low.png`,
`m35-desk-sea-high.png`, `m35-desk-bridge-top.png`, `m35-desk-bridge-low.png` (a stone viaduct over the river, side on),
`m35-desk-pad.png` and the same with `phone`; towns: `towns-castle*.png`, `towns-folk*.png` (`tools/towns.mjs`).

**Honest list:**
- **Desktop near the ground is ~11 ms, not under 9.** The trees are now one shared set of draws and the ground sends far
  less to the GPU, but the rainforest pad still draws 4 M triangles in ~380 draws. The rest of the frame (ground shading,
  clouds, towns, ship) is spread thin; no single part is over ~2 ms. Phone-sized Low is 8 ms. Next levers: Tree Kit
  impostor cards for the outer near trees, fewer ground patches at Medium (64 × 64 patches), clouds at half size.
- ~~Every bridge is a stone viaduct~~ and ~~no lakes yet~~: see "Brooks, streams and lakes".
- **Far forest from 3 km** reads as forest but still a little regular (clumps of one shape); the painted canopy carries
  12 km and up.
- **Sea foam** shows as small blocky white patches close up (the Water Kit's crest foam); a few 1-pixel bright
  sparkles in the sun's path.

## M3 results (2026-12-04)

**Unit tests:** 51 in `node --test planetkit/tests/`, all passing — new: the planet pass (same everywhere; rivers never
climb and end at the sea or a bigger river; the bed lies below the water; towns on land, clear of rivers; roads on
land), patches with rivers and towns still morph exactly into their parents (positions and colours), the local frame
stands things on the drawn ground to 0.1 mm, near planting is repeatable and keeps off rivers / roads / towns / the pad,
the ship floats, bobs and takes off from the sea, the grounded camera always sees the patch under it; and the towns
(8: plans repeat, houses inside the town and off roads / rivers, lights on house walls, blocks = footprints).

**"Land near a town" sweep** (`node planetkit/tools/landing.mjs`, from orbit straight down onto the home town — a
riverside market town in the rainforest; desktop Medium / phone-sized Low, ms average with the GPU waited on):

| Height | 400 km | 60 km | 12 km | 3 km | 900 m | 250 m | 60 m |
|---|---|---|---|---|---|---|---|
| Desktop | 3.0 | 3.4 | 4.0 | 7.7 | 9.8 | 12.5 (p95 19.6) | 8.5 (p95 13.2) |
| Phone-sized | 3.7 | 3.9 | 3.9 | 4.3 | 4.3 | 6.8 (p95 11.4) | 8.2 (p95 12.5) |

0 errors, **0 crack pixels** over the town (3 km, 400 m, 80 m), **0 pop spikes** on the descent from 120 km to 60 m
(worst step 1.23× / 1.58× its neighbours). Pictures: `test-results/planetkit/landing-desktop-strip.png`,
`landing-phone-strip.png`.

**Altitude sweep** (M1 checks): 0 errors, 0 cracks, 0 pop spikes on both. Desktop 2 m 13.6 ms (p95 21.8), 200 m 13.4
(p95 28.0), 5 km 6.7, 50 km 5.7, 300 km 4.1, 2,000 km 3.9; phone-sized 9.3 (p95 15.2), 6.2, 3.6, 3.3, 2.8, 3.0.
**Scripted flight** (pad → orbit → Ossel): both landed on Ossel, 0 errors.
**After a last trim of the near ring** (Medium 210 m / full detail 100 m / density 0.5; Low 150 m / 0.35): the pad in the
rainforest 12.0 ms desktop (p95 22.1), 9.2 phone-sized (p95 14.8); 60 m over the town 13.5 desktop (p95 26.5), 8.6
phone-sized (p95 12.9). Night views: `test-results/planetkit/final-desktop-night600m.png`, `final-desktop-night400km.png`.

**Honest list:**
- **Frame cost near the ground in the rainforest is over budget on desktop** (12–14 ms average, p95 up to ~26 ms):
  the densest biome, thousands of Tree Kit trees, shrubs and props in ~650 draws on top of the ~9 ms the ground, sky
  and clouds already cost at 2 m. Phone-sized Low is 8–9 ms there. Next: merge the Biome Kit's per-chunk props into
  fewer draws, instance trees across chunks, and the half-resolution sky / clouds from M6.
- **"Pale grey land" was a bug, now fixed:** the ground shader measured "up" from the camera instead of the planet's
  centre, so most of the ground read as steep rock, pale under the haze. With that fixed, plus richer biome colours
  and a lighter haze from high up, the land keeps its colours from orbit.
- **The night side:** a cool moonlight fill on the ground and clouds and a faint night sky inside the air — dark, not
  black; towns' lights show from orbit.
- **Seams that are fades, not swaps:** near chunks fade in over the crowns that stood for them; crowns fade out with
  distance (so from above ~1 km the forest is its ground colour); the town's blocks fade into the real houses.
- **Not done in M3** (PLAN.md §3 M3 "Not done"): Net Kit regions with pinned ends and its House Kit bridges (simple
  plank decks instead), the Water Kit sea / lakes / rivers (not committed: `js/sea.js` hook; our own water ribbon and
  sea shading meanwhile), a castle, Schedule / Crowd Kit townsfolk, the Biome Kit's painted ground near the camera.
- **The first view takes ~18 s** behind the cover (the pad is in a dense forest; trees and the town are built and their
  shaders prepared before the page shows).

## Towns (`js/towns.js`)

Every pass town is one House Kit settlement plan (its preset at its seed, turned in 5° steps and shifted up to 16 m
until no house stands on a pass road or river — 114 of 120 clear completely; the rest leave one or two lots as open
yards), drawn the same way at every distance:
- **Near** (2.5 km desktop, 1.8 km Low): the real House Kit town on the drawn ground, in 32 m pieces on the kit's one
  painted material, planned in its own worker and added ~2.5 ms a frame; its windows light up on the kit's own schedule.
- **Mid** (to 25 km, 14 km on Low): one wall box and one roof prism per house, sitting just inside the real walls, in
  each house's measured wall and roof colours — two draws per town; a half-second dithered fade swaps them for the
  real town, so it does not pop.
- **Orbit**: the ground's town mark by day (a little larger than life), and **night lights** for every town in one
  draw (1–4 per house on its walls, each with its house's own lights-on and bedtime, plus a soft glow per town), fading
  in as the sun sets there and out near the camera where the real windows take over.
- `createTowns({ THREE, scene, gen, quality, finestSpacing })` → `update(cam, sunDir, now)`, `warm(...)`, `stats`,
  `nearestTown(cam)`, `plan(town)`; the pure half (`planTown`, `townLights`, `townImpostors`, …) runs in node / a server.
- Not done: castles (the presets have no room for a keep yet), stand-ins for walls and market stalls (houses only),
  Schedule Kit townsfolk (not cheap enough yet).
- Look: `node planetkit/tools/towns.mjs` → `test-results/planetkit/towns-*.png` (near, mid, swap, night from 2 / 8 km
  and orbit, desktop + Low).

## M2 results (2026-12-04)

**Unit tests:** 35 in `node --test planetkit/tests/` (M1's 19 + 10 flight + 6 ship model), all passing. The flight tests:
deterministic maths; the moon's orbit; a circular orbit holds within 0.1 % for 10 laps round Tellmor and round Ossel;
crossing into Ossel's sphere keeps the same place and speed (no jump) and back out again; the air thins away by 70 km
and above it energy is kept exactly; arcade flight in thick air (the path follows the nose, wings hold it level);
take-off and soft landing on both bodies; **the whole trip ground → 100 km orbit → Ossel landing** on the autopilot;
**back down from orbit to Tellmor**; same controls → the same flight, bit for bit.

**Scripted flight in the browser** (`node planetkit/tools/flight.mjs`): desktop and phone-sized both flew launch pad →
orbit → Ossel and landed (touchdown 0.02 m/s), **0 errors**, 6.8 minutes each with time sped up. Frame cost per stage,
ms average / p95 (GPU waited on; phone-sized = 390 × 844 on Low on this PC's GPU):

| Stage | Desktop, Medium | Phone-sized, Low |
|---|---|---|
| On the pad (ground, ship close) | 9.3 / 11.4 | 6.0 / 7.6 |
| Climbing: 85 m · 1.5 km · 12 km · 45 km | 7.8 · 6.3 · 5.5 · 4.9 | 5.4 · 4.1 · 3.5 · 3.2 |
| 100 km orbit, waiting for Ossel | 6.0 / 8.3 | 4.0 / 5.3 |
| Crossing; near Ossel | 4.3–4.8; 2.8–2.9 | 3.2–3.3; 2.4 |
| Braking into orbit, coming down | 4.4–4.7 | 3.1–3.2 |
| Landed on Ossel | 10.1 / 12.3 | 7.3 / 9.0 |

Pictures: `test-results/planetkit/flight-desktop-strip.png`, `flight-phone-strip.png` (17 stages each) and one per stage.

**The altitude sweep again** (M1 checks, with the ship and the M2 changes): 0 errors, 0 crack pixels at every view on
both, 0 pop spikes (the pop scan now hides the clouds: flying through a cloud layer is a real change of picture, and the
scan judges the ground). Desktop Medium: 2 m **9.1 ms** (was 10.4), 200 m 6.7, 5 km 5.8, 50 km 5.1, 300 km 3.5, 2,000 km
3.6. Phone-sized Low: 5.7, 3.8, 3.2, 3.0, 2.5, 2.8 ms.

**The 2 m trim:** measured, not guessed — fewer ground triangles (K 1.8 → 1.6, one-level-coarser variants) changed the
2 m frame by only ~0.5 ms; the big costs are per-pixel: the cloud shells over the sky half of the screen (~2 ms) and the
sky pass. Done: Medium and Low draw one cloud shell (High keeps two), clear sky in the cloud shader stops after the first
noise, the moon's finest level matches the planet's spacing. Result 10.4 → 9.1 ms: **still over the 8 ms target**. Next
step if wanted (M6): clouds and sky at half resolution.

Known: the first view now opens on the ground in the ship, so it takes ~16 s to build behind the cover (was ~4 s from
orbit); landed on Ossel is the most expensive view (10 ms desktop) because its close horizon is all fine ground.

## Ship model

The player's skyship is a stout two-seat craft that takes off straight up: 12.97 m long, 8.36 m wingspan, 5.19 m tall,
8,375 triangles, one hand-painted 1024 texture (half size on Low). It has stubby wings, a big rear engine bell, four
downward lift pods (two under the wings, one at the nose, one at the tail), a glass canopy, a hatch on the left and four
legs with round feet. It is built in code (Blender, the Vehicle Kit's shape helpers, clean meshes, a Tabard-style UV
layout) and painted by Codex over a five-view clay sheet, then projected back onto the model — the Vehicle Kit's route.
No fal.ai money was spent.

- **Use it:** `const { group, sockets, size, tris } = await loadShip({ quality })` from `js/shipmodel.js`. Origin on the
  ground between the feet, nose along +z, +x = the pilot's left, metres. `group.userData.setFlame(main, lift)` (0…1) shows
  the rear plume and the four lift plumes. Sockets: `engines`, `lifts`, `feet`, `cockpit` (pilot's eyes), `hatch` (on
  the ground by the left hatch), `bounds`. `js/shipview.js` places it each frame and lights it (sun + sky fill).
- **Files:** `models/ship.json` + `ship.bin` + `ship.png` (+ `ship-low.png`); the clay sheet, the painting and its
  prompt in `ref/ship/`.
- **Rebuild** (from `D:playgroundplayground`; Blender goes through the machine-wide lock):
  1. `node tools/browser-guard.cjs run -- <blender> -b -t 4 --python planetkit/tools/ship/ship_build.py` — shape + UVs;
  2. `python planetkit/tools/ship/ship_views.py` — the five-view clay sheet;
  3. `node planetkit/tools/ship/paint.mjs --again` — Codex paints it (free), with the alignment check
     (`fal-paint.mjs` is the paid fallback: FLUX Kontext, US$0.04, logged as `planetkit-ship`, capped at US$1);
  4. `python planetkit/tools/ship/ship_bake.py ship --size 1024` — the painting onto the model;
  5. `python planetkit/tools/ship/ship_pack.py` — the model files.
  Blender's own Python for the `python` steps; the shape helpers come unchanged from `vehiclekit/tools/blender/vk_lib.py`.
- **Check:** `node --test planetkit/tests/ship.test.mjs`; pictures: `node planetkit/tools/ship/shot.mjs` →
  `test-results/planetkit/ship-*.png`.
- Known: the feet's middle sits 0.6 m towards the tail of the origin; the belly is seen by no paint view, so it carries
  its material's average colour (plainer than the sides); the wing lift plumes reach the ground while landed.

## What M1 does

- **One world, one camera, nothing swapped.** The ground at 2 m and the blue ball from 2,000 km are the same patches
  of the same generator at different detail. Every change of detail is a morph over distance; a split or merge of
  patches changes nothing on screen (tested).
- **Precision:** world positions are full-precision numbers (metres from the planet's centre); the three.js camera
  never moves from 0,0,0 and everything is drawn relative to it, so the ground is steady at 2 m and at 12,000 km.
  One logarithmic depth buffer covers 0.1 m to the moon.
- **The ground:** six cube faces, each a quadtree of 32 × 32 patches built in workers (2 on phones, 3–4 on desktops).
  Patches split by distance, neighbours stay within one level, a patch splits only once all four children are built
  (no holes while streaming), patches behind the horizon are skipped. Each vertex carries its own shape, normal,
  colour and true height *and* its parent's, and slides between them; edges next to coarser patches lock to the
  coarser shape, and a short skirt hangs under every edge.
- **The generator** (`js/planetgen.js`, pure, seeded, no trig — the same numbers in node, a worker and every browser):
  warped continents (~40 % land), ridged mountain belts (peaks ~6–7 km), hills, fine bumps down to 0.75 m; a climate
  per spot (latitude, height, moisture, magic, aura, coast, volcanic) handed to the **Biome Kit's `pickBiome`** — the
  planet's biome map *is* the Biome Kit choosing (36+ of its 46 biomes appear, fantasy ones in patches). Far colours
  are each biome's ground colour. Sea drawn at sea level with the true depth kept, so coasts are sharp at any distance.
- **The moon:** the same patch system with its own generator — dark plains, bright highlands, craters at nine sizes.
- **The air** (`js/atmosphere.js`, `js/shaders.js`): single scattering (air, haze, a little ozone) with a sun-light
  table worked out once, a soft fill for bounced light; the sky as one full-screen pass, the haze on the ground worked
  out per vertex (cheap on phones). Painterly numbers in `data/bodies.json`.
- **Clouds:** two thin shells (2.6 km and 4.2 km), shapes from noise per pixel, lit and hazed by the same air, fading
  when you fly through a layer.
- **Space:** a fixed star sphere with a galaxy band, the sun as a disc reddened by the air, the moon behind the air.
- **Near-ground detail:** a tiling noise picture mixed into the ground within 400 m (Biome Kit planting comes in M3).
- **The camera:** heading/pitch over the local horizon, speed follows height. WASD move, Q / E down / up, Shift faster,
  drag or arrows to look, wheel for height; on a phone: drag to look, the stick to move, pinch or the slider for height.
  Buttons: Descend to the ground (45 s from wherever you are to 2 m), Climb to orbit, Look at the moon, New landing spot.
  Sliders: height (2 m … 30,000 km, log scale), time of day, cloud cover.
- **Tiers** (`js/tiers.js`): Low (phones) / Medium / High — how early patches split, the finest level (0.9 / 0.45 /
  0.22 m between points), workers, pixel ratio, air steps, cloud layers of noise, stars. Phones start on Low; the
  choice is remembered per device.
- **Shader warm-up:** the first view is built behind a cover and every shader warmed (`shared/shader-warm.js`) before
  the page shows; after that there is never another loading screen.

## Files

| File | What it does |
|---|---|
| `js/sphere.js` | the cube-sphere: faces, (face, u, v) → direction, the inverse, patch rectangles and sizes |
| `js/noise.js` | seeded 3D simplex noise with integer hashing only (same numbers everywhere) |
| `js/planetgen.js` | the planet: `heights(dir, spacing)`, `heightAt`, `climate`, `biomeAt`, `colorAt` |
| `js/moongen.js` | the moon: same door, craters + plains |
| `js/chunk.js` | one patch as plain arrays: positions, parent positions (morph), normals, colours, true heights, edge flags, skirts |
| `js/lod.js` | which patches to draw: split rule, morph bands, horizon cull, neighbour masks, build requests |
| `js/worker.js`, `js/pool.js` | building patches off the main thread |
| `js/terrain.js` | one body's patches on the GPU, placed relative to the camera each frame; the shared ground material |
| `js/atmosphere.js` | the sun-light table and the shared air uniforms |
| `js/shaders.js` | GLSL: air, ground, sky, clouds (3D noise: Ashima / McEwan, MIT), stars |
| `js/sky.js` | the sky pass, stars, cloud shells |
| `js/camera.js` | the free-flight camera (full precision) |
| `js/spot.js` | a good starting spot (land near a coast and mountains), seeded |
| `js/page.js` | the review page + `window.planetEye` (state, view, settle, measure, popScan, crackScan, ship, draw, tune) |
| `js/sim/system.js` | the two bodies as physics: gravity, the moon's orbit at any time, its sphere of influence |
| `js/sim/ship.js` | the flight model (pure, repeatable): arcade air → real orbits, ground contact, landing, sphere switches |
| `js/sim/orbit.js` | orbit maths: elements, high / low points, time to them, the path for drawing |
| `js/sim/autopilot.js` | the autopilot (orbit, moon trip, landing) and `flyProgramme` for tests |
| `js/sim/dmath.js` | sin, cos, exp in plain arithmetic (the same last digit in every browser and on a server) |
| `js/flight.js` | the ship on the page: controls, time speed-up, chase camera, instrument numbers |
| `js/shipmodel.js`, `js/shipview.js` | the painted ship model and its placing / lighting / flames |
| `js/sea.js`, `js/seawave.js` | the near sea drawn by the Water Kit, `planetWater` (a kit material made to work on the planet); the sea surface as numbers for the ship |
| `js/forest.js` | forests from 1 to 20 km: canopy clumps per tile (planned in the workers) |
| `js/treepool.js` | one shared set of Tree Kit draws for every near chunk |
| `js/crossings.js`, `js/crossworker.js` | bridges: road × river crossings, the Net Kit's pinned plan per crossing (worker), House Kit bridges drawn |
| `js/planetpass.js` | the planet pass: drainage → rivers, streams and brooks, lakes, towns, roads (by tier); fast lookups (`riverNear`, `lakeNear`, `roadNear`, `townNear`) |
| `js/lakes.js` | lakes near the camera: Water Kit surfaces at each lake's level |
| `js/frame.js` | a flat local frame on the sphere (x east, y up, z south) with the drawn ground, biome, water, where not to plant |
| `js/nearplan.js`, `js/near.js` | near chunks: Biome Kit planning in the workers; Tree Kit trees, rocks, props, grass, Fauna Kit animals; far crowns |
| `js/lines.js` | river water ribbons and road ribbons near the camera |
| `js/towns.js` | towns: House Kit near, painted blocks mid, night lights from orbit (also runs as its own worker) |
| `js/sim/env.js` | the world as the flight sim sees it: ground, sea swell, rivers, lakes |
| `js/tiers.js` | quality tiers |
| `js/drawnground.js` | the ground exactly as drawn (the mesh's own triangles) for feet |
| `js/walk.js` | walking (pure): speeds, steps, jumps, colliders, decks, wading, swimming |
| `js/onfoot.js` | on foot on the page: step out / board, the hero, the third-person camera |
| `js/hero.js` | the player's Tabard body and its clips by speed (helper) |
| `js/lakes.js` | lakes near the camera, drawn by the Water Kit (helper) |
| `js/multi.js`, `js/remote.js` | playing together on the page: the room panel, the room's clock, the others' ships and travellers |
| `js/net.js`, `js/netcodec.js`, `server/` | the room client, the shared codec, the room server (helper) |
| `tools/together.mjs` | two players in one room (desktop + phone-sized): fly, land, walk, see each other |
| `tools/netsoak.mjs` | bots in a room: bytes per second per player at each height (helper) |
| `tools/walk.mjs` | the on-foot run: step out → town → over a bridge → river → sea → back → board → take off |
| `tools/hero.mjs` | the hero's clips on a flat ground (helper) |
| `data/bodies.json` | planet and moon: radius, seed, relief, air, clouds, orbit |
| `tools/sweep.mjs` | the altitude sweep (screenshots, frame times, cracks, pops) |
| `tools/flight.mjs` | the scripted flight in a browser: pad → orbit → moon landing, a picture per stage, frame times |
| `tools/landing.mjs` | the "land near a town" sweep: orbit → the home town, pictures, frame times, cracks, pops |
| `tools/towns.mjs` | pictures of one town at every distance, day and night |
| `tools/ship/` | the ship's Blender build, clay sheet, painting, bake and pack |
| `tools/probe.mjs` | one quick look at given heights |
| `tools/look.mjs` | the M3.5 look: first-view time, pad cost, forests from 1–40 km, the near sea, a bridge |
| `tools/crossings.mjs` | pictures of the bridge nearest the home town |
| `tools/survey.mjs` | land share, height spread, biome shares, generator speed |

## Using it from code

```js
import { BODIES } from '../../planetkit/js/data.js';
import { makePlanetGen } from '../../planetkit/js/planetgen.js';
const gen = makePlanetGen(BODIES.planet);
gen.heightAt([0, 0, 1]);                 // metres above sea level, straight out along +z, full detail
gen.biomeAt(0, 0.5, 0.866);              // a Biome Kit id (null under the sea)
```

The page itself: `window.planetEye.view({ alt: 5000, pitch: -0.2, hour: 18 })`, `await planetEye.settle()`,
`await planetEye.measure(3)` → frame cost with the GPU waited on, `await planetEye.crackScan()`,
`await planetEye.popScan({ from: 400000, to: 3 })`.

## Tests

- `node --test planetkit/tests/` — generator (determinism + fingerprint, parent heights, detail by spacing, land share,
  the biome map is `pickBiome`, colours from the biome table, cube-face seams to the bit), patches (a fully morphed child
  lies exactly on its parent — planet and moon, coarse and fine; no gap next to a coarser neighbour, also across a
  cube-face seam; skirts deep enough), choosing (finest under the camera, neighbours within one level and marked,
  every child vertex fully morphed at the split distance, nothing behind the horizon, split only when built, patch
  budgets per tier). `lakes.test.mjs`: brooks / streams / rivers sized right, never climbing, joining bigger water at or
  under its level; each lake's bed under its level, its shore at it, an outflow from the water, inflows at its level, no
  town / road / pad in it, the ship floats on it, the same lakes to the bit, a patch over a shore still morphs exactly.
  `crossings.test.mjs` prints the bridge kinds (`FULL=1`: all 210 crossings, ~2.5 min).
- `node planetkit/tools/sweep.mjs` — the browser sweep (takes the machine-wide browser lock): desktop 1280 × 720 and
  phone-sized 390 × 844 (Low): screenshots at 2 m, 200 m, 5 km, 50 km, 300 km, 2,000 km and a strip of all six
  (`test-results/planetkit/sweep-<device>-strip.png`), frame cost per height, the crack detector at six views, the pop
  detector over a descent from 400 km to 3 m, zero errors.

## M1 results (2026-12-04, `node planetkit/tools/sweep.mjs`)

Frame cost = one frame with the GPU waited on (`planetEye.measure`, 3 s each), on this PC (RTX 3080 Ti). "Phone-sized" is a
390 × 844 page at 3× on the Low tier **on this PC's GPU — not a real phone** (PLAN.md §5 question 1).

| Height | Desktop 1280 × 720, Medium: ms (p95) · triangles · draws | Phone-sized, Low: ms (p95) · triangles · draws |
|---|---|---|
| 2 m | 10.4 (12.7) · 992 k · 370 | 6.2 (7.9) · 534 k · 203 |
| 200 m | 8.2 (9.9) · 473 k · 167 | 4.5 (6.0) · 232 k · 85 |
| 5 km | 7.4 (8.3) · 260 k · 84 | 3.7 (4.5) · 96 k · 32 |
| 50 km | 6.0 (6.6) · 201 k · 61 | 3.3 (3.9) · 81 k · 26 |
| 300 km | 3.8 (4.1) · 135 k · 35 | 2.6 (3.0) · 60 k · 18 |
| 2,000 km | 4.5 (4.8) · 158 k · 44 | 3.2 (3.4) · 66 k · 20 |

- Cracks: **0** magenta pixels at six test views on both (2 m, 200 m, 5 km, 50 km, 300 km looking down, 1.5 km across).
- Pops: descent 400 km → 3 m in 160 (desktop) / 110 (phone) steps: **0 spikes**; the worst step changed the picture
  1.17× (desktop) / 1.44× (phone) as much as its neighbours (a pop would be several times).
- Errors: **0** on both. First view ready behind the cover in ~4 s.
- **First real-device result (owner, 2026-12-04, his iPhone, Low tier): "very smooth on iPhone at all levels."** There is
  headroom for M2/M3 content on phones; keep measuring each milestone on the phone.
- Pictures: `test-results/planetkit/sweep-desktop-strip.png`, `sweep-phone-strip.png` and one per height.

What it does not do yet (honest list): the ground at walking height is plain (smooth biome colour + a noise picture —
Biome Kit planting, Water Kit sea and rivers arrive in M3); the night side is near black (no moonlight fill yet);
from orbit the land reads paler than the biome colours (the air's haze over tan land); the sea has no waves; on Medium
the desktop frame at 2 m (10.4 ms) is over this plan's 8 ms target — still 60 fps here, but it is the first thing to
trim (fewer triangles near the ground or a cheaper ground haze).

## Credits

3D simplex noise in the cloud shader: Ian McEwan, Ashima Arts and Stefan Gustavson, webgl-noise (MIT licence). The
CPU noise (`js/noise.js`) is our own version of Stefan Gustavson's public-domain simplex noise. Everything else is ours.

## Multiplayer (M5)

**Start the server** (off by default, like every game server; nothing is saved, rooms live in memory):
`node planetkit/server/server.mjs` → `ws://<this PC>:8700/ws`. Add `--https-port 8701` for the https pages on the LAN
(the playground's self-signed certificate in `tools/certs/`). Ports **8700** (ws) / **8701** (wss); 8702 / 8703 kept for
a stable copy. `GET /healthz` → ok, `GET /status` → rooms, players and bytes per second per player. It borrows the `ws`
package from Oathwild's `node_modules` (Planet Kit has none of its own).

**Rooms:** make a room → a 4-letter code (no I / O); others join by the code, the invite link
`…/planetkit/?room=CODE` or its QR picture (`net.qrSvg()`, the shared QR helper). Up to 16 players, each with a name and
a colour. A dropped player keeps their seat for a minute (same id when they come back).

**The world clock is the server's.** Each room has one sim time (it starts at the host's time when the room is made);
the moon is where that time puts it, for everyone. **No time speed-up in a room**: the page hides it, the client refuses
to send it and the server refuses any state that asks for it. Long trips use the cruise drive.

**What is sent:** the seed is not even sent — every page and the server run the same generator, and the first message
carries the page's **world fingerprint** (heights at 16 fixed directions on Tellmor and Ossel, to the centimetre, plus the
seeds); a different world is refused with a plain message. After that only players travel: each page sends its own
state (ship: body, position, velocity, pose, throttle / lift, landed, afloat; on foot: position, heading, speed, run /
air / swim / wade) up to 20 times a second, and **only what changed** (whole numbers: cm, cm/s; moves as differences
from the last one). The server checks each one (known body, inside the world, not faster than anything can go, not
further than its speed allows since the last — a `reset` event allows one jump) and passes events on (boarded, landed,
splash …).

**Interest by distance and height** (`tierFor` in `js/netcodec.js`; distances between world positions, the moon where
the room's clock puts it; heights widen the rings up to 100 km):

| Tier | How often | When |
|---|---|---|
| near | 20 a second | closer than 2 km + half the higher one's height |
| mid | 5 a second | closer than 25 km + 2 × height |
| far | once a second | closer than 400 km + 5 × height, or both above the air (every ship in orbit sees every other) |
| dot | every 15 s, to 100 m | everyone else (for the map) |

A page nobody sees closely is told to send slower (`rate`). Others are drawn ~120 ms in the past on the server's clock
(far tiers further back), smoothly across the planet → moon boundary, never blended through a teleport, carried on along
their speed for at most 0.25 s when a message is late.

**Bandwidth** (`node planetkit/tools/netsoak.mjs --seconds 30`, 16 bots in one room, bytes per second per player,
"wire" = what crossed the network after compression):

| Group | down | up | wire down | wire up |
|---|---|---|---|---|
| ground (4 walkers + a landed ship near the pad) | 3.3 KB | 0.5 KB | 1.0 KB | 0.6 KB |
| climbing pad → orbit | 1.6 KB | 0.3 KB | 0.6 KB | 0.4 KB |
| 50 km up (3 ships, 1.5 km/s) | 2.5 KB | 0.9 KB | 0.7 KB | 1.0 KB |
| 100 km orbit (3 ships + 1 far side) | 2.1 KB | 0.9 KB | 0.6 KB | 1.0 KB |
| at Ossel (2 ships in orbit + a walker) | 1.5 KB | 0.8 KB | 0.4 KB | 0.9 KB |

**Using it from the page** (`js/net.js`):
`const net = createNet({ url: defaultUrl(), name, colour, fingerprint: worldFingerprint(BODIES, { makePlanetGen,
makeMoonGen }).fp, moonState: sys.moonState })` → `await net.create({ st: flight.ship.t })` or `await net.join(code)`
(`roomFromUrl()` reads `?room=`) → every frame `net.send(state)`, set `ship.t` from `net.serverTime()`, draw
`net.others()` (each `{ id, name, colour, tier, state }`, `state.world` planet-centred) and `net.blips` on the map;
`net.event('boarded')`, `net.on('join' | 'leave' | 'event' | 'error', fn)`, `net.stats` (bytes per second, round trip).

**Tests:** `node --test planetkit/tests/net.test.mjs` (11): the codec, delta rows over a long random flight, drawing
between snapshots (halfway, across the moon's sphere, a teleport, the carry-on cap), the tiers, the message checker,
the hub on a fake clock (rooms, the clock, warp, speed checks, a reset jump, a walker riding along on Ossel, the rates
per tier, dots), and a real server with two real clients (see each other, warp and a wrong world refused, bandwidth).

**Not yet:** the server does not fly the ships itself (each page runs its own sim and the server checks the result);
the fingerprint covers the generator, not the planet pass (rivers / towns); public room list; host tools (remove a
player); the page wiring (lobby, QR box, other ships and travellers drawn) is the next step.
