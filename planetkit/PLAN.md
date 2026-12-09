# Planet Kit — the plan

Owner, 2026-12-04: *"set up an experiment … planet be an earth-like using our biomes with appropriate very-far LOD
models for in atmosphere and rivers and cities with our various kits … a truly seamless transition from ground,
atmosphere, low orbit, space. Like No Man's Sky and Kerbal Space Program. No current plan for a game using this system,
but it's something I want to nail down properly."*

His answers (`agent/planetkit-checklist.md`): a KSP-sized planet (~600 km radius) and ONE moon you can fly to and land
on; arcade flying in the air, real gravity and orbits above it; land anywhere and walk as a Tabard character through
full-detail biomes, rivers and towns from our kits; phones and desktops equally, 60 fps tiers from day one; a
painterly-real look (the modern Oathwild-kit look, not the farm game's pixels); fantasy settlements you can see from
orbit; multiplayer from the start.

This file is the plan for all of it. M1 is built (see README); M2–M6 are not started.

---

## 1. The one rule that makes it seamless

**There is one world and one camera, and nothing is ever swapped.** The ground under your feet, the coastline from
50 km and the blue ball from 2,000 km are the same patches of the same generator, drawn at different detail, and every
change of detail is a *morph* (a slide from one shape to the next over a stretch of distance), never a swap. Farhold
rebuilt the world on landing; Planet Kit never rebuilds anything.

Everything else in this plan follows from that:

- every system that draws something (ground, water, trees, towns, rivers, clouds) has a near form and one or more far
  forms, and the far form is made **from the same data** as the near one, so they agree where they meet;
- every hand-over between forms happens across a distance band, with both forms on screen and blending, never at one
  frame;
- the automated tests look for the two things that betray a seam: a **pop** (the picture jumps between two frames when
  the camera barely moved) and a **crack** (a hole where the ground should be).

## 2. Architecture

### 2.1 Numbers: precision from 2 m to 12,000 km

- **World positions are doubles** (plain JS numbers) everywhere outside the GPU: the server, the simulation, the
  camera, every patch's centre. One unit = one metre, origin = the planet's centre.
- **Camera-relative drawing ("floating origin" done every frame):** the three.js camera never moves from 0,0,0. Each
  frame every drawn object is placed at *its position minus the camera's*, worked out in doubles; the GPU only ever sees
  small numbers near the viewer. A ground patch stores its vertices relative to its own centre (float32 is exact to
  well under a millimetre at that size). This is already how M1 draws (`js/terrain.js`, `js/camera.js`).
- **Logarithmic depth** (three.js `logarithmicDepthBuffer`, one depth buffer from 0.1 m to 60,000 km). Every custom
  shader includes three's logdepth chunks. If a phone GPU ever shows depth trouble or the cost of writing depth per
  pixel bites, the fallback is **depth partitioning**: draw far bodies (the moon, the planet from deep space) in a first
  pass with their own near/far, clear depth, draw near things in a second pass. Not needed in M1 (measured below).
- **The physics frame** (M2+): a ship's state is double; near the ground, the player and its ship are simulated in a
  local frame (origin at a nearby point on the surface, re-centred when you move more than a few km), so rigid-body
  maths stays in small numbers. The server keeps doubles.
- **Atmosphere maths** uses planet-centred numbers on the GPU (6 cm of float error is invisible in a haze), with the
  two numbers that would lose precision near the ground (camera height² terms) worked out on the CPU in double.

### 2.2 The planet surface: a cube-sphere quadtree with morphing patches (built in M1)

- **Cube-sphere:** six square faces pushed onto the sphere with the "spherified cube" map (even patch sizes, no pole
  pinch). It uses only + − × and √, so the same direction comes out bit-for-bit identical on every face seam, in node,
  in a worker and in every browser.
- **Quadtree patches:** each face splits into 4, 16, 64 … patches; level 0 is a 942 km face, level 15 a 29 m patch.
  Every patch is a 32 × 32 grid (phones and desktops alike — tiers differ in *how early* patches split).
- **Choosing patches (CDLOD-style, `js/lod.js`):** a patch of size *s* splits when the camera is closer than *K·s*
  (K per tier; coarse levels split earlier so the planet from orbit is not a six-patch ball). Neighbours are kept within
  one level of each other. A patch only splits when all four children are built — until then the parent keeps drawing,
  so streaming can never open a hole.
- **No pops — geomorphing:** every vertex carries two versions of itself: its own (position, normal, colour, true
  height) and where its *parent* patch would put it. Odd vertices morph onto the straight edge / diagonal between their
  even neighbours — exactly the parent's triangle — and the parent's heights, normals and colours come from the same
  generator at twice the spacing. The morph runs over the far 30 % of each level's distance band and reaches 100 %
  exactly where the parent takes over, so a split or a merge changes nothing on screen. A patch that arrives late (the
  camera dived faster than the workers) grows in over 0.45 s instead of popping.
- **No cracks:** a patch next to a coarser one forces its shared edge fully onto the parent shape (and the coarser one
  holds its edge still), which matches the neighbour exactly; a short **skirt** (a curtain hanging below every edge)
  covers any hairline left by float rounding. Tested on the same face, across cube-face seams, on the planet and the moon.
- **Horizon culling:** patches whose highest point is behind the planet's curve are skipped. Three.js frustum-culls the
  rest per draw.
- **Detail fades by spacing:** the generator leaves out noise octaves smaller than ~4 vertex spacings (fading over a
  factor of two), so far ground never shimmers. That rule is what makes "parent heights" well defined.

### 2.3 One generator, agreeing with the kits

- **Height** (`js/planetgen.js`, pure, seeded): warped continents (≈ 40 % land), ridged mountain belts up to ~6.5 km, hills,
  and fine detail down to 0.75 m wavelength; sea floor to −3.2 km. The sea is drawn flat at sea level with the true
  depth kept per vertex, so the coast is sharp at any distance.
- **Biomes come from the Biome Kit, not a copy of it:** the planet works out a climate per spot (temperature from
  latitude and height, moisture from noise + coast + tropics, magic and aura fields for the fantasy biomes, coast and
  volcanic flags) and asks the Biome Kit's own `pickBiome` (rounded climate, cached). `gen.biomeAt(dir)` *is* the biome
  map; far colours are each biome's ground colour from `biomekit/data/biomes.json`. At ground level (M3) the same
  `biomeAt`, turned into the local x/z frame, is what `planRegion({ biomeAt })` plants — so a forest seen from 50 km is
  the forest you land in.
- **Rivers and roads (M3):** Net Kit plans a 1 km region at a time and needs the whole region's ground up front
  (1–2 s per km² in node), and its rivers do not cross region edges. So rivers and roads become a **two-level system**:
  - a *planet pass* (once per seed, in a worker, cached): drainage on a coarse planet grid (~2 km cells) gives the big
    rivers as polylines from mountains to sea, and a road graph between settlements; stored as plain data and shared
    with the server;
  - a *local pass*: when you are within a few km, Net Kit runs on the 1 km region with the planet pass's rivers and
    roads pinned as entry/exit points, so they continue across region edges; its carved ground replaces the generator's
    inside the region and is fed back as a height override to the patches there (the patches are rebuilt with the
    override, then morph in).
- **Settlements (M3):** sites chosen on the planet pass (flat land by water, on roads), each one a House Kit settlement
  preset (`hk.settlement(presetId, { seed, groundAt })`), castles from `describeCastle`, with Schedule Kit townsfolk
  and Crowd Kit walking near the player.

### 2.4 Far LOD for everything the kits draw

| Thing | Near (full kit) | Middle | Far | Very far (orbit) |
|---|---|---|---|---|
| Ground colour | Biome Kit painted ground (`makeGround`) + grass (`makeGrass`) within ~150 m | per-vertex biome colour + near detail picture | per-vertex biome colour (filtered over the patch) | same, plus a biome albedo picture per level-3 patch for crisp coasts and colour from 2,000 km |
| Trees | Tree Kit instanced trees (`makeForest`, cells) within ~400 m | instanced simple crowns (one per tree, same spots, same colour) to ~2 km | painted canopy texture on the ground (forest density × biome tree colour) | ground colour only (the forest colour already in the biome) |
| Rivers | Water Kit river surface + Biome Kit banks (`planRiverBank`) | flat ribbon mesh along the river line, Water Kit colour | a line in the patch's colour (baked into the patch: river cells tinted) | the big rivers as thin bright lines in the albedo picture |
| Roads | Net Kit road mesh (graded) | ribbon | baked into patch colour | not drawn |
| Towns | House Kit chunks (48 m, one draw each) | one impostor per town quarter (a merged low-detail block model: roofs + walls in the atlas colours) | a coloured patch + roofs as points | lights at night: a cluster of warm points per town, sized by population; roofs as a small coloured blotch by day |
| Clouds | two shells, noise shapes (built) | same | same (octaves fade with pixel size) | same — they are the same shells |

Hand-over rule for all of them: overlapping distance bands with a cross-fade (dithered, so no transparency sorting),
and a far form made from the same data as the near one. Each row gets a "drawn == measured" check (a river line from
orbit lies where the river mesh is at the ground, a town's lights where its houses are).

### 2.5 Air, clouds, space (built in M1, polish in M6)

- **Air:** single scattering (Rayleigh air + Mie haze + a little ozone) with a sun-light table worked out once on the
  CPU (256 × 64), a soft fill for light that bounced more than once, painterly-tuned numbers in `data/bodies.json`.
  The sky is one full-screen pass (12–20 steps); the ground's haze is worked out per vertex (4–8 steps), so it is cheap
  on phones and correct from the ground to orbit (blue haze on far mountains, an orange sunset band, the thin blue rim
  around the planet from space, the dark side). Full precomputed multiple scattering (Bruneton's tables) is an M6
  option if the painterly version falls short.
- **Clouds:** two thin shells (2.6 km and 4.2 km) painted by noise per pixel, lit by the same sun-light table (pink
  sunsets), hazed by the same air, fading when you fly through a layer. Seen from the ground and from orbit, they are
  the same clouds. M6: cloud shadows on the ground (the same noise read along the sun direction), a thicker cumulus
  layer of impostors.
- **Space:** a fixed star sphere with a galaxy band, the sun as a disc reddened by the air, the moon drawn behind the air
  (it fades into a day sky the right way).

### 2.6 Streaming and the phone budget

- Patches are built in **workers** (2 on phones, 3–4 on desktops), most urgent first; built patches stay on the GPU
  (the JS copy is dropped once uploaded) up to a per-tier count, oldest unused first, never the ancestors of what is
  drawn.
- **Tier budgets** (checked by `tests/lod.test.mjs` at every sweep height): Low (phones) ≤ 700 patches chosen,
  ≈ 200 drawn after the view's own culling; Medium ≤ 900; High ≤ 1,400. Frame-time targets per height are in §4.
- M3 adds kit content with per-tier distances (Tree Kit / Biome Kit quality `low` on phones, shorter near rings) and
  the shader warm-up (`shared/shader-warm.js`) before anything new appears.

### 2.7 Physics: flight, orbits, landing, walking (M2, M4)

- **Two flight models, one ship:** below ~25 km (most of the air), **arcade flight** — the ship goes where it points,
  lift and drag simplified, gravity pulls, speed caps by air density; above, **real orbital mechanics** — the ship's
  state is propagated around the current body (two-body, symplectic step), thrust is the only control. The hand-over is
  a blend across 20–30 km (drag and the arcade assist fade out with air density), so a climbing ship ends up on a
  real orbit without a switch.
- **Moon (SOI switching):** the moon follows a fixed orbit around the planet (12,000 km, as data); inside its sphere of
  influence (~2,400 km) the ship's state is re-expressed relative to the moon. Map view draws the predicted orbit
  (patched conics).
- **Landing / take-off:** the ship's landing legs ride the same ground function the patches draw (`gen.heightAt` at
  the finest spacing, plus M3 overrides), and the patches near the player are always at the finest level, so what you
  touch is what you see.
- **On foot (M4):** step out of the ship → a Tabard character in a **local ground frame** (x/z tangent plane around a
  point near you, y = the local up). Inside that frame, all our kits work as they are (they all assume flat x/z with a
  `groundAt`; at 600 km radius the curve over a 180 m town is 2.7 cm). The frame re-centres every ~2 km. Oathwild's
  movement and animation pattern (`actors.js` speed → clip) drives the character; Crowd Kit keeps townsfolk and
  animals out of you.

### 2.8 Multiplayer (M5)

- **Authoritative Node server** (Oathwild's pattern: `ws`, fixed 20 Hz step, a protocol validator with per-message
  rate limits, `window.gameEye`).
- **The world is not sent:** the seed is. Server and clients run the same pure generator (and the same planet pass for
  rivers / roads / towns), so they agree on every height without a byte of terrain on the wire. A test runs the
  generator in node and in the browser and compares fingerprints.
- **What is sent:** ships and players. Each entity's position is a double (sent as three float64s or as a cell id +
  float32 offset); snapshots at 20 Hz near you, slower far away.
- **Interest by distance AND height:** on the ground, the usual ~100 m–2 km circles; in the air, other ships within
  sight (tens of km); in orbit, every ship (there are few) at a low rate, drawn as a marker when far. Town life is never
  sent (Schedule Kit is deterministic by seed + time).
- **Your own ship predicted**, others drawn on the server's clock (Tumblefair `interp.js`), corrections fade.

### 2.9 How we test seamlessness

1. **Unit tests (node, every run):** generator determinism + fingerprint; parent heights = heights at twice the
   spacing; children fully morphed lie exactly on their parent (planet and moon, coarse and fine levels); no gap between
   a patch and a coarser neighbour, also across cube-face seams; skirts deep enough; neighbours within one level; at the
   split distance every child vertex is fully morphed (the "no pop" proof); nothing behind the horizon; split only when
   children are built; patch budgets per tier.
2. **The altitude sweep (`tools/sweep.mjs`, browser):** desktop and phone-sized pages; screenshots at 2 m, 200 m,
   5 km, 50 km, 300 km and 2,000 km, side by side in a strip; frame cost at each height with the GPU waited on every
   frame; zero console errors.
3. **The crack detector** (`planetEye.crackScan`): draw the ground alone on magenta and count magenta pixels whose view
   ray hits the planet — must be 0 at every test view.
4. **The pop detector** (`planetEye.popScan`): descend from 400 km to 3 m in small height steps, letting the ground
   finish building at each, and compare each picture with the last (a small grey copy). Smooth descent = smoothly
   changing differences; a pop = one step changing the picture several times more than its neighbours.
5. Later milestones add: a "drawn == measured" check per far form (§2.4), a flight-path sweep (a real descent in a ship
   with streaming under load), and a two-client multiplayer check.

## 3. Milestones

Frame times are the cost of one frame with the GPU waited on (`planetEye.measure`), measured on this PC's RTX 3080 Ti
for "desktop" and on a 390 × 844 phone-sized page at the Low tier for "phone-sized" — **not a real phone**. Real phone
numbers need a phone (see open questions). Targets: desktop Medium ≤ 8 ms; phone-sized Low ≤ 8 ms on this PC (leaving
a real phone ~2× headroom for 60 fps).

### M1 — seamless descent camera (BUILT, this round)

A planet you can view from 2 m up to 30,000 km with no loading screen after the first, no pops and no cracks;
cube-sphere morphing LOD; seeded continents / oceans / mountains; Biome Kit colours; air with sunrise and sunset glow;
two cloud shells; stars; the sun; the moon in the sky (drawn by the same patch system). Free-flight camera with a
height slider, descend / climb flights, and the automated sweep. Tiers, shader warm-up before showing.
**Accept:** unit tests green; sweep on desktop + phone-sized: 6 heights, 0 errors, 0 crack pixels, pop scan without
spikes; frame times within the targets above; a review page in the playground index.
**Result (2026-12-04):** 19 unit tests green; sweep 0 errors, 0 crack pixels, 0 pop spikes on both page sizes;
phone-sized Low 2.6–6.2 ms at every height (target met on this PC); desktop Medium 3.8–8.2 ms from 200 m up but
**10.4 ms at 2 m — over the 8 ms target** (≈ 1 M triangles near the ground). Table in README "M1 results". **Real iPhone (owner, Low tier): "very smooth on iPhone at all
levels"** — the first real-device result; headroom for M2/M3 on phones, keep measuring.

### M2 — flight, orbits and the moon

A ship (Vehicle Kit style, built in code) with arcade flight in the air and orbital mechanics above, the blend between
them, map view with the predicted orbit, the moon on its orbit with SOI switching, flying to the moon and orbiting it,
moon ground at full detail (the same patch system), landing and take-off on both.
**Accept:** a node sim: a circular orbit stays within 0.1 % over 10 orbits; a burn to the moon reaches its SOI;
re-entry from orbit to the ground without a frame over budget; flight-path sweep (a scripted descent at real speeds)
with streaming under load — 0 cracks, pop scan clean, frame p95 ≤ 12 ms desktop / phone-sized; moon landing in the
browser.
**Result (2026-12-04, BUILT):** see README "M2 results". Re-entry from orbit back to Tellmor is tested in node ("Land here" from a
100 km orbit lands softly through the air) but not yet flown in the browser sweep (the browser flight is ground → orbit
→ Ossel landing).

### M3 — the kits at ground level, blended into far LOD

The planet pass (rivers, roads, settlement sites); Net Kit regions with pinned river/road ends; Biome Kit planting from
`biomeAt` (trees, rocks, grass, painted ground) within the near ring; Water Kit rivers, lakes and the sea's near
surface; House Kit towns and a castle; Schedule + Crowd Kit townsfolk; the far forms of §2.4 for trees, rivers, roads
and towns, town lights at night.
**Accept:** "drawn == measured" for every far form; a town seen from 5 km, 50 km and orbit (lights at night) in the
sweep; ground-level look checks (Oathwild env-shot style: no washed-out picture, rule 75); trees big with big leaves
(rule 74); frame times within budget at 2 m in a town and in a forest on both tiers.
**Result (2026-12-04, BUILT — see README "What M3 adds", "Towns", "M3 results"):** planet pass (rivers, towns, roads) carved and
tinted into the one ground (morph-exact, tested); Biome Kit + Tree Kit + Fauna Kit near, crowns mid, biome colour far;
House Kit towns near, blocks mid, night lights from orbit (drawn == measured, tested); rivers / roads as ribbons near,
colour far; the "land near a town" sweep. **Not done from this list:** Net Kit regions with pinned ends (the pass's own
roads + simple river decks instead — Net Kit's planNetwork plans its own rivers and places per region, so pinning ours
needs a hook in Net Kit: proposed for M3b), the Water Kit sea and lakes (not committed: hook in js/sea.js), a castle,
Schedule / Crowd Kit townsfolk, the Biome Kit painted ground near the camera (the planet's ground + grass instead).

### M3.5 — polish M3 before M4 (owner 2026-12-04)

Forests visible from altitude (no pop); desktop near-ground cost under ~9 ms in dense biomes; the Net Kit hook (pass
rivers / roads pinned, House Kit bridges chosen by the Net Kit); the Water Kit sea / rivers once committed; a castle on a
hill near a larger town; Schedule Kit townsfolk in the nearest town (cheap tier); a shorter first-view wait.
**Result (2026-12-05, BUILT — README "What M3.5 adds", "M3.5 results"):** all seven built. Far forest clumps 1–20 km +
the painted canopy in the ground colour; one shared tree pool, per-patch uniforms only, half-size sky; Net Kit pinned
mode (additive, fingerprint-tested) + 156 crossings with House Kit bridges; Water Kit near sea + rivers, the ship floats
on the same waves; 10 castles; 30 / 12 townsfolk; first view ~8 s. **Not reached:** desktop pad ~11 ms with the GPU
waited on (was 12–16, p95 22 → p95 ~13); phone-sized Low 8 ms. Every bridge is a stone viaduct because every pass
river is ≥ 28 m wide (narrower streams in the pass would vary them: a pass change, proposed for M4/M5). Lakes: the pass
has none yet.

### M4 — on foot and landing

Step out of the ship as a Tabard character; walking, running, swimming in the local frame; the camera and controls of
Oathwild; get back in and take off; the ground you walk on equals the drawn ground (finest patches + overrides).
**Accept:** the player-path browser test (land → walk into a town → back → take off) on desktop and phone with 0
errors; walk height == drawn height along paths every 1 m; smoothness (rule 28) measured.

**Result (2026-12-05, BUILT — README "What M4 adds", "M4 results"):** step out / board on Tellmor and Ossel; a Tabard
traveller (new walk / run clips by speed, jump, wade, swim); walking on exactly the drawn ground (the mesh's own
triangles: 0 m off on every metre of the walk run), round Biome Kit trees / rocks, House Kit houses / walls / castles and
bridge parapets, over Net Kit bridges, wading and swimming in rivers, lakes and the sea; third-person camera; keys, the
UI Kit touch stick + buttons, a controller. Brooks, streams and 16 lakes in the pass (bridge kinds vary); Tabard
townsfolk within ~20 m. The walk run (ship → town → over a bridge → river → sea → back → board → take off) passes on
desktop and phone-sized with 0 errors. **Not done:** a climb / board animation (Tabard has none: you appear beside
the ship), climbing onto things above 0.55 m.

### M5 — multiplayer

Node server (Oathwild patterns) with ships and players, distance/height interest, prediction and interpolation, the
seed-only world, a generator fingerprint check server vs browser.
**Accept:** two browsers see each other's ships from the ground to orbit and on the moon; a bot-flight soak test;
bandwidth per player measured at each height.

**Result (2026-12-05, BUILT — README "What M5 adds", "M5 results", "Multiplayer (M5)"):** a local room server
(ports 8700 / 8701, not deployed) that owns the clock and checks every state; rooms by code / invite link / QR; four
interest tiers by distance and height; delta + whole-number snapshots; a generator fingerprint check; the page draws the
others' ships and Tabard travellers, smoothed; no time speed-up in a room; the cruise drive (2 g) as the autopilot's way
to Ossel (~42 min across). Two browser pages (desktop + phone-sized) in one room flew, landed, walked and saw each
other with 0 errors. **Not done:** a deployed server, the server simulating flights itself (it checks, it does not
re-fly), reconnect by itself, the fingerprint of the planet pass (rivers, towns), the "shorter trips" setting (a
bodies.json change, untried), seeing each other from orbit and on the moon in the browser test (the bot soak covers
those heights).

### M6 — polish and look

Multiple-scattering air if needed, cloud shadows and a cumulus layer, sea surface waves and foam (Water Kit style) out
to the horizon, night lights, aurora / weather tie-in with the Biome Kit weather, sound (wind by speed and air density,
Sound Lab), the painted look pass (Oathwild's grade + bloom rules: rule 75 before/after shots), the What's new / ☰ menu
if this becomes a game.

### M7 — trees that match, Water Kit everywhere, a planned world (owner 2026-12-08, BUILT)

Owner: *"Planet kit is very flickery LODs and the lod trees don't at all look like the rendered trees … does planet kit
feature our water kit? It should. I'd like to focus on world planning so we can have a 3d world you can explore with
distinct landmark features … The planets should feel more diverse and not just random noise."* Then: *"I still want the
world to be generated, but with more distinct features"* and *"roads … follow terrain, not cutting over mountain tops"*.

1. **Tree LOD** (`js/impostors.js`, `js/near.js`, `js/forest.js`): far trees are pictures OF the Tree Kit trees (side +
   top, albedo + normals) lit by the scene's lights; one owner per chunk (real / impostor / far forest), 0.8 s
   crossfades by tree, no screen-space dither; the far forest is the same impostors. Probe `tools/treelod.mjs`.
2. **Water Kit** near AND far: the far sea, lakes and rivers wear the kit's styles (sea by climate warmth, lakes /
   rivers by biome), a surf band from each style's shore foam.
3. **The world plan** (`js/worldplan.js` → `js/planetgen.js`, `js/landmarks.js`, `js/routes.js`, `js/landmarkdraw.js`,
   `plan.html`): plates and their seams (ranges with ridgelines and passes, coastal ranges with volcanoes, island arcs,
   rifts, scarps), 70–110 provinces of 14 terrain kinds by rules and the seed's taste (plateaus and mesas with terraced
   cliffs, canyonlands, badlands, U-shaped glacial valleys, fjord inlets, archipelagos, lake basins), volcanoes with
   calderas, generated landmarks with Name Forge names, roads routed on the land by grade (Net Kit tiers). On with
   `"plan": true` in `data/bodies.json` (or `?plan=1`).

Not done / next: ponds; Biome Kit rock meshes at cliff feet (the cliffs are the ground, triplanar layered rock in the
shader); a Water Kit waterfall (the kit parks it — ours is a simple falling sheet); planet pass ~2.5 s → ~3–4 s per
worker with routed roads (first view a little later); the far forest's colour on a real phone.

## 4. Risks (and what we do about them)

1. **Phones.** Per-pixel cloud noise and scattering are the heaviest parts; log depth turns off early depth rejection.
   *Mitigation:* tiers (fewer steps, fewer octaves, lower pixel ratio on Low); M6 can move clouds to a lower-resolution
   pass. *Measure on a real phone early (open question 1).*
2. **Streaming speed when diving fast.** A fast descent asks for many patches at once; late patches grow in (no pop) but
   the ground is softer for a moment. *Mitigation:* prefetch ahead of need (done), priority by urgency (done), more
   workers on desktop; M2 measures with real ship speeds.
3. **Far LOD for kit content (M3) is the biggest unknown** — trees and towns from 2 km are where most planet engines
   look worst. *Mitigation:* the far forms come from the same data (§2.4); build and look at each band before moving on.
4. **Net Kit's region model** (whole region up front, rivers stop at edges). *Mitigation:* the two-level river/road
   system (§2.3); may need a small Net Kit hook to accept pinned river/road ends (to be agreed with whoever owns Net Kit).
5. **Precision in physics** near a moving moon. *Mitigation:* doubles on the CPU, local frames for rigid bodies.
6. **Browser differences in maths** (multiplayer agreement). *Mitigation:* the generator avoids sin/cos/tan entirely;
   a fingerprint test in node and in each browser (M5).
7. **Cost of the generator** (~14 µs per full-detail point; a 37 × 37 patch ≈ 20 ms in a worker). Fine for M1;
   M3's overrides add more. *Mitigation:* cache heights per patch, move noise to WASM only if measured slow.

## 5. Owner answers (2026-12-04) and open questions

Answered:
1. **iPhone (Low tier, M1): "very smooth on iPhone at all levels."**
2. **Names:** original names chosen — the planet **Tellmor**, its moon **Ossel**.
3. **Day:** the sun moves on its own, a whole day in about 30 real minutes; the time slider stays for testing (built in M2).
4. **Towns from orbit:** night lights plus a slight daytime exaggeration (the plan's default; M3).
5. **Ship:** built in code (Blender, clean meshes, Tabard-style UVs) and hand-painted (Codex, or a cheap fal.ai image
   model under ~US$5, never Patina, never fal 3D) — built in M2 with Codex, no money spent.

Answered after M2 (2026-12-04):
6. **Tellmor does not spin**; the sun keeps circling (the day is the sun going round).
7. **No time speed-up in multiplayer.** Long trips must stay playable without it (options just below).
8. **Ships can splash down, float and bob on the sea, and take off from it** — on the Water Kit sea through `js/sea.js`
   once `waterkit/` is committed (until then: sea level with a small built-in swell).

**Result (2026-12-05, BUILT — README "Look (M6)", "Performance (M6)", "On foot: the hatch gangway and the moon", "Multiplayer (M5)"):**
half-size clouds with true depth, a painterly sunset / night grade on sky, haze, forest and clouds, lit cloud undersides,
moonlit nights; town window lights, street lamps, town glows from orbit; the sea's foam and sun glints smoothed; forest
groves and three crown shapes; Medium ground in 64 × 64 patches (ground draws ~200 → ~90), one set of tree shapes, the
crown-rebuild stalls removed (into town 15.4 → 11.5 ms), towns and Tabard townsfolk built ahead; the hatch gangway
step-out / boarding; walking on Ossel tested; the room server with its own package, auto-reconnect, the world check
covering rivers and towns, a two-player test in orbit and on Ossel. **Not reached:** the desktop pad under 9 ms (~9.6).

### Long trips without time speed-up (M5 options, owner 2026-12-04)
The trip to Ossel is ~7 h on a Hohmann path. Choices, each a world setting so a server can pick:
- **A cruise drive ("long-burn drive")**: above the air, a second engine mode with tiny thrust but no fuel limit that can
  hold a steady push for the whole trip: accelerate half way, turn, brake half way. At 0.5 g it is ~40 minutes to Ossel,
  at 2 g ~20 minutes; still real gravity, still visible orbits, and other players see the ship move (no one's clock
  skips). Recommended default.
- **Shorter trips world setting**: the same planet with the moon closer (e.g. 3,000 km instead of 12,000 km: Hohmann
  ~1.6 h, with a cruise drive ~10 minutes) — a data change in `bodies.json`, nothing else.
- **Rails ("lanes")**: a marked transfer lane flown on autopilot at a fixed fast cruise (like a ferry), entered at
  orbit and left at the moon's sphere; others see you in the lane. Simple, least physical.
- **Shared speed-up only when everyone near agrees** — rejected by the owner ruling above (no speed-up at all).
The plan for M5: cruise drive as the default, shorter-trips as a setting, both tested in the bot soak.


