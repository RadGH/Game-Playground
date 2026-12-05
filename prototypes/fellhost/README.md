**Status:** M1 slice + M2 dragon battles + playing with friends (2026-12-05, owner asleep — not yet played by a person): title, new company (6 Oathwild classes, 3D captain), painted overworld, hiring + the troop tree, field battles of hundreds a side, results, saves; Ashfang's lair in the burnt north with warned fire passes and a boss bar; rooms with codes / QR / invite links, a shared map and battles with friends on the game server.
**Play:** LAN dev http://localhost:8401/prototypes/fellhost/ · army tech page `tech.html` · test battles `?battle=600` (`&band=goblins|orcs|dead|wolves|dragon`) · with friends: start the game server (`cd prototypes/fellhost && npm start`, ws 8690 / wss 8691), then title → Play with friends · stable 8400 once published · public: ready to publish (games.json entry + card committed locally in rads-game-server, not pushed; the online server is not deployed yet, so live it is solo-only).
**Next:** owner plays and tunes (`?tune`); the public server address (TODO in docs/NETCODE.md); hire / train online sent to the server; equipping spoils.
**Parked:** equipping spoils (they sell), dragons on the shared map (solo only), sieges / castles (M3), fog of war, a story campaign.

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

## Tests

- `node --test prototypes/fellhost/tests/` — battle sim: rank slots, determinism (same seed + orders → same battle),
  armies fight to a result, nobody overlaps, chain lightning forks with falling damage, fire cones, counters, orders,
  snapshot size, cost of 2,000 soldiers a step.
- `node prototypes/fellhost/tools/measure-army.mjs --shots` — the frame-time table in docs/ARMY-TECH.md.
