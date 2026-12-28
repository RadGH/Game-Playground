# Spell Kit + Spell Lab

**Status:** **F4 (2026-12-28, Far Wilds): spell looks built from PARTS** — delivery × element × size × impact (+ count, statuses, name themes, 8 flourishes, Ultimate) read from a spell's rules row; all 221 Oathwild spells get their own look (221 distinct parts keys, every one valid), talents that change a spell change its look, a **Coverage** page (`coverage/`) lists and plays them all and flags close pairs (section below). **T5 (2026-12-15, tools overhaul):** painted practice ground, Biome Kit rocks, code-built straw dummies. playable — engine, 77 visuals; 2026-12-04 **K10**: the kit OWNS the visuals (`data/visuals.json`; a game keeps only its mapping with `"kitVisuals": true`), **Oathwild's whole spell catalogue as 221 look recipes** with their own Sound Lab cues (`data/oathwild-catalogue.json`, `playCatalogue`), browsable by element in the Recipe Range; Oathwild plays each spell's own sounds and draws 13 storm-like spells with the area looks and Static Field with the totem (below). Earlier 2026-12-04: **sky storms** — a `cloud` layer (a storm cloud / burning sky rift over an area), `kit.area(…, { drops: false })` + `handle.drop(spot, { warn })` for pieces a game's server places (each with its own short mark), the `blizzard_storm` and `meteor_storm` visuals, recipe delivery `storm` (Blizzard, Meteor Storm) in the Recipe Range (keys 3 / 4); Oathwild's Blizzard and new Meteor Storm use them (below). 2026-12-01: **presentation recipes** (`data/recipes.json`, `js/recipes.js`, `js/recipe-player.js`) and the **Recipe Range** page that plays them with its own rules (below); the 2026-11-30 round: **area spells** (7, `kit.area`) and **emitter spells** (4, `kit.emitter`), click-a-spell-to-cast, the owner's fixes (cone only in front, chain lightning without spheres, whirlwind as an inward spin, each arcane missile on its own curve, the caster faces the dummies in a matching hat). Earlier: every Oathwild spell mapped, Codex-painted textures, browser tests green. 2026-11-26 "TRIPLE the graphics" round: ~3x every layer (`tools/triple-visuals.mjs`), `point` + `area` phases spread over a spell's true shape (`kit.spread`), weapon-free swings at the true reach (`kit.swing`), phones draw the same counts with 2 lights, bright cores past the bloom cut, an `accent` colour per school.
**Play:** Spell Lab at `avatar-3d/spellkit/` on the playground server (8400 stable / 8401 dev); Coverage at `avatar-3d/spellkit/coverage/` (every spell's parts look, tap to play); Recipe Range at `avatar-3d/spellkit/range/` (keys 1 / 2, tap the ground to aim). `?spell=<visual id>`, `?quality=low`. Click a spell = it casts; Space / Enter / the "Cast again" pill on the stage recast; ground and area spells land where you click on the stage.
**Next:** give more Oathwild spells the area looks (Fire Storm → a rain from a cloud, Thunderstorm → `thunderstorm` with the new cloud, a fire strike → `fire_pillar`… needs `spell-look.js` to call `kit.area` / `kit.emitter` for those rows); tune each visual in the live game camera. **Wyrmroad uses it (R5, 2026-12-16):** its `data/spell-looks.json` maps every class and charm spell, shot look and boss area to kit visuals (the Oathwild catalogue's where the spell is the same) and its `js/render/spell-look.js` plays them at the rules' true sizes — wind-up on the Tabard hand bones, missiles that ride the sim's shots (`missile(…, { track })`), impacts spread over the true disc / ring / line, lingering ground, auras.
**Next (recipes):** a recipe per Oathwild / Wyrmroad starter spell so a game swaps its hand-wired cast code for `playRecipe`; line and cone deliveries. **Parked:** server-driven bolts (`missile(…, { track })`, every Oathwild bolt) fly the server's path, so a volley's own curves show in the Lab and `kit.cast` only; soft particles (fading where a particle meets the ground — needs the depth texture); per-spell sounds (Sound Lab ids in the visual data).

Layered, phased spell visuals for three.js games, after the owner's brief (2026-11-23, "more elaborate spell effects
like in [a classic MMO]"):

1. **Wind-up** — while you aim, the caster's hands light up in the element: flames licking round the hand bones,
   motes gathering in, a glow, a flickering light. A targeting indicator shows where the spell will land.
2. **Ground spells** (Ring of Dawn, the hallowed-ground example) — a rune circle **projected onto the terrain** (it
   drapes over hills), turning and pulsing; an **expanding see-through wall** of scrolling painted light; **many
   emitters, each with its own painted texture**: rising motes, sparks, flame licks, soft haze, floating sigils.
3. **Impacts** — a painted burst flipbook, a shockwave ring on the ground, sparks and debris, smoke, a scorch or frost
   mark that fades over seconds, a pooled light flash and a small camera shake for big hits.

Builds on `avatar-3d/js/spellfx.js`: its element palettes (`ELEMENT_PALETTE`, `elementName`) are the kit's colours.
spellfx.js is unchanged (Thousandvale and Farhold keep using it).

## F4: spell looks from parts (Far Wilds, 2026-12-28)

Owner plan (Far Wilds): *"spells described by parts (delivery × element × size × impact × status); Spell Kit draws from the
parts, talents change the look automatically"* — so every one of Oathwild's 221 spells (Far Wilds uses them all) gets a
distinct, fitting look without hand-authoring each.

| Part | Read from the rules row (`js/spellparts.js partsOf`) | Values |
|---|---|---|
| delivery | `shape`, `explode`, `channel`, `chain`, `reach`, `repeats`, `place`, `scatter`, `selfBuff`, `summon` | bolt · lob (bursting ball) · beam · chain · cone · arc (melee sweep) · nova · strike (one blow on a spot) · zone (lasting) · rain (from the sky) · aura (buff) · summon · dash · leap |
| element | `element` (+ blood for `leech` / `hpCost` / a bleeding weapon spell) | fire · ice · lightning · holy · shadow · nature · arcane · physical · poison · blood |
| size | the TRUE size: `radius`, `explode.radius`, `place.radius`, `reach`, beam `width` | tiny < 2.5 m · small < 4 · medium < 6 · large < 8.5 · huge (an Ultimate one step up) |
| impact | statuses, `knock`, heal / barrier / leech, element | burst · shatter · quake · zap · splash · drain · mend · ward · cut · smite · curse · pierce |
| count | `repeats`, `count`, `summon.count`, `scatter.pieces` | 1-12 (beads at the hands, one each) |
| statuses | `applies` → their element (`data/parts.json statuses`) | a small accent in that element's own colours (a frost bolt that burns: a fire accent) |
| theme | words in the spell's name (`data/parts.json themes`) | claws, stars, song, shadow, blades, charge, stone, fists and kicks, bone, change of shape, arrows, wind, hammer |
| power / ultimate | `mult`; the class's Ultimate | light · strong · mighty (lighter / brighter palette); the Ultimate's ring, rune, pillar of light, sparks, light, shake |
| variant | `data/parts-variants.json` (`assignVariants`) | one of 8 flourishes (orbiting motes, spinning rune, long streaks, halo, low mist, accent shards, double pulse, plain) + a small hue turn: spells with close parts never share one |

**How a look is built** (`composeLook`): the delivery's **donor** (a whole working kit visual — `fire_bolt`, `fireball`,
`chain_lightning`, `breath_cone`, `melee_slash` / `cleave_arc`, `ground_slam` / `whirlwind` / `frost_nova` / `nova_generic`,
`meteor` / `thunder_strike`, `ring_of_dawn` / `poison_cloud` / `blizzard`, `meteor_shower` / `thunderstorm` / `hailstorm` /
`toxic_fog`, `buff_generic` / `heal_generic` / `nature_heal` / `battle_shout`, `summon_circle`, `charge_rush`…, per element
where one fits) recoloured to the element's school, then the element's **motif** layers on each phase it has (hands, trail,
burst, ground mark, aura), the **impact** kind's layers, the **size**'s rings / dust / light / shake, each **status** accent,
the **theme**, the **flourish**, the **Ultimate**. Colour names stay the school's; the spell's own palette (`paletteOf`: the
flourish's hue turn, power's lightness, the first status as the accent) rides in the mapping. Rains get the element's ground
mark faintly over the whole circle. Everything is pooled kit pieces: a new look compiles nothing.

**In a game** — `installParts(kit, { lib, rowFor, ultimate, variants })`: `kit.visualFor(spellId)` (and `kit.resolve` for a
spell id that is also a visual id, e.g. `fireball`) answer from the row `rowFor` gives — the row the hero REALLY casts (Far
Wilds: Oathwild's `castRow` with talents and gear), so a talent that adds a burst, bolts, a radius or a status changes the
look; `kit.parts.refresh()` after talents / gear / class change. Looks are made once per parts key and kept in
`kit.visuals`. `lite: true` (a phone): the donor's emitters × 0.6 and the parts laid on top × 0.4, no extra lights (`:lite` on
the look id) — measured in a Far Wilds fight on a phone-sized page with a 4× slower CPU: +8.6 ms a frame without it, about
the same as the old looks with it (particles 1,656 vs 2,758 with Oathwild's mapping). `playParts(kit, look, { caster, hands, target, targets, at, dir })` (`js/parts-player.js`) plays one by its
delivery for pages with no rules of their own.

**Numbers** (`tools/parts-catalogue.mjs` → `data/parts-catalogue.json`): 221 spells, 221 distinct parts keys (every look its
own), 35 talents that change a look, **30 close pairs** (score ≥ 0.9: same delivery, element, impact and size, told apart only
by flourish + colour — mostly spells that are the same in the rules: Thunderstorm / Lightning Storm, Plague Cloud / Poison
Cloud, Bear / Cat / Wolf Shape, the warrior's stance buffs). The Coverage page lists them under **Close looks**.

**Coverage page** (`coverage/`): every spell with its swatch, parts, who teaches it, the Far Wilds buttons it sits on, the
talents that change it (and what they change), its close looks; filters by delivery, element, Far Wilds buttons, close
looks, talents, search; tap = it plays on the practice ground (Space again). `window.__coverage` = { ready, play(id), state() }.

Tests: `node --test avatar-3d/spellkit/tests/parts.test.js` (7: library donors / impacts / flourishes; rows → parts; a
talent's bolts / radius / burst / status / element / chain change the look; all 221 looks valid against the kit's schema and
textures; same-parts spells never share a flourish and no pair scores ≥ 0.95; palettes; `installParts` incl. a spell id
that is also a visual id). Browser: `node avatar-3d/spellkit/tools/coverage-look.mjs` (desktop + phone: 221 listed, one
spell of each of the 14 deliveries played, the close filter, 0 errors, no sideways scroll → `shots/coverage/`).

## K10: the kit owns the visuals; Oathwild's spell catalogue as recipes; spell sounds (2026-12-04)

Owner: *"yes but use Oathwild spells, not Wyrmroad"*. Codex backlog K10: the visual data into the kit, spell sounds,
the game's spells as reusable recipes.

- **The visuals are the kit's** — `data/visuals.json` (`spell-visuals/1`, 77 visuals; was Oathwild's
  `data/spell-visuals.json`). A game's file keeps only its `spells` mapping, `fallback` and `"kitVisuals": true` (+ any
  visuals of its own, which win by id). `js/visuals-data.js`: `mergeVisuals(kitDoc, gameDoc)`, `loadVisualsDoc(doc | url)`,
  `KIT_VISUALS_URL`; `createSpellKit({ visuals })` fetches the kit's file itself when the game's says `kitVisuals`, so a
  game's loader does not change (Oathwild's `render/fx.js` did not). Every visuals tool writes the kit's file (one shared
  layout, `tools/_pretty.mjs`); `tools/map-spells.mjs` writes only Oathwild's mapping. The Spell Lab reads the kit's
  visuals + Oathwild's names; the Recipe Range reads only the kit's.
