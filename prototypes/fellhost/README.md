**Status:** 2026-12-05 night, reports #272-#276 (not yet published): the dragon really flies and lands to be fought (~1-2 min fights), far soldiers whole and lit, the dead lie down and sink away, an all-routed enemy ends the battle — section "Reports 272-276". Before that: M1 + M2 + friends, and round F1 (owner feedback 2026-12-05, not yet published): roads with bridges and fords, abilities capped against armies with real cast animations and Spell Lab looks, troops solid at every distance, the captain's horse fixed, victory fanfare, bow and arrow sounds, a Hire-and-train troop tree, Set up camp, wearable spoils shown on the captain, loot with pictures, no dodge on horseback.
**Play:** LAN dev http://localhost:8401/prototypes/fellhost/ · army tech page `tech.html` · test battles `?battle=600` (`&band=goblins|orcs|dead|wolves|dragon`) · with friends: start the game server (`cd prototypes/fellhost && npm start`, ws 8690 / wss 8691), then title → Play with friends · stable 8400 once published · public: ready to publish (games.json entry + card committed locally in rads-game-server, not pushed; the online server is not deployed yet, so live it is solo-only).
**Next:** owner plays round F1 (feel of the caps, the fanfare, the camp); the room server needs a redeploy (battle sim, overworld roads, battle-net caps — rgs release list widened locally); hire / train online sent to the server.
**Parked:** dragons on the shared map (solo only), sieges / castles (M3), fog of war, a story campaign, routing a tapped town along the roads, signposts (a House Kit piece first).

Fellhost: lead a free company across the Fellmarches. Hire and train troops in towns, meet roaming bands of reavers
and monsters on a painted map, and fight battles of hundreds of Tabard soldiers in person as an Oathwild hero —
chain lightning forks through whole ranks. In the burnt north, dragons sweep fire across your lines. Independent
project by Radley Sustaire.

## How a huge Tabard army is drawn (M0)

Every troop type (data/troops.json) is ONE Tabard look — body, the faction's armour set, a weapon, a horse for riders —
and that one look is drawn three ways, picked per soldier by distance from the camera:

| Tier | What it is | Cost |
|---|---|---|
| Near | Full Tabard characters (real skeleton, real clips, cloth capes) from a small pool per troop type, given to the nearest soldiers in view | ~20 on phones, ~36 on desktops |
| Mid | The same soldier BAKED: every clip (idle, walk, run, attack, hit, die) sampled into a vertex-animation texture; one instanced draw per troop type plays any clip on any number of copies; armour + body + weapon shrunk to ~1.5–2.2k triangles with one shared texture | one draw call per troop type |
| Far | Picture cards rendered from the mid soldier at load: 8 directions × idle / walk / run / attack / dead frames, plus a livery mask | one draw call per troop type |

Soldiers move between tiers with a dithered cross-fade: both tiers draw exactly complementary pixels for ~0.35 s (near)
or across a 7–9 m band (far), so nothing pops. Livery colours ride on the cape / tabard / shield vertices, burning and
charred soldiers are a per-copy number, and every shader is built before the battle shows (`shared/shader-warm.js`).
The full write-up with measured numbers: [docs/ARMY-TECH.md](docs/ARMY-TECH.md).

