# Wyrmroad

**Status:** 2026-12-16 Round 3, R1 (owner: "simplify controls to just four buttons … each class gets one spell … reduce the amount of knockdown"; plan `agent/wyrmroad-r3-checklist.md`): four buttons — Light, Heavy, Spell / Action, Defend (a shield blocks, everyone else dodge-rolls, a just-in-time roll readies a counter); jump, dash, grab / throw, Breaker, mana and the second spell are gone; one spell per class that charges and grows at levels 4 / 8 / 13 / 17 (Fire Bolt became the Fireball); far fewer knock-downs (bots, five chapters, every class: enemies unhittable 26–56 % of their life → at most 11.4 %, 4–31.5 → at most 7.2 knock-downs a minute, `tools/kd.mjs`); the phone's four-button diamond makes the band under the street shorter; online protocol 2. Before that 2026-12-06 (Tabard O16): the creator's Face tab takes up to three face marks (a row offers only marks that do not clash), face paint / tattoo designs + colour, lips, eye paint + colour and age (`js/ui/looks.js LOOK`, `render/hd-map.js faceLook` passes them, the online look cleaner keeps the marks list; test `tests/ui/preset-save.test.mjs`). Before that 2026-12-06 (Tabard O15): the creator lists Tabard's 14 beards (8 new, with volume in high detail) and a Hair tab "Hair extras" + colour (`js/ui/looks.js LOOK.hairExtra`, `render/hd-map.js faceLook` passes `hairExtra`). Before that 2026-12-03 night (Tabard P1): the Duelist holds its own off-hand knife in high detail (`hd-models.json heroes.offhand` -> Tabard `off:<id>`), high-detail heroes walk with Tabard's planted-feet walk at ground speed and jog at the usual 4.2 m/s walking pace (hd.js `gait`). Earlier: high-detail heroes move with Tabard's extra clips (2026-12-03, section below): moves by the weapon held, two blades for the Duelist, the new run, fall + get-up, story poses. Earlier: Arcanist bot keeps its distance (2026-11-29): kites at bolt range, Rift Steps out of a coming blade, shoots with Heavy + Fire Bolt — beats Captain Vessa 16/16 (was 0/16), every chapter solo. Fairer fights (2026-11-28, owner report #122): 2 s knock-down guard after getting up, Lantern Hounds pounce less, Captain Vessa (Saltmere Docks) softened. high-detail models (2026-11-23): a first-start choice between High detail (hand-painted fal.ai monsters + Tabard heroes wearing their gear) and Legacy (Chibi 2.6), switchable live in Settings; the wisps are elementals now. Round 2 (2026-11-21) — three acts: Act I's six chapters, then two choices split the road four ways (24 chapters, 12 per play-through, four endings), staged cinematics, 286 gear pieces, levels to 20, local co-op 1–4 and online rooms. Owner played round 1 (23 reports, all fixed this round).
**Play:** LAN stable http://192.168.1.34:8400/prototypes/wyrmroad/ (https for controllers: https://192.168.1.34:8442/prototypes/wyrmroad/) · dev 8401 · public https://games.radgh.com/wyrmroad/ · online rooms: LAN dev `tools/game-servers.sh start wyrmroad-dev` (8641 / wss 8643; stable 8640 / 8642), live wss://games.radgh.com/ws/wyrmroad
**Next:** Round 3 R2 — the old Chibi system goes, Tabard for everyone (`agent/wyrmroad-r3-checklist.md`); owner plays the four buttons on a phone and a controller (feel of the roll, the counter, the spell charge). Read in-game reports first.
**Parked:** high-detail leftovers (below: giants and flame ghosts stay legacy, the creator and item icons are legacy); enemy groups that work together beyond healers, a cart-ride bonus stage, New Game+, more heroes (genre sheet "grow it" list — docs/PLAN.md Rounds). Model Library Meshy enemies not used (owner decides).

## UI Kit (K3, 2026-12-04)

Sheets, controller menus, the touch stick and buttons, Report a bug sending and the key / button names run on the playground's shared UI Kit (`uikit/`, README there): `js/ui/kit.js` openSheet = kit windows with the `.wr-sheet` classes, `js/ui/padnav.js` = the kit's navigator + Wyrmroad's back and layers, `js/ui/report.js` = the kit's reporter (same form), `js/input/touch.js` = kit stick + buttons + iPhone reset, `js/input/bindings.js` keeps its schemes and takes the kit's names. New with it: a sheet that fills the phone goes full screen (`.wr-sheet-full`), the tap that opens a sheet never closes it, and the Controls sheet reads "Right Shift" / "D-pad up" instead of "Shift" / "Button 12". The kit's unit test checks Wyrmroad's keyboard layouts have one owner per key, also with two players on one keyboard.