- **Oathwild's catalogue** — `data/oathwild-catalogue.json` (`spell-catalogue/1`), written by
  `tools/oathwild-catalogue.mjs` from the game's rules and mapping (never by hand): one entry per Oathwild spell (221):
  name, element, the game's target kind, **delivery** (projectile · ground · storm · emitter · cone · nova · line · beam ·
  charge · leap · self · summon — `catalogueDelivery(shape, visualKind)`), visual (+ school, scale), **shape** at the true
  size (radius, reach, arc, range, width, delay, repeats + every, pieces, zone), wind-up, the Icon Kit glyph Oathwild
  shows, **sounds**, and who teaches it at what level. `validateCatalogue` (in `js/recipes.js`): every visual exists
  and has the phase its delivery needs, true radius on areas, wind-up ≥ 0.25 s, glyph and every sound id real, a wind-up,
  cast and impact cue (+ travel for what flies). `catalogueByElement` groups it for browsing.
- **Sounds** (Sound Lab ids): wind-up (fire crackles, ice forms, holy rallies, weapons swing…), cast (`spell.<school>.launch`,
  a swing, an arrow, a whirl, a whoosh for charges), travel (what flies; meteors `meteor.fall`), impact (the school's,
  then the spell's own: big fire `explosion.large`, storms `thunder`, slams `quake.rumble`, tornadoes `tornado`, heals
  `heal`, shields `status.barrier.apply`, summons growl or howl, traps snap…), linger for what stays (fire, storm,
  bubbling poison). 86 different sets over 221 spells.