**Additions for Crownmarch (2026-12-17, all optional: Fellhost itself does not use them, its battles are unchanged).**
R1: `createArmyRenderer({ groundAt, nearOnly, qualityOverride })`. R3: `army.ensure(kinds)` adds troop types while a
battle runs (a soldier whose type is not ready is simply not drawn for that moment; types bake one at a time);
`bakeStore` (`js/render/bake-store.js`: a bake — the vertex-animation textures, the simplified soldier, its atlas, the far
cards and their mips — gzipped into IndexedDB under a key naming its look, faction, budget and card size; a second visit
reads it back in ~0.06 s a type instead of baking 1–3 s); `lazyNear: true` (a type's near characters are built the first
time one of its soldiers is wanted close up); `look.scale` on a Tabard troop (troop-look.js: set on the body, so the bake
keeps it). Crownmarch's first-visit / second-visit load times are in its checklist ("R3 results").
R5 (2026-12-17): `troop-look.js` — `look.set` may name any Tabard armour set (`'crownwall'`, `'saltwind'` …; the four types
stay the faction's recolours), worn with the faction's cape and shield; crossbows and guns (`wpn_gun_*`) attack with Tabard's
shoot clip (crossbows had slashed). Fellhost's own troops are unchanged (its crossbowmen are fal monsters).
2026-12-22 (Crownmarch lag report #326, all optional — Fellhost itself unchanged): `pace` (an async "wait for the next
frame") is awaited between a bake's steps — Tabard's own build steps, every 8 sampled frames of a clip, the far cards — and
between near characters, so a type baked during play never freezes a frame (a desktop's slices ≤ ~200 ms); lazy near
characters get their shaders built (`warmShaders`, hidden) before any is handed a soldier (the unused `warmLater` list
did nothing: 4–7 programs compiled at a type's first close-up); `army.warmNear(key, n = 1)` builds n near characters now
(behind a loading screen: a visit's first Tabard build — its data, face and hair set-up — is no longer paid in play).

## M1 — the playable slice (2026-12-05)

**Plays like:** you name a captain, pick an Oathwild class (Stormcaller, Warrior, Mage, Ranger, Cleric, Shaman — names,
blurbs and every ability's numbers come from Oathwild's own rules, imported) and a Tabard banner, and see your captain
in 3D. You ride out from a town with 30 militia and 400 silver onto a painted miniature map of the Fellmarches: tap /
click to ride, or WASD / the stick (W = north). The clock runs while you ride (or press Wait). Brackenwald reavers,
goblin war bands, orc raiders (from day 3), the restless dead and wolf packs roam out of their lairs; a band stronger
than you hunts you, a weaker one runs. Meeting one opens the line-up (your troops against theirs, how strong) — Fight, or
pull back (a band that rode you down keeps some stragglers). The battle lays both sides out at real numbers (up to 300
a side on phones, 700 on computers): foot in the middle, bows behind, riders on the wings, you at the front, on
horseback or on foot. You fight third-person: a held basic attack (a swing, or a bolt for casters / bows), three class
abilities (areas, never bullets: Chain Lightning forks from soldier to soldier through whole ranks; Cleave, Whirlwind,
Charge, Fireball, Frost Nova, Smite…), dodge (no damage while dodging), mana and cooldowns. Orders answer at once with a
ring and a horn: follow me, hold here, charge, form a line (across your facing, archers a step behind), to everyone or
just foot / archers / riders. Win: killed vs wounded per troop type, experience for the survivors, hero experience and
levels, silver and Oathwild spoils (rolled from the beaten band's own loot table). Lose: taken — a share of the company
and silver gone, you wake at the last town; never game over. Towns: hire militia (a daily pool), train along the tree
(look first, then commit), see your company, sell spoils, rest a day. Wages each morning (unpaid troops leave), the
wounded heal over days. Saves on the device and to the account while signed in (the whole conflict kit).

| File | What it does |
|---|---|
| `index.html`, `css/fellhost.css`, `js/main.js` | The page: the one renderer, modes (title → new company → map ⇄ town / band met → battle → results), keys / controller / touch, saves + cloud saves, `window.gameEye` |
| `js/rules.js` | Imports Oathwild's rules (boot.js): classes, spell rows (`spellRow`), monsters (`monsterDef` → foe troop stats), loot (`rollItem`) + `data/overlay.json` |
| `js/sim/overworld.js` | Pure seeded overworld: the land from the seed, bands, lairs, clock, chase / flee, meetings, towns |
| `js/sim/company.js` | Pure company rules: hire, troop tree, wages, healing, battle result → roster, spoils |
| `js/sim/hero.js` | Pure hero in battle: moving, basic attack, three Oathwild abilities as areas, chain lightning that forks, dodge, mana |
| `js/sim/field.js` | Lays out a field battle (company vs band, side caps, formations) and tallies it |
| `js/play/map-play.js`, `js/render/overworld-view.js` | Riding the map; the painted miniature map (Biome / Tree / House / Water kits) |
| `js/play/battle-play.js`, `js/render/hero-look.js`, `js/render/spell-looks.js` | The battle on screen; the captain (Tabard + Fauna Kit horse); the big spell looks |
| `js/render/troop-look.js` | (M1 addition) Oathwild monsters as troops: their own fal bodies baked into the same three tiers |
| `js/ui/screens.js`, `js/keys.js` | Every screen and window; the two key tables |
| `data/world.json`, `data/overlay.json`, `data/tuning.json`, `data/changelog.json` | Towns + bands; class / ability overlay; every feel number; What's new |


### M1 hand-back card (2026-12-05)

- **Play:** http://localhost:8401/prototypes/fellhost/ (dev); a 600-soldier test battle `?battle=600` (`&band=goblins|orcs|dead|wolves`). Not published (the lead helper publishes).
- **Checked:** 24 new node tests (overworld 6, company 8, hero 6, save 4; 38 in tests/ with the lead's battle + dragon tests, all green); game-lint clean; `tools/check-m1.mjs` on desktop (1366×860) and phone (402×780 at 3×, processor slowed 4×): title → new company → map (W rides north / a tap rides) → company → town tabs → menu, settings, controls → a band met → battle → cast → charge → leave → results → map, then 600-soldier, goblin and skeleton battles — **zero console errors on both**, screenshots in `shots/m1/` looked at. Strict screen walk (`tools/walk-screens.mjs fellhost`, 18 screens): **36 of 36 clean** (desktop + phone). Frame times at 600 soldiers: **desktop 5.8 ms (p95 7.7 ms, 171 fps)**, **phone page 16.9 ms (p95 33 ms, ~59 fps; CPU 15.3 ms with the 4× slowdown; the desktop GPU is not slowed, so real phones may differ)**. Battle load 8–12 s (each troop type is baked at the start of a battle); monster bands ~10 s desktop, ~31 s on the slowed phone page.
- **Not checked:** sound (no ears in a headless browser), a real phone / controller by hand, feel and balance (nobody has played it).
- **Still broken / known:** a battle bakes its troop types every time (cache them across battles — needs a change in js/render/army.js); the phone battle's frame-time spikes (p95 33 ms) on the slowed page; spoils can only be sold, not worn.
- **Still to do:** online play on the title (the lead's js/net/client.js is not loaded by a page yet), equipping spoils, M2 dragons in battle.
- **Guessed:** start with 30 militia + 400 silver at the first town; 6 classes offered (Stormcaller, Warrior, Mage, Ranger, Cleric, Shaman) with 3 abilities each from their Oathwild trees (data/overlay.json); damage = Oathwild multiplier × repeats × hero power 28 (+12 % a level); chain lightning 34 arcs, fork 2, 7 m jumps, ×0.88 a jump; hero 420 health, 80 mana; side cap 300 phone / 700 computer; bands grow ~12 % a day up to 6× (mid-game bands ≈ 200–280); band names (Brackenwald reavers, goblin war band, orc raiders from day 3, the restless dead, wolf packs) and town names (Harrowford, Coldbrook, Wendlow, Greystave, Thornhallow, Millbeck); upgrades cost the troop's xp + half the price difference; wounded share 60 %; defeat = 45 % of troops and 30 % of silver taken, you wake at the last town; leaving the field = no capture, no spoils; pulling back from a band that caught you leaves 6 % behind; wages each morning, 10 % of the unpaid share leaves; 30 % of the wounded heal a day; foes' looks: Oathwild's fal monster bodies (goblins, orcs, skeletons, wolves), reavers in Stonehollow Tabard gear; your banner = one of five Tabard factions; keys: WASD, arrows look, Space attack, Shift dodge, 1–3 / Q E R abilities, F1–F4 / Z X C V orders, T who hears; map: WASD, Space wait, P company, F / B fight or pull back; controller: A attack, B dodge, X Y RB abilities, d-pad orders, LB who; the hero's spell looks are Fellhost's own spell-looks.js (rings, discs, beams, sparks, pooled lights) rather than avatar-3d/spellkit; no tall grass on battlefields (it hid the ranks).
- **Not yet played by a person.**

## Round 2 (2026-12-05): dragons + playing with friends

- **Dragon battles (M2):** Ashfang lairs in the Cinderfells (the burnt north, marked on the map with a skull and basalt).
  Ride within 34 units and he wakes; from day 6 he may find a company in the northern half each morning. A meeting
  window (Fight / Ride away), then a battle against him and his brood (drake whelps on Oathwild's drake body + reavers):
  the lead helper's dragon sim (warned fire passes down your densest formation, panic and burning, landing at half
  health, tail swipes) with a floating boss bar, toasts for the warning and the landing, archers loosing at him
  whenever he is in reach, and the hero's areas + chain lightning hurting him (a cast in reach is aimed at him). Beat
  him: his hoard (600 silver + 3 items 4 levels up) and he sleeps 12 days; lose: you flee (no prisoners).
- **Playing with friends:** title → Play with friends (js/play/online.js on the lead's js/net): start a shared map or a
  quick battle (public / invite only), join by code, invite link (`?code=ABCD`) or QR, quick join, the public list;
  the lobby / Room window shows the code big, the QR, a copy-link button, seats (host, ready, fighting, away) and the
  host's options read-only for others; Leave the room in the ☰ menu. The shared map draws friends as pieces with their
  names; a band meeting you pulls in friends nearby. Online battles use the same battle screen: your hero moves at once
  and is sent, abilities go to the server as chain / nova / fire / heal (+ a new `strike` for the held attack), other
  captains are drawn with their own class and banner. Solo play never touches the net layer.
- **Map towns fixed:** every town and road was drawn only as its shadow on any map after the first (PCFSoft shadow type,
  removed in three r186 — lessons rule 95).

### Round 2 hand-back card

- **Checked:** node tests 64 in tests/ + tests/net/ (incl. 3 new dragon-lair, 3 new game-online; all green); game-lint clean; game-reach 0 unreached;
  strict screen walk 42 of 42 clean (21 screens incl. dragon-meet, dragon-battle, online; desktop + phone);
  `tools/check-dragon.mjs` desktop + phone: meeting window, lair on the map, the warning cone, the breath, the landing,
  chain lightning on the dragon (hp 602 → 387 phone), results won, **0 console errors**, desktop 9.6 ms a frame (348
  soldiers + dragon); `tools/check-online.mjs` (server started + stopped by the script, two pages in one browser): room
  made, joined by the invite link, both seated, host starts, **both pages run the same battle (same tick 501, same
  fingerprint)**, shared map with each other in view, **0 console errors**. Screenshots: `shots/m2/`, `shots/online/`.
- **Not checked:** two real devices over the LAN / internet, phones online, sound, feel.
- **Still broken / known:** in the first online run the two pages' fingerprints differed once at the same tick
  (the once-a-second group check pulls them back — the lead's netcode); towns visited online change your roster only on
  your page until you re-join; dragon fire looks are the lead's fx.js (the breath is brief from the hero camera).
- **Guessed:** lair range 34 units, sightings from day 6 at 20 % a morning in the north half, 12 days asleep, hp
  2,400 + 40 a day, brood 30–60 (+2 a day) of 60 % drake whelps / 40 % reavers, hoard 600 silver + 3 items, a lost
  dragon fight = a flight (no capture), drake whelps drawn with the drake body at 1.5 m; online: class abilities →
  chain / nova / fire / heal, held attack → `strike` (0.5 s, 1.1 × power, 3 m), friends drawn blue on the map, bot
  captains in green Ashford livery, other captains' look from their class + banner (a bot is a warrior), room name
  "<name> and friends", the server on this host 8690 / 8691.

| File | What it does |
|---|---|
| `js/sim/battle.js` | The battle simulation (pure, seeded, 20 Hz): groups with orders and rank slots, time-sliced soldier brains, Crowd Kit spacing, melee / arrows / riders' charges / spears against horses, morale and rout, chain lightning that forks, cones of fire that burn both sides and make the rest scatter, a small per-group snapshot for online play |
| `js/render/troop-look.js` | A troop type's Tabard soldier (and horse) — used for the near tier and for baking |
| `js/render/vat-bake.js` | Bakes a soldier into vertex-animation textures + one atlas (own skinning of positions and normals, per-mesh simplification) |
| `js/render/army-mid.js` | The instanced baked soldiers + the dither shared by all tiers |
| `js/render/army-far.js` | Impostor atlases + the far cards |
| `js/render/army-near.js` | The near pool and its dither fade |
| `js/render/army.js` | Picks each soldier's tier every frame and hands them over |
| `js/render/fx.js` | Lightning arcs, the telegraphed fire cone and flames, arrows |
| `tech.html`, `js/tech/tech.js` | The army tech page |
| `tools/measure-army.mjs` | Measures 200 / 600 / 1,200 / 2,000 soldiers on desktop and phone-sized pages |

## Round F1 (owner feedback)

**Roads (F1.1):** roads now join every town over the land — planned by Net Kit (`netkit/js/roads.js` routing over the
map's own heights, the lake walled off; town ↔ town = road, village links + the loop = track) and drawn as wide painted
ribbons (light packed earth, darker worn edges, cart ruts). One or two rivers run from the map edge down to the lake;
every place a road meets one is a Net Kit crossing (a timber / covered / stone bridge by the nearest town's building
culture, or a ford with stepping stones on a track over shallow water). Riding on a road is 1.35× (off-road rivers 0.5×),
for you and the bands. Data: `map.roads` / `map.rivers` / `map.crossings` (js/sim/overworld.js, pure + seeded, ~6 KB
a map); tests `tests/roads.test.mjs`; pictures `shots/f1/`.

**Abilities (F1.2 + F1.10):** every hero ability now plays its own Tabard clip (`data/overlay.json` `castClips`: staff
casts, wand cast, bow, arc cut, lunge…; in the saddle only the upper body plays it over the riding pose), winds up for the
sim's wind-up and is RELEASED after it, and is drawn by the Spell Lab with Oathwild's own recipe for it
(`js/render/ability-fx.js`: hands light up, missiles, bursts over the true shape, lingering ground, chain lightning as one
painted beam per jump); Fellhost's readable rings stay underneath. Chain lightning's jumps land one after another
(`stagger` 0.06 s a jump, in the sim too). Rebalance (`data/overlay.json` `mass`, `js/sim/battle.js` `capped`): every area
has a target cap (nearest first), damage falls to the rim (`edge`), the rest inside are scattered (pushed + 1.2 s panic,
not hurt); chain lightning 10 arcs (was 34), ×0.7 a jump (was 0.88), 4.5 m jumps (was 7); Fellhost's own cooldowns
(5–22 s) and mana (10–35; pool 100, 2 back a second — was 80 and 5); the basic shot is weaker (0.5 × power) and slows you
a moment; AI riders hunt a captain within 70 m; AI archers walk into reach. Numbers on every ability card and button.
Online (`js/net/battle-net.js` SPELL) capped the same way. Tests: `tests/balance.test.mjs` (caps, rim, line/cone caps,
chain falloff + stagger, 300 v 300 ≤ 8 % a cast, mana, 8 v 40: chain spam loses, a skilled mix wins) +
`tools/balance-probe.mjs` (the table below).

| One cast into 300 reavers (worst of 3 spots, kills by the hero) | before L1 | before L10 | after L1 | after L10 |
|---|---|---|---|---|
| Chain Lightning | 14 (4.7 %) | 34 (11.3 %) | 3 (1 %) | 10 (3.3 %) |
| Shock Nova / Thunderclap | 44 (14.7 %) | 44 (14.7 %) | ≤ 10 | 10 (3.3 %) |
| Frost Nova | 0 | 44 (14.7 %) | 0 | 11 (3.7 %) |
| Explosive Arrow | 32 (10.7 %) | 32 (10.7 %) | 8 | 8 (2.7 %) |
| Lava Pool | 87 (29 %) | 66 + 36 wounded | 13 | 14 (4.7 %) |
| Whirlwind | 24 (8 %) | 30 (10 %) | 11 | 11 (3.7 %) |
| Chain Lightning, sustained | every 2.5 s, 10 mana of 80 (+5/s): endless | | every 7 s, 28 mana of 100 (+2/s): 3 quick, then one per 14 s | |

**Troops look solid at every distance (F1.3) and the captain's horse stays (F1.7):** one cause — the near tier's dither
fade was patched onto SHARED materials (Tabard soldiers of a troop type; every clone of the Fauna Kit horse, the
captain's too) and three.js uploads a material's uniforms only when the material changes between draws, so soldiers drew
with a neighbour's fade and a fading cavalryman dithered the captain's horse away. Each near character now owns copies
(`js/render/army-near.js`, same textures + program); a freshly handed-over character starts its clip where the baked one
is (no two-pose ghost). If a horse is ever gone anyway, the captain plays the stand-up clip and fights on foot
(`hero-look.js` `horseOk` / `dismount`). Checks: `tools/check-tiers.mjs` (5 / 9 / 15 / 30 m, coverage of the formation vs
all-baked, moving), `tools/check-f1.mjs` (the horse carries no fade patch; a hidden horse → dismount).

**Sounds (F1.4, F1.5):** a win plays `victory.fanfare` (a rising trumpet call), a loss `defeat.horn`; bows twang
(`arrow.shot`), arrows land with `arrow.hit.ground / flesh / armor` (new Sound Lab ids), the staff / wand basic attack
zaps (`wand.bolt`), spells use Oathwild's own cues; all crowd sounds pooled and throttled (`js/play/battle-sounds.js`: one
volley twang per 0.12 s, louder for more bows, panned, quieter with distance; one landing of each kind per 0.09 s).

**Hire and train, camp, gear (F1.6, F1.8, F1.9):** towns open on **Hire and train**: the whole troop tree with every
number, hire / train 1, 5, 10 or all; the first town says what it is for, and the map points to the nearest town until
the first hire. **Set up camp** (map button, C / B on a pad): rest 8 h, until morning or until the wounded are fit (time
×3, the wounded heal 60 % a day instead of 30 %; bands still roam and can break the camp), a camp window with Rest,
Troops, Your gear and Spoils. Spoils are whole Oathwild items now: armour and weapons can be WORN (`js/sim/gear.js`:
armour/health/power with numbers; Oathwild's own mapping draws the worn armour as Tabard pieces on the captain, the class
keeps its weapon). Results list every piece of loot with its Icon Kit picture and a "Wear it now" button. No dodge on
horseback (button greyed: "Dismount to dodge").

### Round F1 hand-back card

- **Checked:** node tests 83 green (tests/ + tests/net/: balance 7, gear 4, camp 3, roads 5 new); game-lint clean; game-reach 0 unreached;
  `tools/check-f1.mjs` desktop + phone, **0 console errors**: first-ride hint → town tree → hire 20 → train 45 spearmen + 5 bowmen → a
  mounted battle (horse in place every frame, no fade patch on it, dodge refused "Dismount to dodge") → chain lightning (wind-up +
  jumps screenshots) → the horse hidden → the captain gets down (on foot in the sim too) → a win with the loot list + pictures →
  wear a chest piece + legs → seen on the captain in the next battle (`robe_wanderer`, `chausses_ironlink` on the Tabard) → camp:
  rest 8 h (time +8 h, wounded 24 → 22) → the next battle fields the hired + trained troops. `tools/check-m1.mjs` desktop + phone 0
  errors (W rides north again — a camp edit had broken keyboard / stick riding for one build, caught here). `tools/check-online.mjs`:
  two pages, same battle (304 soldiers, tick 459 both, hashes equal), shared map, 0 errors. `tools/check-tiers.mjs`: coverage of
  your formation at 5 / 9 / 15 / 30 m and moving = the all-baked coverage (ratio 0.995–1.009), desktop + phone; the old build
  had the fade patch on the captain's horse and 3 near materials drawn by several characters, the new one 0 and 1 (unpatched).
- **Frame time at 600 soldiers:** desktop 6.2 ms (p95 8.3) vs 5.8 (7.7) before; phone page (4× slower processor) 19.0 ms (p95 35)
  vs 16.9 (33). Slightly up — the Spell Lab pools + sounds; within run-to-run noise on the phone page, not on the desktop.
- **Server code changed:** js/sim/battle.js (caps, staggered chain, AI riders hunt captains, AI archers close in), js/net/battle-net.js
  (SPELL caps), js/net/world-room.js (shared road speeds), js/sim/overworld.js (roads, rivers). Its release needs netkit/js,
  housekit/js, worldbuild/js, worldgen/js and oathwild/js/world (rads-game-server 20ad67b, local, not pushed).
- **Weak spots:** a perfectly kiting script still beats 8 v 40 at ~80–90 % health with ranged classes (spam alone loses); the
  coverage check never dropped even on the old build, so the see-through bug is fixed from its cause, not shown by a number;
  sounds picked by measurement, not by ear (the fanfare is a herald trumpet call — may read as cartoony); bridges are code-built.

## Reports 272-276 (owner 2026-12-05)

- **#272 the dragon "runs around in the air"; spells too weak, no mana, hits seem to do nothing.** Causes: the sim snapped
  its heading and slid at 24 m/s while the view played the drake's RUN gait (legs galloping in the sky); it circled
  95 m out at 26 m up (out of every reach), landed once at half health; the hero's hits counted only in a page-side
  helper, a caster's basic shot never aimed at it (no soldier in front = no shot), and nothing showed a hit. Now
  (`js/sim/dragon.js`): heading + air speed + a turn rate of 1 rad/s, banking into turns (d.bank), climb / sink
  limits, wing beat d.flap (hard climbing or slow, gliding when it dives), a circle of 45 m round the fight that rises
  and dips, strafing passes lined up from 60 m back (pure pursuit down the line, the mark down for the whole run-in).
  The view (`js/render/dragon-view.js`) plays the new 'fly' pose (`avatar-3d/fal/js/beast.js`: legs tucked, wings beating
  with motion.flap) and 'rear', banks and pitches the body, flinches and flashes on its own material copies.
  The hero's attacks are in the pure sim now (`js/sim/hero.js` setBoss): aimed spells, bolts, beams and basic shots
  reach it in the air (×0.65), swings and areas when it is down (×1.35 there); basic hits on it give 4 mana
  (`data/tuning.json` manaOnBossHit). Archers (≤ 30 a second) and foot beside a grounded dragon (≤ 24) chip at it
  (×0.4 of a blow on a man). Numbers float off every hit (`js/render/floaters.js`). Health 2,400 → 2,100 base, armour
  6 → 1; breath 26 + 4 s burn → 22 + 2 s burn. Found on the way: every area query used a 96-slot neighbour buffer, so
  the 64 m breath "saw" only the first 96 soldiers the hash met — often nobody inside the cone (`battle.js` `wide`
  buffer; the breath now really burns the marked cone, hit 0 → 63 in the test pass).
  Measured (`tools/dragon-sim.mjs`, day 8, hero level 4, 84 troops, 2 seeds × 6 classes): killed every time in 85-183 s
  (median ~120 s; casters 85-120 s, warrior / shaman 137-183 s), the hero never down, no mana for any ability 0-9 % of
  the fight, 2-4 landings, first at 31-37 s.
- **#273 "no viable way to attack the dragon. It should land …".** It lands every 16-22 s of flight, or sooner once it
  has lost 14 % of its health since take-off, 16 m out from your densest block; stays down 10-12 s (tail swipes warned,
  one warned ground breath); 1.6 s before it takes off it rears up with its wings raised ('rise' event + toast).
  Troops told to Charge go at a grounded dragon (`battle.js` setBoss). Toasts for "coming down", "lands — order a
  Charge", "rears up".
- **#274 far soldiers unrecognizable.** `js/render/army-far.js` (whole write-up at its top): cards framed from the
  ground (the old bake cut the feet and shins off and sank every far soldier), for each soldier's highest / widest reach
  in any frame (spears), an empty border so mips never bleed; plain colour + a normal atlas lit in the card shader by the
  battle's own sun / sky / ground (`readLights`); our own coverage-keeping mips (`js/render/cutout-mips.js`); cells
  72 × 112 on computers. The baked (mid) tier now reaches 80 m on computers (was 55; band 12) and 38 m on phones (was 34).
  Frame time, 600 soldiers looking across both armies (desktop page): 5.48 → 5.39 ms; phone page 2.34 → 2.45 ms.
  Before / after at 20 / 50 / 100 / 200 m: `shots/lod/` (`tools/check-lod.mjs`, crops at the real pixel size).
- **#275 far corpses standing.** A dead far soldier was an upright card of a lying body; now the lying body is baked from
  above and laid flat on the ground the way he fell; every dead soldier lies 24 s (phones 14 s), sinks 0.6 m over 4 s
  fading out, and is gone (`army.js` corpseLinger / corpseSink, corpseCheck for tests).
- **#276 "4 foes ran away … troops set to charge stand still. The round should have ended."** `battle.js` result(): a
  side whose every remaining soldier is in a routed group (or gone) has lost; a hero still standing keeps his side in it;
  a Charge with nobody standing chases the nearest fleeing group. Toast "The last of them break and run".
- Checks: node tests (rout 5, dragon 9 incl. the fight goal, far-tier 4; all 97 in tests/ + tests/net/ green), `tools/check-reports-1205.mjs`
  (dragon flight / landing / rise / hits / rout on desktop + phone), `tools/check-lod.mjs` before / after.

## Tests

- `node --test prototypes/fellhost/tests/` — battle sim: rank slots, determinism (same seed + orders → same battle),
  armies fight to a result, nobody overlaps, chain lightning forks with falling damage, fire cones, counters, orders,
  snapshot size, cost of 2,000 soldiers a step.
- `node prototypes/fellhost/tools/measure-army.mjs --shots` — the frame-time table in docs/ARMY-TECH.md.