## High-detail moves (2026-12-03, Tabard's extra clips)

Tabard bodies (high detail) get Tabard's extra clips (`avatar-3d/tabard/js/anims-extra.js`) in `js/render/hd.js`. `js/render/hd-clips.js` turns each Wyrmroad move name into a clip that fits what is held: the Vanguard's great sword (hd-models.json `heroes.held` now lists the weapons-round two-handers, daggers, spears and staffs first) swings two-handed (twohand, smash2h, overhead2h, sweep, slam, whirl), the Duelist's two blades (its own off-hand knife since Tabard P1: `heroes.offhand` -> `off:<id>`; `heroes.offhandBlades` mirrors the main one only when none is found) dualStabR / dualStabL / dualFlurry, the Arcanist's staff staffSwing / thrust2h / castStaff, the Warden's mace chop / smash / hack / uppercut and the shield bash and block; any other move whose name Tabard has (overhead, kick, throw, cheer, kneel, pray, point …) plays that clip — story people included. A one-shot's blow meets the sim's wind-up from Tabard's measured strokes (`data/anims/strokes.json` `contact`). The dash runs the new run at the hero's speed (planned speed scaled), hits take turns between two staggers, a knock-down plays `fall` and the get-up `standUp` (through the get-up grace). Heroes' capes use Tabard's fine cloth grid. Only the clip data for the kinds held is fetched; no new network traffic (everything follows the sim's existing move events). Tests: `tests/render/hd-clips.test.mjs` (every class move on its weapon), browser `tests/ui/hero-anims.mjs` (four classes on desktop, the Duelist on a phone: walk, dash, three attacks, a heavy; 0 errors; `tests/shots/hero-anims/`).

## Saved look (2026-12-03, Tabard helper)

Every hero keeps a Tabard look preset (`hero.preset` in the save, so the account copy carries it; `js/save.js heroPreset`, `js/render/tabard-look.js`). The creator's **My saved look** loads the traveller the Tabard dressing room or Oathwild left (localStorage `tabard.look`): body, face, hair, name and banner over the class's clothes; a new hero hands its looks back. The banner rides in the Chibi look as its short code (`look.banner`, `look.bannerOn`; `net/protocol.js cleanLook` lets it through) and shows on high-detail heroes (`hd-map.js` → `hd.js`). The legacy Chibi models do not draw banners. Old heroes get a preset made from their look. Tests `tests/ui/preset-save.test.mjs`.

**Helmet / cape / face cover (Tabard F12, 2026-12-03)**: ☰ → Settings has *<hero>: show helmet / show cape / face cover open* for the current hero. They live in the hero's look (`showHelm`, `showCape`, `faceOpen`, only non-defaults; `tabard-look.js setDisplay`) and preset (v3), so the save and the account copy keep them. `hd-map.js` puts them in the high-detail spec (a different key: the body rebuilds or comes from the pool). Mid-chapter: this device's heroes change at once; online the client message `display` sets the hero's look on the server and every snapshot carries it. Legacy Chibi models ignore them. Tests `tests/net/display.test.mjs`.

A side-scrolling 3D beat 'em up. Four Chibi 2.6 heroes — Vanguard, Duelist, Arcanist, Warden — fight down the
Wyrmroad, an old road that runs along the back of a sleeping stone wyrm, chasing the gang that stole Millbrook's
bell-stone. Act I: six chapters and three twists; then the hero's choices pick one of four roads through Acts II and III
(docs/STORY.md), each with its own chapters, bosses, cinematics and ending. Every chapter has its own weapons and armour, worn on the body.
Play alone (with an optional bot companion), with up to four people on one screen, or online. Independent project by
Radley Sustaire.

Read first: `docs/PLAN.md` (§0: every decision, the story, classes, gear), `docs/ARCH.md` (code map + contracts).

## How it plays
- **Four buttons** (round 3): **Light**, **Heavy**, **Spell / Action**, **Defend**. Keyboard and mouse (the default):
  WASD, left click, right click, E, Space (Left Shift is Defend too). Keys only (Settings → Controls): J K L Space.
  Two on one keyboard: F G R C and K L I Period. Controller: A Light, X Heavy, Y Spell (RB too), B Defend (LB, LT, RT
  too), Start the menu. Phone: the stick and a diamond of four big buttons under the street. The mouse pointer hides
  while you play with keys or a controller.