- **Player**: `playCatalogue(kit, entry, { caster, hands, target, at, sfx, onStep, onImpact })` (`js/recipe-player.js`)
  plays any entry at its true size with its sounds — no rules of play.
- **Recipe Range**: a card "Oathwild's spells, by element" (Fire 24, Frost 6, Lightning 18, Arcane 29, Shadow 28, Holy
  24, Nature 13, Poison 5, Weapons 74): tap a tab, tap a spell — it plays where you aim (look only), with its delivery,
  true size, look and sounds listed. `window.__range.castCatalogue(id)` for checks.
- **Area and emitter looks in Oathwild**: Thunderstorm, Lightning Storm, Storm Volley, Great Storm (`thunderstorm`),
  Fire Storm (`meteor_shower`), Ice Storm (`hailstorm`), Plague / Curse Cloud (`toxic_fog`), Holy Ground
  (`sacred_circle`), Flame Pillar (`fire_pillar`, its warning circle timed to the spell's delay), Volcano
  (`ground_fissures`), plus Blizzard and Meteor Storm; Static Field = the `storm_totem` emitter for the zone's seconds.
- **Older sky looks get a real cloud**: `thunderstorm`, `hailstorm` and `meteor_shower` now rain out of a `cloud` layer
  (the last with a small burning rift) and their pieces start at its belly — their thin high smoke was invisible from
  Oathwild's camera (`tools/storm-visuals.mjs` `withCloud`).
- **In the game** (Oathwild `tests/ui/storm-shots.mjs`, desktop + phone, 2026-12-04): Blizzard, Meteor Storm and
  Thunderstorm cast through the server, 0 errors; the game played the catalogue's cues (`ice.form`, `spell.ice.launch`,
  `ice.crack`, `fire.crackle`, `meteor.fall`, `explosion.large`, `spell.lightning.launch`, `thunder`); phone-sized Low
  page with 4 storms at once 16.7 ms a frame before and 16.7 ms during (unchanged from before K10).