- **Move** along the street and up/down its depth (W = up the screen). You can turn round mid-combo. **Light** strings
  three hits; the last knocks the enemy back and staggers it. **Heavy** is slow and strong: it breaks a raised shield
  and knocks one enemy down; with a road weapon in hand it throws it.
- **Spell / Action**: picks up a road weapon at your feet (and, from the choices round, talks to and opens what is in
  reach); otherwise it casts your class's one spell — Ground Slam, Shadow Step, Fireball or Holy Light. The spell
  charges by itself and faster as your hits land; it grows at levels 4, 8, 13 and 17 (the level-up says how).
- **Defend** follows your off hand: a shield **blocks** (hold; block just as a hit lands to stagger the attacker);
  anything else **dodge-rolls** (tap; nothing can hit you for a moment). Roll just as a blow lands and your next Light
  is a **counter**; Light at the end of a roll is the roll attack. Upgrades by level: Vanguard Shoulder Roll, Brace,
  Landslide Roll; Duelist Riposte, Slipstream, Storm Riposte; Arcanist Rift Step (the roll becomes a blink), Rift
  Burst; Warden Shield Rush (Heavy while blocking), Shield Wall, Bell Rush. Levels go to 20.
- **Few knock-downs:** a blow floors one enemy at most, an enemy lies down only briefly and can't be floored again for
  a few seconds; the rest of a crowd is pushed back and staggered — no waiting for enemies to get up.
- **Co-op scales:** more players means more enemies at once, tougher foes and bosses. Health comes back between fights,
  not during them. Each hero has their own bag and gear, and heroes can trade items.
- **Stop and go:** the screen locks at each fight until every wave is beaten, then GO points on. Crates hold food,
  gold, gear or a weapon to pick up for a few swings (pitchfork, mossy log, anchor, candelabra, wyrm scale, chain).
- **Lives:** three per chapter. A downed hero is picked up by a partner standing beside them (no button); otherwise they lose a
  life and come straight back. Out of lives → retry from the last fight.
- **Enemies** each have one job: thugs brawl, knifers dart in, bruisers grab, wolves and hounds pounce, briar elementals
  float and shoot, Lantern guards hold a shield to the front (hit from behind or use Heavy), crossbows line up a shot,
  priests heal the others (hit them first), zealots charge and burst into fire when they fall, stoneskins shrug off
  light blows, wyrmlings spit fire. Only two enemies swing at one hero at a time; the rest circle. Every attack winds
  up visibly first; a roll through it or a shield beats it (a thrown hook too). Some get knocked back instead of down,
  some get up quickly; bosses can't be knocked down over and over. Acts II–III add hollowborn, root callers, drowned ringers, Silver knights and archers, bounty hunters, kiln
  monks, wingspawn, brood drakes, lantern elementals and Order wraiths, plus giant bosses at the back of the street.
- **Story:** cinematics stage the characters in the street. A short scene plays before every Act II/III boss. Two
  choices (end of Act I, end of Act II) pick the road; the map shows the roads you have walked and the endings found.

## High-detail models (2026-11-23)
Owner: "ask if you want high detail models or legacy … Generate new enemies and consider the old ones as legacy … when we
make those improvements they automatically go into Wyrmroad." The first start asks (`js/ui/models.js`, two picture cards
from `tools/model-cards.mjs`); Settings → Characters switches it live (`settings.models` = `'hd' | 'legacy'`).
- **Enemies and bosses** are fal.ai models (`avatar-3d/fal`, `js/fal.js` + `data/catalog.json`), **heroes** and look-built
  story people are Tabard characters (`avatar-3d/tabard`, `js/tabard.js`). Both are imported straight from avatar-3d,
  never copied: a model fixed or added there shows up in Wyrmroad as is.
- **One table:** `data/hd-models.json` — enemy/boss/speaker id → fal body (+ weapon, tint, glow), or `legacy`, or `tabard`
  (built from their own look). `body` may list several: the first in the fal catalog is drawn, so a planned model
  (bruiser, grell, vessa, thornling, stone golem…) replaces its stand-in the moment it is added to avatar-3d/fal.
  Bosses without a model of their own reuse their faction's, scaled by their height and tinted. Four-legged bodies
  (wolf, drake) move by `avatar-3d/fal/js/beast.js`. Heroes: each look part their gear dresses them in (`dressedLook`) names outfit paints
  (cloth / leather / mail / plate / sage — a new Tabard outfit of that paint is used with no change here), helms,
  shoulders, weapons (`fal:<id>` = any fal weapon) and shields; the form picks the male or female body. `clips` maps every
  Wyrmroad clip to the model clips; `strike` times a model's blow to the sim's wind-up.
- **Code:** `js/render/hd-map.js` (pure: who gets what), `js/render/hd.js` (builds bodies with the same shape as the
  legacy ones: drawn height = data height, facing, wind-up glow, hit flash, dead fade, outline; enemy body parts merged
  into one mesh shared by every enemy of that kind). `actors.js` asks for an HD body first and falls back to the legacy
  one for anything without a model, or when a model fails to load. Portraits and the bag's 3D hero use HD too.
- **Stays legacy, on purpose:** the giants at the back edge (Undermaw, its hand, Ossmara) and the two flame ghosts
  (Aldric Eternal, the Lantern Wraith); the hero creator (its face, hair and skin choices are Chibi features) and the
  item icons. (Since Tabard P1, 2026-12-03, the Duelist's second blade is drawn in HD as its own knife.)
- **Tests:** `tests/render/hd-models.test.mjs` (every id exists in the real catalogs, every gear look and every clip is
  covered, gear changes the body, no wisps), the walk picks High detail and walks every screen with it,
  `tests/render-shots.mjs --models hd`.

## Files
| Path | What |
|---|---|
| `js/sim/brawl.js` | the rules: state, step, the four buttons (combo, heavy, Spell / Action, block or dodge roll + counter), damage, knock-downs, the one spell, crates, pickups, lives/revive |
| `js/sim/spells.js` | one spell per class: which one, its numbers at a level (`spellRanks`), what grew |
| `js/sim/foes.js` | enemy brains (attack tokens, slots, ranged spacing, boss phases, summons) |
| `js/sim/stage.js` | stop-and-go sections, waves (scaled by player count), bosses, pre-boss hold, chapter won/lost |
| `js/sim/big.js` | giant bosses at the back edge (exposed weak points) and Ossmara's sky fire on the friendly roads |
| `js/sim/route.js` | the hero's road: Act I + the two choices → chapter list, progress, old-save migration |
| `js/sim/bots.js` | hero bots (solo companion, dropped online players, tests) |
| `js/sim/items.js` | THE stat function (`heroStats`), item numbers, loot rolls, the dressed Chibi look |
| `data/` | classes + spells + class moves, enemies + bosses, chapters (+ ground weapons, ally), story (scenes, lines, speakers, choice), `acts.json` + `story-acts.json` (Acts II/III, merged at load), items (generated), tuning |
| `tools/build-items.mjs` | the gear design tables → `data/items.json` |
| `tools/botrun.mjs`, `tools/stall.mjs`, `tools/kd.mjs` | bots play chapters (`node tools/botrun.mjs all 1 1 all` = every chapter by one bot of each class); find fights that never end; how long enemies spend unhittable and knock-downs a minute |
| `js/render/` | three.js drawing: `view.js` (createView, createPreview, renderPortrait, renderItemIcon), `actors.js`, `hd.js` + `hd-map.js` (high-detail models), `themes.js` (Act I streets) + `themes-acts.js` (18 Act II/III streets), `hands.js` (two-handed grips), `stage.js` (staged cinematics), `fx.js`, `props.js`, `kit.js` |
| `js/main.js`, `js/game.js`, `js/save.js`, `js/ui/`, `js/input/`, `js/audio.js` | screens (map with acts and roads: `js/ui/map.js`; pre-boss scenes: `js/ui/bossscene.js`), local session, saves + cloud conflict kit, HUD, touch/keys/pads/mouse (one table: `js/input/bindings.js`; pointer hiding: `js/input/cursor.js`), sound |
| `server/`, `js/net/`, `js/ui/online.js`, `ops/` | online rooms — see `docs/ONLINE.md` |

## Tests
- `node --test prototypes/wyrmroad/tests/sim/` (in `npm run test:unit`) — rule tests: every one of the 24 chapters
  finished by one bot and by four, every road's route and choices (`route.test.js`, `acts.test.mjs`), round 2 rules
  (`round2.test.mjs`: co-op scaling, Defend upgrades, knockdown kinds, the 1-HP bug), the knock-down budget and its rules
  (`knockdowns.test.mjs`), same seed = same chapter, W = up the screen, combos, lane-align, blocks/perfect blocks, shields,
  dodge rolls / counters / roll attacks, the one spell and its charge, Spell / Action, attack tokens, revives, tuning numbers are read, crates/pickups, gear rules
  (rarer = stronger, legendary > rare, stats add up once), every clip and story id exists.

- `node --test prototypes/wyrmroad/tests/net/` — online tests (rooms, snapshots, rejoin, drop-in, host tools, live server,
  the host's road, pre-boss scene hold + release over real sockets).
- `node --test prototypes/wyrmroad/tests/ui/` — save round-trip (old saves → Act I choice), conflict summary, loot to the
  right hero, sound map. Render: `tests/render/` (stage director, two-handed grips), `tests/render-geometry.mjs` (roofs
  sit on walls).
- `tests/ui/layout-browser.mjs` — map places line up with their buttons at 8 window sizes, no layout shift from boss bars.
- Browser: `tests/walk.mjs` (strict, 34 screens × desktop + phone; starts on the models choice and plays in High detail), `tests/controls-browser.mjs` (keys, touch, pads),
  `tests/net/online-browser.mjs` (desktop host + phone guest through the real play screen), `tests/render-shots.mjs`,
  `tests/ui/tour.mjs`, `tests/card-shot.mjs` (the games.radgh.com picture).

## History
- 2026-11-28 — owner report #122 (Saltmere Docks: "the dogs knocking me down", "can't beat the final boss"). Cause: two
  hounds took turns pouncing (knock-down, cd 2.6 s) and the 0.7 s get-up safety was shorter than their cycle, so a
  player could be floored 7 times in a row; Vessa's sword cut (every 1.2 s) did most of her damage. Fix: `downGuard`
  tuning (2 s after the get-up safety: knock-down blows only stagger a hero — `react` in `js/sim/brawl.js`); hound
  pounce cd 4 s, wind-up 0.65 s, dmg 1.2, kb 4; Vessa hp 720 → 600, cut cd 1.8 s / wind-up 0.5 s / dmg 1.1, rush cd
  5.5 s, volley 5 arrows dmg 1.1 delay 1.3 s, guards summon every 22 s. Sim (no-block bot, 16 seeds): hound packs
  longest knock-down chain 7 → 1, floor time 19% → 15%, damage 164 → 97; Vessa damage taken 302–534 → 219–385
  (Vanguard/Duelist/Warden). The Arcanist bot still loses to Vessa (2/16, was 0/16): it stands in her sword range.
- 2026-11-29 — Arcanist bot spacing (`rangedPlay` in `js/sim/bots.js`). The old bot shared the melee loop with a
  4.5 m "want" distance: it lined up in the lane, pressed the staff combo (two short swings that whiff, sliding it
  forward) and blocked now and then, so it stood inside Vessa's 1.9 m cut. Now it gets out when a blade is coming
  (a foe facing it mid-swing whose reach + lunge covers it) or someone is at arm's length — Rift Step away, or through
  them when the screen edge is behind, a lane step when the dash was just used, Frost Ring when crowded — steps out of
  a bolt's lane, keeps 4–8 m from the nearest foe and shoots with Heavy (9 m, piercing, breaks shields) and Fire Bolt.
  Sim, Saltmere alone, 16 seeds: whole chapter 0 → 16 wins (it used to die in the waves too); boss fight only 7 → 16,
  damage taken at the boss 423–670 → 17–192, Vessa's cut 386 → 33 a fight; about 29 Rift Steps a minute. Every
  chapter alone (4 seeds): 15 chapters with losses → all 24 won. Vanguard / Duelist / Warden untouched (16/16 Saltmere
  each, same as before). No class tuning changed. Test: `tests/sim/acts.test.mjs` (last test).
- 2026-11-23 — high-detail models: first-start choice + Settings switch, fal enemies and Tabard heroes through one
  table (`data/hd-models.json`), HD portraits and paper-doll; Lantern Wisp → Lantern Elemental, Briar Sprite → Briar Elemental.
- 2026-11-21 — round 2: Acts II and III (four roads, four endings, 18 new chapters and bosses, giant back-edge bosses,
  Ossmara as friend/foe), staged cinematics, class moves, Iron Gale, co-op scaling, mouse controls, two-handed grips,
  body forms, softer face outlines, fixed roofs/boats, and all 23 round-1 reports (helpers: sim, render, screens).
- 2026-11-20 — round 1 live: render, screens/HUD/saves and online built by three helpers; review fixes (phone camera,
  touch labels, creator close-up, skin colour reaching the body, item icons drawn from the 3D models, floating numbers
  stacking, online ready-up, phone touch stick on real Chrome).
- 2026-11-20 — round 1 started: plan, story, data, rules + bots + tests (lead); render, screens and online by three
  helpers in parallel.