- Tests: `tests/catalogue.test.js` (14: the split, the merge, the catalogue passes and covers every spell with the game's
  own looks, every spell's cues, deliveries, browse by element, 9 broken copies caught). Browser
  (`tools/range-storms.mjs`, desktop + phone): 9 element tabs, one spell of each of the 12 deliveries played, 0 errors, no
  sideways scroll; the Spell Lab loads all 77 visuals with 0 errors → `shots/range-storms/`.

## Sky storms: the cloud layer, server-placed drops, storm recipes (2026-12-04)

Owner: *"I want some spells like blizzard to create a cloud above that rains down instead of a ground effect, and a
similar meteor storm ability for another class in Oathwild."*

- **`cloud` layer** (`js/spellkit.js` `Cloud`; any phase, usually `storm.layers`): a storm cloud hanging `y` m over the
  effect's point, made of the kit's own pooled smoky particles (no new draw call or material): a dark belly, the body
  and a paler top, turning round the centre (`swirl`), growing out from the middle over `form` s and reborn as they
  fade so it billows; on stop nothing is reborn and it thins away. Fields: `rad` (1.1 × the effect radius), `y` (7),
  `thick` (1.4), `puffs` (36), `size` [3, 5], `swirl` (0.35 rad/s), `form` (0.8 s), `color` (3 stops), `edge`,
  `alpha` (0.75), `texs`, `wisps` (n trails hanging below), `glow` { color, alpha, count, rad, size } (light under
  the belly, additive), `rift` { rad, count, size, sparks, color, core } (a ring of fire torn in the underside, a hot
  core, sparks raining out). Height note: Oathwild's over-the-shoulder camera shows ~6–7.5 m over a spot 10–20 m
  ahead in the top of the frame; 9 m was at its edge.
- **Server-placed drops**: `kit.area(at, visual, { drops: false, mark })` lays no pieces of its own; the game calls
  `handle.drop([x, z], { warn, mark })` per piece — a danger circle (`mark` m) fills on that spot for `warn` s and the
  piece leaves the sky `drop.fall` s before it is full, landing as it fills. Marks are never thinned by the budget
  (the pieces' looks are). `drop.marked: true` gives the kit's own evenly spread drops the same marks (the Lab, the
  Range). New drop fields: `warn` (0.7), `mark` (1.5), `markKind`, `marked`.
- **Visuals** (`tools/storm-visuals.mjs`, safe to run again; Oathwild's `blizzard` → `blizzard_storm`,
  `meteor_storm` → `meteor_storm`):

| id | what it looks like |
|---|---|
| `blizzard_storm` | a cold gust and the light dropping; a dark swirling snow cloud ~5.8 m up with wisps and a pale glow under it; snow drifting and ice shards streaking down out of it all over the circle; chips, a small ring and a puff where each lands; a faint frost rim and a frost patch slowly spreading; low mist |
| `meteor_storm` | a flash high up as a rift tears open in a dark smoke cloud ~7.5 m up: a ring of fire turning in its underside, a hot core, sparks raining out, the ground lit orange; burning stones (core, flames, smoke, a flame ribbon) fall at a slant onto their marked spots; each lands in a blast, flames, sparks, rock chips, dust, a scorch, a ring and a small shake |

- **Recipes** (`data/recipes.json`): delivery `storm` with a `storm` block { visual (must have a cloud layer), radius,
  seconds (≥ 1.3), delay, drops: `even` (+ `tick`: the consumer hits the whole circle every tick s — Blizzard) |
  `marked` (+ `pieces` { count, warn ≥ 0.25, radius < the storm's, sound, impactSound }: each piece on its own spot,
  marked first — Meteor Storm), sound, shake }. `recipeTimeline` gives `storm`, `tick` / `mark` + `piece` steps;
  `playRecipe(…, { spots(n, R, at) })` lets the consumer's rules pick the stones' spots and calls `onImpact(point, r,
  { tick | piece, radius })` for each. Recipe Range: key 3 Blizzard (7 damage a tick under the cloud, 40% slow), key 4
  Meteor Storm (10 stones, 30 damage in a 2.5 m blast).
- Browser (2026-12-04, `node avatar-3d/spellkit/tools/range-storms.mjs`, desktop 1366×860 + phone 390×844): both storms cast in the Range, Blizzard 8 ticks, Meteor Storm 10 stones landing, 0 errors, no sideways scroll → `shots/range-storms/`. In Oathwild (its `tests/ui/storm-shots.mjs`): 4 storms at once peak ~2,170 pieces, ~55 spell draws, a phone-sized Low page held 16.7 ms a frame before and during.
- Tests: `tests/recipes.test.js` 30 (+11: both storms ship with clouds and a rift, 9 broken copies caught — no cloud,
  no storm phase, too short, no tick, a mark too short to dodge, a stone as big as the storm, no sound, bad drops, a
  single marker — and the storm timeline); `spellkit-data` / `area-emitter` tests pass with the two new visuals.

## Presentation recipes + Recipe Range (2026-12-01)

Codex backlog: *"Add presentation recipes that pair Icon Kit glyphs, wind-up, projectile or ground markers, impact, and
Sound Lab cues. One projectile and one ground spell work in a separate consumer with its own combat rules."*

A **recipe** is how a spell looks and sounds, kept apart from what it does. `data/recipes.json` (`spell-recipe/1`):

```json
"frost_field": { "name": "Frost Field", "delivery": "ground", "school": "frost",
  "icon":    { "glyph": "frost-area", "element": "frost" },                        // an Icon Kit glyph for the button
  "windup":  { "visual": "blizzard", "seconds": 0.7, "sound": "cast.start" },      // at the hands
  "release": { "sound": "spell.ice.launch" },
  "marker":  { "shape": "circle", "radius": 4.5, "seconds": 0.8, "kind": "hostile", "sound": "ice.form" },   // or "projectile": { visual, speed, sound }
  "impact":  { "visual": "blizzard", "radius": 4.5, "shape": "disc", "sound": "spell.ice.impact", "shake": 0.35 },
  "linger":  { "visual": "blizzard", "seconds": 5, "radius": 4.5, "sound": "ice.crack" } }
```

Each piece names a Spell Kit visual, so one recipe can mix them (Fireball flies the `fireball` visual and leaves the
`meteor` scorch). Sounds are Sound Lab ids.

- `js/recipes.js` (pure): `validateRecipes(doc, { visuals, glyphs, sounds })` names every problem in plain words — the
  spell look standard as checks: wind-up ≥ 0.25 s, impact radius = marker radius for a ground spell (the TRUE size),
  linger ≥ 1.3 s (and the same radius), a sound on the wind-up, release and impact, shake ≤ 0.6, every glyph / visual /
  sound id exists and each visual has the phase it is used for. `loadRecipes`, `recipeTimeline(recipe, { distance })`
  (when each piece plays: windup, release, travel | marker, impact, linger, end), `recipeIconSpec(iconKit, recipe)`.
- `js/recipe-player.js`: `playRecipe(kit, recipe, { caster, hands, target, at, sfx, onStep, onImpact })` — wind-up at
  the hands, release flash, a missile from the hand or a circle that fills on the ground, the impact + the visual's
  point bursts spread over the true disc + its area layer, shake, the linger, each step's sound. `onImpact(point)` is
  where a game applies its own rules; `onStep` drives the body move. Runs on the kit clock (slow motion works).
- **Recipe Range** (`range/`): a separate small consumer with its own rules (`range/rules.json`: mana, cooldowns,
  damage, a splash, a slow): three straw golems walk down a lane; Fireball (projectile) hits the nearest to your aim,
  Frost Field (ground) hits everything in its circle and slows what stands in the frost. A plain robed caster leans
  back with raised hands on the wind-up and pushes forward on the release; hit golems are pushed back 0.3 m and puff
  up; damage numbers, HP bars, a cooldown sweep on Icon Kit buttons, Sound / Camera shake / Slow motion toggles (the
  shake toggle really sets `kit.shakeOn`). The side panel shows the last cast step by step with times and ids.
  `window.__range` = { ready, cast(id), state() } for checks.
- Tests: `node --test avatar-3d/spellkit/tests/recipes.test.js` — the shipped file passes against the real visuals,
  Icon Kit glyphs and Sound Lab ids; 15 broken copies each caught; the timeline; the button icon. Browser look
  (2026-12-01, real GPU, desktop 1366×860 + phone 390×844): both spells cast, 2 impacts, golems damaged (36 fireball,
  24 frost each), no console errors, no sideways scroll, peak ~550 particles.

## Files

| Path | What |
|---|---|
| `js/spellkit.js` | the kit: `createSpellKit`, phases, effects, every layer type |
| `js/particles.js` | the two particle pools (glowing + smoky) and the emitter |
| `js/layers.js` | pooled ground grids (decals + indicators), shells, ribbons, glow meshes, lights |
| `js/shaders.js` | the 5 shader programs (particles, ground, shell, ribbon, glow mesh) |
| `js/textures.js` | loads `textures/manifest.json`, packs all particle sprites + flipbooks into one 2048² atlas |
| `js/schema.js` | the data rules (`validateVisuals`, `layerLists`), three-free so Node tests use it too |
| `js/patterns.js` | pure logic, three-free: `seeded` randomness, `emitAngles` (emitter patterns), `pulseTimes`, `areaStage` (warn → storm → end), `dropPlan` (where an area's pieces land), `missileBend` + `bentPoint` (a volley's curves), `particleEstimate` |
| `js/lab.js`, `index.html`, `lab.css` | the Spell Lab review page |
| `data/visuals.json`, `js/visuals-data.js` | every visual (the kit's own, K10) and the merge with a game's mapping |
| `data/oathwild-catalogue.json`, `tools/oathwild-catalogue.mjs`, `tests/catalogue.test.js` | Oathwild's 221 spells as look recipes with their own sounds (K10) |
| `js/spellparts.js`, `data/parts.json`, `js/parts-player.js`, `tools/parts-catalogue.mjs` → `data/parts-catalogue.json` + `data/parts-variants.json`, `coverage/`, `tests/parts.test.js`, `tools/coverage-look.mjs` | F4: looks built from a spell's parts, the coverage page |
| `data/recipes.json`, `js/recipes.js`, `js/recipe-player.js` | presentation recipes, their checks + timeline, and the player (2026-12-01) |
| `range/` | Recipe Range: a small consumer that plays the recipes with its own rules (`rules.json`) |
| `tests/recipes.test.js` | recipe checks, timeline, button icon |
| `textures/` | 43 white-on-black webp textures (all from Codex paintings) + `manifest.json` |
| `data/oathwild-spells.json` | Oathwild spell names for the Lab's picker (written by `tools/map-spells.mjs`) |
| `shots/` | phase strips per visual (`<id>.png`), best frames (`best/`), `contact.png` |
| `tools/` | `codex-sheets.mjs` + `sheets.json` (Codex paints), `cut-sheets.py`, `procedural.py`, `map-spells.mjs`, `shots.mjs` + `sheet.py` |
| `tests/spellkit-data.test.js` | data + texture checks (`npm run test:unit`) |
| `tests/spellkit-area-emitter.test.js` | the 2026-11-30 round: area + emitter data, budgets, validator, the four fixes, the pure logic |
| `tools/area-emitter-visuals.mjs` | writes the area / emitter / child visuals and the four fixes into the game file (safe to run again) |
| `tools/storm-visuals.mjs` | writes the two sky-storm visuals (cloud layer) into the game file and maps Oathwild's Blizzard / Meteor Storm to them (safe to run again) |
| `tools/look.mjs` | screenshots of chosen spells mid-cast, desktop + phone, real GPU, with frame cost: `node avatar-3d/spellkit/tools/look.mjs hailstorm@2.5 frost_orb@1.8:orb` (`LOOK_QUALITY=low`) → `shots/look/` |
| `tools/count-phases.mjs` | casts spells on a hand clock and counts the effects each starts (proves drops / children happen) |
| `../tests/spellkit.spec.js` | browser checks: storm, budget, no shader compiles, dispose, phone layout |

The visuals: `data/visuals.json` (the kit's own since K10). Oathwild's mapping: `prototypes/oathwild/data/spell-visuals.json`.

## API

```js
import { createSpellKit } from '../../avatar-3d/spellkit/js/spellkit.js';
const kit = await createSpellKit({ THREE, scene, camera, renderer,
  visuals: data /* or a URL */, heightAt: (x, z) => groundY, quality: 'high' /* | 'low' */, onShake });
kit.warm();                                   // compile all its materials now (after the game's lights exist)
// every frame
kit.update(dt); camera.position.add(kit.shakeOffset) /* optional, undo after render */;
```

| Call | Does |
|---|---|
| `kit.windup(caster, visual, { hands: [boneL, boneR] })` → handle | hands light up; loops until `kit.release(handle)` or `handle.stop()` |
| `kit.release(handle)` | ends the wind-up with the release flash at the hands |
| `kit.indicator(shape, { at, dir, radius, length, width, angle, kind, valid, color })` → `{ set(o), stop() }` | targeting: `circle`, `cone`, `line` — drapes over `heightAt`, painted rune rim that runs round, a sweep pulse; `kind`: valid / invalid / friendly / hostile / neutral |
| `kit.missile(from, to, visual, { speed, arc, delay })` → Promise(point) | body mesh + ribbon trail + emitters; `to` may be an Object3D (followed, aimed at the chest) or `{ dir, range }` |
| `kit.impact(at, visual, { scale, radius, dir, target })` | one-shot burst |
| `kit.ground(at, visual, { radius, seconds, dir, length })` → `{ stop() }` | lingering ground effect; `dir` + `length` for line spells (walls) |
| `kit.aura(target, visual, { seconds })` → `{ stop() }` | looping body effect (buffs / debuffs) |
| `kit.beam(from, [points], visual, { seconds, hop })` → `{ stop() }` | jagged arcs hop by hop (chain lightning) or a held beam |
| `kit.trail(weapon, visual, { base, tip, seconds })` | weapon sweep between two points in the weapon's frame |
| `kit.spread(visual, { shape, at, dir, radius, angle, length, n, every, area })` | the impact over a spell's TRUE shape: the visual's `point` phase at each of `shapePoints(shape)` (arc at 0.75 x reach, ring on the radius, line to the end, filled disc), `every` s apart, then its `area` phase once at the real radius |
| `kit.swing(at, visual, { dir, radius, angle, seconds, height, overhead })` | a crescent sweep at the true reach with no weapon needed (angle ≥ 2π = a spin) |
| `kit.missile(from, null, visual, { track(out) })` → promise with `.stop()` | a game-driven missile (a server bolt): eases from the hand onto `track`'s point every frame until `stop()` |
| `kit.shakeOn` | the game's camera-shake setting (false = `shake` layers do nothing) |
| `kit.cast(visual, { caster, hands, target, at, dir, chain, weapon, tip, onPhase })` | a whole cast, phase by phase (the Lab and quick use) |
| `kit.visualFor(spellId, { kind, element })` | the spells map, then `fallback['<kind>:<element>']`, then `fallback[kind]` |
| `kit.area(at, visual, { radius, seconds, warn, dir, seed, drops, mark })` → `{ fx, stop(), plan, drop(spot, { warn, mark }) }` | an AREA spell: the warning circle (a telegraph that fills, then flashes), the strike (the visual's `impact`), the lasting `storm.layers`, the falling pieces (`storm.drop`), then `storm.end` |
| `kit.emitter(from, visual, { dir, at, targets, seconds })` → `{ fx, stop() }` | an EMITTER spell: a carrier (a moving orb / wheel, or a totem standing `at`) that shoots its child spell in a pattern every `every` s, then bursts (the visual's `impact` + `end.count` children) |
| `kit.missile(…, { bend, layers })` | `bend` = this missile's own curve (`kit.bendFor(def, i, seed)`); `layers` replaces the travel layers (an area's falling pieces) |
| `kit.update(dt)`, `kit.warm()`, `kit.stats()`, `kit.clear()`, `kit.dispose()`, `kit.wait(s)` | `stats()`: particles, glow/smoke split, budget, effects, draws, lights lit, births refused, objects borrowed |

`visual` everywhere = a visual id, a spell id, or `{ visual, school, scale }`. Slow motion = pass a smaller `dt`
(the kit's own clock drives cast sequences, so they slow down too).

## Data: a spell visual

```json
"fire_bolt": {
  "label": "Fire bolt", "kind": "missile", "school": "fire", "windupTime": 0.9,
  "windup":  [ layers… ],  "release": [ … ],
  "travel":  { "speed": 17, "arc": 0.04, "count": 1, "every": 0.12, "from": "hand|sky", "layers": [ … ] },
  "impact":  [ … ],
  "linger":  { "seconds": 8, "radius": 4.5, "length": 8, "layers": [ … ] },
  "aura":    [ … ],  "beam": { "seconds": 0.6, "layers": [ … ] },  "sweep": [ … ]
}
```

`kind`: missile, ground, line, nova, beam, cone, melee, self, shift, summon, aura, **area**, **emitter** (decides what `cast()` plays).
`school` picks the palette (spellfx elements + blood, fel, dawn, moon, haste) and fills `{school}` in texture names
(`rune_{school}`). `ref: "<other visual>"` borrows another visual. In the game file, `spells` maps each spell id to
a visual (`"firebolt": "fire_bolt"` or `{ "visual", "school", "scale" }`) and `fallback` covers spells added later.

Colours: `hot`, `mid`, `deep`, `smoke` (from the school), `accent` (a contrasting colour per school, `ACCENT` in spellkit.js), `white`, `black` or `#rrggbb`. Phases `point` (each point of the true shape) and `area` (once at the real radius) are played by `kit.spread`. Every texture is
white-on-black; a layer's `color` is its bright parts, `edge` its dim parts (painted fire: white-yellow core, red edge).

### Area spells (kind `area`) — 2026-11-30

```json
"hailstorm": { "kind": "area", "school": "frost", "windup": […], "release": […], "aim": { "shape": "circle" },
  "impact": [ the strike, once, at the centre with the real radius — light + shake ],
  "storm": { "radius": 5, "seconds": 6, "warn": { "seconds": 0.9, "kind": "danger" },
    "layers": [ lasting: frost ground, rune ring, mist, snow, light ],
    "drop": { "every": 0.055, "everyLow": 0.08, "height": 12, "fall": 0.55, "slant": [1.2, 0.6], "scale": [0.7, 1.25],
              "layers": [ what falls ], "impact": [ where each lands ], "beam": false },
    "end": [ once, when it stops ] } }
```

Pieces land evenly over the circle (`patterns.dropPlan`, a jittered golden-angle spiral, seeded), `everyLow` on phone
quality, and are skipped as the particle budget fills (`kit.pressure()`). `drop.beam: true` = a bolt from the sky
(lightning: `drop.layers` are `arc`s). A falling piece is a pooled missile: keep it particles (plus at most a glow mesh)
— ~8 are in the air per storm. In the Lab the circle follows the mouse; a click on the stage casts there.

| id | name | what it looks like |
|---|---|---|
| `hailstorm` | Hailstorm | frost ground with a slow rune ring and rolling mist, snow drifting down, ice shards streaking from the sky every 0.055 s, each landing in a small ring with ice chips and a puff |
| `fire_pillar` | Fire Pillar | a red warning circle fills for 0.9 s → a 10 m column of fire slams down (flames raining down a scrolling flame wall), blast, ring, scorch, a big shake → 4 s of burning ground |
| `meteor_shower` | Meteor Shower | a faint fire rune; flaming rocks fall at a slant every 0.32 s with flame and smoke trails; each lands in a blast, a scorch mark, a ring and a small shake |
| `toxic_fog` | Toxic Fog | a green burst rolls out; 7 s of swirling poison cloud over a poison splat and rune, rising bubbles |
| `sacred_circle` | Sacred Circle | a thin beam of light hits the centre; a pulsing holy rune, a low wall of scrolling runes at the rim, rising motes |
| `thunderstorm` | Thunderstorm | a dark cloud low overhead, rain streaks, a flickering light; jagged lightning bolts strike every 0.28 s, each with a flash, sparks, a scorch and a ring |
| `ground_fissures` | Ground Fissures | the ground cracks with a big shake; glowing cracks open one after another (every 0.16 s) throwing rocks and dust |

### Emitter spells (kind `emitter`) — 2026-11-30

```json
"frost_orb": { "kind": "emitter", "impact": [ the final burst ],
  "emit": { "carrier": { "move": "forward", "speed": 3.2, "seconds": 2.8, "height": 1.3, "layers": [ the orb ] },
    "child": "orb_shard", "pattern": "spiral", "count": 4, "every": 0.08, "everyLow": 0.12, "spin": 0.38,
    "range": 5.5, "speed": 13, "drop": 0, "impacts": 0.35, "pulse": [ at the carrier each pulse ],
    "from": [0, 1.95, 0], "end": { "pattern": "radial", "count": 16, "range": 6.5 } } }
```

carrier `move`: `forward` (drifts along the aim, hugging the ground at `height`) or `still` (stands where you aim — a
totem). `child`: a missile visual (flies; its impact plays for the `impacts` share of them) or a beam visual (zaps).
Children are `plain` visuals (no wind-up of their own) and must stay light (≤ 40 pieces — there are dozens). `pattern`
(`patterns.emitAngles`): `radial` (evenly all round, turning `spin` a pulse), `spiral` (`count` arms turning `spin` a
pulse), `fan` (`count` across `fan` radians ahead), `random`, `targets` (the nearest `targets` in `range`; random ground
spots when none). `from`: where children leave the carrier (a totem's top).

| id | name | what it looks like |
|---|---|---|
| `frost_orb` | Frost Orb | a slow glowing ice orb with orbiting shards and a turning frost rune, spraying ice shards in a 4-arm turning spiral, then bursting into 16 shards all round |
| `fire_wheel` | Fire Wheel | two counter-spinning rings of fire with flames whirling round them, throwing flames in a fast 2-arm spiral that sink to the ground, then a fire burst |
| `storm_totem` | Storm Totem | a rune post of light on a lightning rune with a crackling orb on top; every 0.55 s it zaps the 2 nearest targets within 9 m |
| `arcane_pulse` | Arcane Pulse | a slow pulsing arcane orb; every 0.6 s a pulse (ring, motes, a ground ring) throws 12 bolts in a ring, then 20 at the end |

### Layer types (common fields: `type`, `at`, `offset`, `delay`, `life`, `fadeIn`, `fadeOut`, `opacity`, `quality`)

`at` (anchor): `point` (the phase's point), `ground`, `hands` (one copy per hand), `hand_l`, `hand_r`, `caster`,
`chest`, `head`, `feet`, `body`, `target`, `missile`.

| type | fields |
|---|---|
| `emitter` | `tex` or `texs` (random pick), `blend` add/normal, `rate`/s, `burst`, `max` (this emitter's cap), `life [a,b]`, `size [a,b]`, `sizeCurve [start,mid,end]`, `color` (1–3 stops over life), `edge`, `alpha [3 stops]`, `shape` point/sphere/disc/ring/line/cylinder/cone (a wedge ahead; `cone` = its angle), `radius` (m) or `rad` (share of the effect radius), `height`, `dir` up/down/out/outUp/in/forward/back/random, `speed`, `spread`, `up`, `swirl` (rad/s round the anchor), `gravity`, `drag`, `spin`, `rot: 0` (upright), `stretch` (streak along travel), `fps` (flipbook; default plays over life), `follow` (moves with the anchor), `converge` (gathers into the anchor), `onGround`, `duration` |
| `flipbook` | one big flipbook particle: `tex` (fx_burst, fx_flame, fx_smoke), `size`, `life`, `count` |
| `decal` | projected on the terrain: `tex`, `size` (m) or `rad`, `cone` (full angle: only the wedge in front of the anchor along the effect's direction — sprays, breath), `ahead` / `aheadRad` (centre moved forward), `spin`, `pulse [amount, hz]`, `grow [from, to, seconds]`, `blend` (normal = darkening scorch), `layer` (stack order), `follow` (re-drapes under a moving target) |
| `shell` | see-through wall: `shape` cylinder/cone/funnel/dome/sphere, `tex` (band), `radius`/`rad`, `height`, `grow`, `heightGrow`, `scroll [u,v]/s`, `repeat [u,v]`, `fade` (upward fade power), `spin`, `y`, `pulse` |
| `mesh` | glowing body: `kind` core/shard/spike/ring/pillar/arrow, `size`, `stretch`, `spin [x,y,z]`, `pulse`, `grow`, `align: false` (don't point along travel) |
| `ribbon` | trail behind its anchor: `width`, `seconds`, `step`, `tex` + `texMix`, `taper` |
| `arc` | lightning/beam between the beam's points: `width`, `jitter`, `every` (re-shape), `fork` |
| `sweep` | weapon trail between base and tip: `seconds`, `tex`; with `kit.swing`: `inner`, `phase` (radians behind — a second blade opposite = pi), `y` (lift), `lean` (a spin band's inner edge lower, m), `tilt` |
| `light` | pooled point light: `intensity`, `range`, `flicker`, `y` |
| `shake` | `strength`, `seconds` (trauma-style; `kit.shakeOffset` + `onShake`) |
| `cloud` | a storm cloud / sky rift over the point: `rad`, `y`, `thick`, `puffs`, `size`, `swirl`, `form`, `color`, `edge`, `alpha`, `texs`, `wisps`, `glow {…}`, `rift {…}` (section "Sky storms" above) |

Visual-level extras: `spin` `{ turns, seconds, height, reach, tail, inner }` — a full-turn `kit.swing` (Whirlwind)
uses these instead of the caller's numbers (steady speed, the ring at `reach` x the radius). `travel.bend` `{ side, up,
speed }` ranges — each missile of a volley on its own seeded curve (`patterns.missileBend`). `plain: true` — a child
visual with no wind-up of its own (Oathwild's look test skips it).

### Adding a spell visual

1. Copy the closest entry in `data/visuals.json` (the kit's, K10) (or add `{ "ref": "bolt_generic",
   "school": "fel" }` for a recolour). Keep each layer on one line.
2. Map spells to it in `HAND` in `tools/map-spells.mjs`, run `node avatar-3d/spellkit/tools/map-spells.mjs`.
3. Look at it in the Lab (slow motion 0.25×), then `node avatar-3d/spellkit/tools/shots.mjs <id>` for its strip.
4. `node avatar-3d/spellkit/tools/oathwild-catalogue.mjs` (the catalogue follows the mapping), then `node --test avatar-3d/spellkit/tests/*.test.js` (the data rules) — the kit also warns in the console on bad data.

New textures: add a sheet to `tools/sheets.json`, `node tools/codex-sheets.mjs <sheet>`, `python3 tools/cut-sheets.py`.
Without Codex, `python3 tools/procedural.py` makes a fallback for every id (run it first; cut-sheets overwrites).

## Textures

All 43 come from Codex paintings (7 sheets of 6 items, 1536×1024, white on black — `ref/<sheet>/painted.png`):
rune circles for fire, frost, holy, nature, arcane, shadow, lightning, poison + a summoning circle; shockwave ring,
targeting reticle, starburst; 6 flame licks; 4 smoke puffs, poison cloud, dust; scorch, frost patch, ground cracks,
poison splat, shadow stain, holy glow; spark streak, star mote, soft dot, leaf, ice shard, lightning fork; 4 wall
bands (rising light, flame wall, rune row, mist). The flame, smoke and burst **flipbooks** are animated from those
paintings (warped frame by frame) by `cut-sheets.py`. `procedural.py` keeps a drawn fallback for every id in case a sheet is ever missing.

## Performance rules

- **Two particle draws for everything**: every sprite and flipbook frame is in one atlas; glowing and smoky
  particles are two instanced meshes. CPU moves the particles (a few thousand is cheap) and writes one buffer a frame.
- **Budget**: 9,000 particles (phone quality 6,000 — same counts per effect, smaller pools; no halving since 2026-11-26); each emitter has its own `max`; emitters slow down above 60% of
  the budget and births are refused at the cap (counted in `stats().refused`).
- **Pools, made at load** (`QUALITY` in spellkit.js, high / phone): ground grids 220 / 160, walls per shape (cylinder 40 / 28…), ribbons 80 / 56, glow meshes 16 / 12 per shape (shards 32 / 24, cores 24 / 18),
  lights 6 (phone: 2). When a pool runs dry the oldest item is taken over (`stats().stolen`) — never a new object.
- **No shader rebuilds mid-game** (lessons rule 29): lights are always in the scene and always visible — only their
  intensity moves; nothing is created or disposed while playing; every pooled material is an instance of one of 5
  programs; `warm()` compiles them all at load. Create the kit before warming the game's own materials (its 6 lights
  change the light count once).
- **Quality** is chosen at creation (`quality: 'low'` = smaller pools and budget, 2 lights — the SAME particles per effect); switching = a new kit.
- Measured (Playwright, software renderer, `avatar-3d/tests/spellkit.spec.js`): 10 casters × a mixed storm of 15
  visuals for 10 s → peak 1,529 particles of 6,000, 92 spell draw calls, 61 effects at once, **0 shader programs
  compiled after warm()**, 0 pooled objects taken over, nothing left after; phone quality peak 701 of 3,000;
  three create/storm/dispose rounds leave the renderer's geometry and texture counts unchanged.

## 2026-11-30 round — owner feedback

> "Spell Lab: We are missing a section for area effect spells like [a falling blizzard and a flame strike], and
> particle emitters like [a spinning frost orb that sheds shards]. Also for the Breath / spray cone, there is a circular effect that
> doesn't make sense because it goes behind the character. Can you make it so it automatically casts a spell when you
> click on it? Because I have to scroll down to click to cast, adds extra delay. Chain Lightning causes little spheres
> along the line it draws each with its own circle, can you remove that and just keep the lightning effect except for
> start and impact? It's too much. Whirlwind should be more a spin attack around the player with fewer particles, area
> focused inside rather than out. Oh and the character is facing the wrong way, and his hat doesn't match his robes.
> Arena Missiles each missile should take a different arc."

What changed:
- **Area spells** (new kind, `kit.area`, Lab section "Area spells"): the 7 visuals above. **Emitters** (new kind,
  `kit.emitter`, Lab section "Emitters"): 4 visuals + 4 light child visuals (`orb_shard`, `wheel_flame`, `totem_zap`,
  `pulse_bolt`).
- **Breath / spray cone**: the rune circle and ring at the caster's feet (wind-up), the rune ring round him (release) and
  the round ground marks centred on him (ring, scorch, walls, rings of pieces) are gone; its scorch, glow and shock wave
  are cone decals now (new `cone` field: only the wedge in front) and its burning ground a `cone`-shaped emitter.
- **Click = cast**: a spell chip (or the Oathwild list) casts at once; a "Cast again" pill on the stage (on a phone the
  stage stays at the top while the list scrolls), Space / Enter recast; the chip stays lit and the pill names the spell.
- **Chain lightning**: no `point` / `area` pieces along the line (the spheres and their rings); the hand flash and the hit
  on each target stay; no rune ring round the caster on release.
- **Whirlwind**: `spin` — two blade trails and a bright edge circling at waist height (1.75 turns in 0.6 s), a faint
  wind wall, dust and leaves pulled IN (`converge` + swirl), a shock ring that shrinks inward, no bursts round the rim:
  ~67 pieces instead of ~690.
- **Caster**: faces the dummies (Tabard bodies face +z; the old turn by pi showed his back); the Starweaver hat is
  re-tinted from purple to the robe's deep blue (gold band and silver stars kept) — `matchHat()` in `lab.js`.
- **Arcane missiles** (the owner's "Arena Missiles"): 5 missiles, each on its own seeded curve (side bend 12-30 % of the
  distance, alternating sides, a little loft, speed 0.86-1.12x), all ending on the target.
- Pools: shard glow meshes 32 (phone 24), cores 24 (18), ground grids 220 (160) — 5-missile volleys ran the shard and ground pools dry in the 10-caster storm test.

Cost (real GPU, Playwright `--use-angle=d3d11`, one spell at its busiest, `tools/look.mjs`): kit update + draw
submission **0.7-1.3 ms a frame on High and 0.7-1.3 ms on Low** (the same counts — Low only has smaller pools); peak
pieces 130-390 per area/emitter spell (budget 9,000 / 6,000); 2-20 spell draw calls. A one-off 13-17 ms frame shows at
the start of a cast on both qualities (it was there before this round: the breath cone's "before" run had it too).
Browser test: every area/emitter spell ends cleanly, 0 shader programs compiled, nothing taken over.

## Lessons

- F4: compose from WORKING visuals (donors) plus small motif layers, not from nothing — every delivery already had a visual that plays right with its game code (spell-look.js picks the path by the visual's kind / phases); the parts only decide which donor and what goes on top.
- F4: a spell id can also be a visual id (fireball, blizzard, whirlwind): a lookup by id alone (kit.impact(at, 'fireball')) took the old visual; installParts wraps resolve too.
- F4: additive ground marks stacked over a big circle white it out (a rain's frost patch at full strength): keep area-wide additive marks faint.

- A name clash between a pool (`kit.ground`) and a method (`kit.ground()`) only showed in the first linger phase —
  give pools plural names.
- Waiting for a phase a visual doesn't have burned 15 s of kit time in the shots tool: filter steps by the phases the
  data actually has.
- A procedural burst read as a flat white disc (a "blob"); animating the Codex starburst + shock ring reads as a burst.
  Paint first, animate the painting.
- Number formats change when a tool rewrites JSON (`1.0` → `1`): edit data through the parsed object, not text.
- Pools sized evenly ran dry on the busy shape (cylinder walls) while others sat idle — size each pool by use.
- A 6-second scorch mark is not a leak: wait for the longest layer before asserting "everything ended".
- Halving particles on phones bought nothing (the phone peak was 701 of 3,000) and left the owner's iPhone with "one bullet I can hardly see": keep a global cap, never cut per-effect counts.
- Per-point bursts multiply fast: a 12-point ring of 70-piece bursts was ~840 pieces from the points alone — keep a point burst ~35 pieces and let the `area` layer carry the size.
- A storm needs its pieces in time order and spread evenly: random spots clump on one side for a second; a jittered
  golden-angle spiral (`dropPlan`) covers the circle every second and still repeats with a seed.
- A flat spin band seen from a low camera is a line: lean it (inner edge lower) so it reads as a blade ring.
- A live aiming circle left on during the cast reads as a hard-edged disc over the spell: hide it at the cast, bring it
  back on the next mouse move.
- `kit.clear()` hands pooled ground items back; an indicator handle kept by the page must go dead too, or its next
  `set()` repaints an item a decal now owns.

- **Tools overhaul T5 (2026-12-15)** — a real practice ground (`js/range-dress.js`, free: code + the Biome Kit): the Biome Kit's painted ground with a worn earth path, its textured rocks (seated, mossy) and grass tufts in place of the vertex-coloured plane and bare grey stones (rule 77); training dummies built in code (lathe-turned straw body bound with rope, straw sleeves on the cross-bar, burlap head with a stitched face and a straw tuft, a painted target bib, crossed plank feet), facing the caster.
- **Tools overhaul T3 (2026-12-15)** — the Spell Lab stage on `shared/tool-stage.js`: a night-blue sky dome to the haze, a little environment light, Reset view, the readout in a pill, Picture quality + Full screen in ☰.
- **Tools overhaul T2 (2026-12-15)** — the shared tool header's Share (`?spell=`), Picture, What's new (`data/changelog.json`, shared with the Recipe Range), Report a bug (slug `tools`), controller menus; A casts unless the menu highlight is on a control (then it presses it).
