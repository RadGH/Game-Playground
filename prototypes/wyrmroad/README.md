# Wyrmroad

**Status:** 2026-12-17 Round 3, R7: **choices with a price, and two new Act I chapters** (owner: "Choices could effect outcome or grant benefits for trade off" · "Add more to the story utilizing our new biome assets and other kits"). Twelve choices (`data/choices.json`, `js/sim/choices.js`), each on a designed card (`js/ui/choice.js`) that shows what you gain in green and what it costs in red, in numbers: spare a beaten boss or take their gear (Grell, Maud, Vessa, Marrow, Orsolya, Sabel — a spare comes back as a stronger Grell, Maud's wolves, Marrow's dead beside you, fewer squads at Greyspire or the Siege, a blessing, and changed later lines), keep Millbrook's purse or give it back (the Peddler's prices follow), Maud's thorn-mark, the Blood Bell on the road into Act II, pay Hobb's toll or fight his crew, cut the High Pass caravan loose or take its strongbox, chase Grell from Rookhaven for his Lucky Hook (Millbrook Bars the Gate is then harder). Asked in closing scenes (each hero of the party in turn; online each device its own hero) or by spots in the street (a person or a shrine you use with Spell/Action; one that changes the chapter is the lead's / the host's). Boons live in heroStats; the map panel and the Bag list what is active. Act I is eight chapters: **Fenmere Crossing** (after Thornwood: a causeway over the fen, House Kit plank footbridges, Water Kit fen water, Biome Kit reeds, smugglers and the Model Library lizardfolk bog folk; boss Hobb the Ferryman) and **The High Pass** (after Greyspire: a snowy cart track, the Order's caravan, Tree Kit pines, Biome Kit snow and ice, hawks; boss Brother Halloran); levels 1–11, old saves keep their place. Save version 4, online protocol 6; House Kit bridges got a `road: false` knob. R6: **the streets on the kits**. All 24 streets are built from the playground's kits (`js/render/kitstreet.js`, per street `js/render/street-kits.js`): House Kit houses in each place's culture line the road (Millbrook's mill is the kit mill, its wheel in the river; lit windows at night), fences and lantern posts from the House Kit, Tree Kit trees at their real size (18–30 m, Thornwood's giants 34–48 m) in one wind, Biome Kit back-strip planting per place (meadow, elder grove, hills, ashlands, gloom hills, mushroom forest, bone fields, moor…) and a low verge in front, Biome Kit rocks and brambles, Water Kit river / harbour / lake / marsh, Fauna Kit birds and critters; the toon look is gone (D5: painted, normally lit, every code piece wears the Biome Kit's painted grain), painted sky cards, flickering flame cards. A portrait phone frames the street in the middle (R6.6). Enemies keep their painting under hit flash / burn / wind-up (R6.7, `js/render/glow.js`) and the Meshy troops hold painted Tabard / fal weapons (R6.8). Speed: fx glyphs + sparks in two draws, hidden pools and standing bodies skipped by the matrix pass, the static street frozen (R6.5 — the street costs about what the old one did with fewer draw calls; ⚠️ the live 16-foe fight on phone-sized Low with CPU ×4 is still 33 ms at the 90th percentile: characters and the sim, see the checklist). R5 (owner: "All the placeholder art should be improved and replaced with real assets if they are available … Consider all the new kits we've built"): **real art everywhere**. Every spell, shot and boss area is drawn by the **Spell Kit** (`js/render/spell-look.js`, looks in `data/spell-looks.json`): the hands light up in the element on the wind-up, the Fireball flies and explodes, Ground Slam cracks the road, a Meteor falls out of the sky onto its circle, Smite calls lightning, Sanctuary lays a holy rune for its whole life — each over the rule's true area, the ground lingering after; enemy bolts, arrows and fire are kit missiles riding the sim's own shots; boss areas burst up as roots, spikes and flames. **Painted pictures** (the Icon Kit's ability library through `iconkit/data/ability-maps/wyrmroad.json`) on the four buttons, the spell slot, every Defend skill and charm; every gear piece's picture baked ahead from its Tabard model (`tools/item-icons.mjs` → `img/items/`), so the Bag and the Peddler never show line glyphs (Icon Kit coverage: 225 things, 0 generic). **Bosses on real bodies:** Maud the marsh hag, Corwen a shrine cultist, Marrow a barrow ghoul, Orsolya and Sabel from their own looks on Tabard, Gloomwing and the Wingspawn the Fauna Kit's bat, the Bronze Warden / Lantern Golem / hounds / elementals recoloured instead of tinted. Squad fodder comes in **variants** (weapon + colour; Model Library troops). **Road props** from the kits: the Dungeon Kit's painted crate (its planks fly as the same wood), the loot sack, Biome Kit food (ham and apple rows added to the kit), and the six road weapons as Tabard props (five new: mossy log, boat anchor, candelabra, broken chain, wyrm scale — on the ground, in the hand and thrown); thrown knives are painted daggers. Hip foci, tomes and censers **hang and swing**. **Music** from Sound Lab (a quiet bed per screen, fight and boss music). Phone frame (live 16-foe fight, Low, CPU 4× slower): median 16.7 / 90th 33.4 ms, unchanged (mean 21.6 → 24 ms: the Spell Kit's two spell lights and effects). Before that R4 (owner: "Need more enemies, Dynasty Wars had fights with 12 enemies and they had specific attack patterns and behaviors … less of generic ai movement. More video game feeling, predictable"): fights are **squads** — about four fights and the boss a chapter, each fight two or three squads that march on from the edge in their shape (a wedge behind the officer, a shield line, a column of crossbows; the Crowd Kit's formations) — 8–12 enemies on screen alone, 12–16 in co-op (each extra hero brings one more squad). Enemies come in ranks: **fodder** (seven new ones, one per side — Rook Footpad, Lantern Acolyte, Hollow Shade, Silver Levy, Kiln Novice, Brood Whelp, Order Shade — one Light string or one Heavy fells them; five are the Model Library's Meshy troops, owner D3), **soldiers**, **elites** and named **officers** (hand-written per chapter, sergeants from the Name Forge; their own bar, a gold ring, the squad hits 15 % harder while they stand, and when one falls the squad breaks — fodder run off the screen). Every kind runs a **fixed pattern** (a thug: punch, punch, kick; a knifer: dart in, two stabs, hop back, wait; a crossbow: aim, shoot, reload; wolves circle then pounce); one enemy wind-up starts on a hero per **beat** (0.9 s), the rest hold their ring place round you (no strafing), ranged enemies fire together on the **volley** beat with their lanes lit on the ground; bosses run one loop per phase. Heroes made for crowds: Light catches the nearest two, Heavy reaches deeper, spells fit a ring. A **KO count** on each hero, banners for an officer coming and falling. Phone frame (Low, CPU 4× slower, 4 heroes + 16 foes): median 49.9 → 16.7 ms, 90th 50 → 16.7 (a hero's spec was worked out every frame; Tabard garments each had their own skeleton; idle foes animate every third frame). Online protocol 5. Before that R3 (owner: "Simplify the gear to just (complete set of) armor, weapon, off hand, equipment/trinket … each class gets one spell. Items could replace the spell or modify it"): four gear slots — **Armour** (one whole set, helm to boots: health, defence, the look), **Weapon** (Light + Heavy), **Off hand** (Defend: shields, bucklers, strapped arm-shields and ward foci block; second blades, bracers, hip foci and censers dodge — every class has both by tier 5), **Trinket** (the spell: 12 stat charms, 8 that replace the class spell with an old one, 6 that change any spell — Wide Bell, Quickwick, Cinder Bead, Frostbite Charm, Echo Stone, Mender's Ring); 196 pieces (was 286); the Bag redesigned (four big slots round the hero saying what each gives, filter chips, compare with what it changes on your buttons, the helmet / cape / face switches moved there); bosses drop their chapter's armour set; save version 3 folds old seven-slot heroes into four slots (same strength ± 5 %, old spell picks come back as charms), online protocol 4; Fireball charges in 6 s and enemies lie 0.55 s (the knock-down budget kept with the new gear); an Arcanist bot bug fixed (a held direction turned its shot round). Before that R2 (owner: "Let's get rid of old chibi system and optimize our use of tabard instead"; "Dragons would not go well"): every person is a Tabard character and every monster a fal body — the Legacy models, the first-start choice and Settings → Characters are gone; the hero's look is its Tabard preset (save version 2 converts old heroes, online protocol 3); the creator offers Tabard's own face, hair (all 35 styles) and banner options with the camera close on the face; Ossmara is a wingless stone serpent of rock, moss and roots that rises out of the ground (her fire comes up through cracks in the road), the Brood Mother is the Imp Queen with an ash-imp brood, no dragon bodies left; the Undermaw and its Hand on Tree Kit bark; the giant ghosts are see-through recoloured bodies with a green flame aura; belt lantern on the hero in story scenes; item icons and portraits from Tabard; on a phone the characters cost half the frame time (Low, 4 heroes + 16 foes + 12 story people: median 66.6 → 33.4 ms). Before that R1 (owner: "simplify controls to just four buttons … each class gets one spell … reduce the amount of knockdown"; plan `agent/wyrmroad-r3-checklist.md`): four buttons — Light, Heavy, Spell / Action, Defend (a shield blocks, everyone else dodge-rolls, a just-in-time roll readies a counter); jump, dash, grab / throw, Breaker, mana and the second spell are gone; one spell per class that charges and grows at levels 4 / 8 / 13 / 17 (Fire Bolt became the Fireball); far fewer knock-downs (bots, five chapters, every class: enemies unhittable 26–56 % of their life → at most 11.4 %, 4–31.5 → at most 7.2 knock-downs a minute, `tools/kd.mjs`); the phone's four-button diamond makes the band under the street shorter; online protocol 2. Before that 2026-12-06 (Tabard O16): the creator's Face tab takes up to three face marks (a row offers only marks that do not clash), face paint / tattoo designs + colour, lips, eye paint + colour and age (`js/ui/looks.js LOOK`, `render/hd-map.js faceLook` passes them, the online look cleaner keeps the marks list; test `tests/ui/preset-save.test.mjs`). Before that 2026-12-06 (Tabard O15): the creator lists Tabard's 14 beards (8 new, with volume in high detail) and a Hair tab "Hair extras" + colour (`js/ui/looks.js LOOK.hairExtra`, `render/hd-map.js faceLook` passes `hairExtra`). Before that 2026-12-03 night (Tabard P1): the Duelist holds its own off-hand knife in high detail (`hd-models.json heroes.offhand` -> Tabard `off:<id>`), high-detail heroes walk with Tabard's planted-feet walk at ground speed and jog at the usual 4.2 m/s walking pace (hd.js `gait`). Earlier: high-detail heroes move with Tabard's extra clips (2026-12-03, section below): moves by the weapon held, two blades for the Duelist, the new run, fall + get-up, story poses. Earlier: Arcanist bot keeps its distance (2026-11-29): kites at bolt range, Rift Steps out of a coming blade, shoots with Heavy + Fire Bolt — beats Captain Vessa 16/16 (was 0/16), every chapter solo. Fairer fights (2026-11-28, owner report #122): 2 s knock-down guard after getting up, Lantern Hounds pounce less, Captain Vessa (Saltmere Docks) softened. high-detail models (2026-11-23): a first-start choice between High detail (hand-painted fal.ai monsters + Tabard heroes wearing their gear) and Legacy (Chibi 2.6), switchable live in Settings; the wisps are elementals now. Round 2 (2026-11-21) — three acts: Act I's six chapters, then two choices split the road four ways (24 chapters, 12 per play-through, four endings), staged cinematics, 286 gear pieces, levels to 20, local co-op 1–4 and online rooms. Owner played round 1 (23 reports, all fixed this round).
**Play:** LAN stable http://192.168.1.34:8400/prototypes/wyrmroad/ (https for controllers: https://192.168.1.34:8442/prototypes/wyrmroad/) · dev 8401 · public https://games.radgh.com/wyrmroad/ · online rooms: LAN dev `tools/game-servers.sh start wyrmroad-dev` (8641 / wss 8643; stable 8640 / 8642), live wss://games.radgh.com/ws/wyrmroad
**Next:** Round 3 R8 — one more chapter on each Act II road (Glowroot Hollow with its glowcap choice, Gallows Moor) and the side paths (`agent/wyrmroad-r3-checklist.md`); then R6b, R9, R10; the phone frame (characters: fewer bones re-sent, cheaper far bodies) before R10; House Kit pieces still code-built in the streets (lighthouse, ship hull, stilt houses, tents, trebuchets) and the wyrm's plates as a painted Blender piece; owner looks at the streets on a phone. Read in-game reports first.
**Parked:** a cart-ride bonus stage, New Game+, more heroes (genre sheet "grow it" list — docs/PLAN.md Rounds).

## UI Kit (K3, 2026-12-04)

Sheets, controller menus, the touch stick and buttons, Report a bug sending and the key / button names run on the playground's shared UI Kit (`uikit/`, README there): `js/ui/kit.js` openSheet = kit windows with the `.wr-sheet` classes, `js/ui/padnav.js` = the kit's navigator + Wyrmroad's back and layers, `js/ui/report.js` = the kit's reporter (same form), `js/input/touch.js` = kit stick + buttons + iPhone reset, `js/input/bindings.js` keeps its schemes and takes the kit's names. New with it: a sheet that fills the phone goes full screen (`.wr-sheet-full`), the tap that opens a sheet never closes it, and the Controls sheet reads "Right Shift" / "D-pad up" instead of "Shift" / "Button 12". The kit's unit test checks Wyrmroad's keyboard layouts have one owner per key, also with two players on one keyboard.

## High-detail moves (2026-12-03, Tabard's extra clips)

Tabard bodies (high detail) get Tabard's extra clips (`avatar-3d/tabard/js/anims-extra.js`) in `js/render/hd.js`. `js/render/hd-clips.js` turns each Wyrmroad move name into a clip that fits what is held: the Vanguard's great sword (hd-models.json `heroes.held` now lists the weapons-round two-handers, daggers, spears and staffs first) swings two-handed (twohand, smash2h, overhead2h, sweep, slam, whirl), the Duelist's two blades (its own off-hand knife since Tabard P1: `heroes.offhand` -> `off:<id>`; `heroes.offhandBlades` mirrors the main one only when none is found) dualStabR / dualStabL / dualFlurry, the Arcanist's staff staffSwing / thrust2h / castStaff, the Warden's mace chop / smash / hack / uppercut and the shield bash and block; any other move whose name Tabard has (overhead, kick, throw, cheer, kneel, pray, point …) plays that clip — story people included. A one-shot's blow meets the sim's wind-up from Tabard's measured strokes (`data/anims/strokes.json` `contact`). The dash runs the new run at the hero's speed (planned speed scaled), hits take turns between two staggers, a knock-down plays `fall` and the get-up `standUp` (through the get-up grace). Heroes' capes use Tabard's fine cloth grid. Only the clip data for the kinds held is fetched; no new network traffic (everything follows the sim's existing move events). Tests: `tests/render/hd-clips.test.mjs` (every class move on its weapon), browser `tests/ui/hero-anims.mjs` (four classes on desktop, the Duelist on a phone: walk, dash, three attacks, a heavy; 0 errors; `tests/shots/hero-anims/`).

## Saved look (Tabard preset; R2 2026-12-16: the only look)

A hero's look IS its Tabard appearance preset (`hero.preset`: body, skin, face, hair, hair extra, banner, display toggles; `avatar-3d/tabard/js/preset.js`), kept in the save and the account copy. The creator edits it directly; **My saved look** loads the traveller the Tabard dressing room or Oathwild left (localStorage `tabard.look`) over the class's clothes, and a new hero hands its looks back. **Save version 2** (`js/save.js`; R3's gear step is version 3, chained after it): a version-1 hero's old Chibi-shaped `look` is turned into its preset once (`tabard-look.js presetFromLook`: face, hair, skin — also the pre-2026-11-20 `skin.color` —, body form, banner, display toggles) and dropped; a preset it already had wins. **Online (protocol 3):** the hero brings its preset; the server cleans it with Tabard's own `normalizePreset` (`net/protocol.js cleanPreset`: no slots — a hero is drawn wearing the gear the server checked —, at most 4,000 characters) and every snapshot carries it when it changes. Tests `tests/ui/preset-save.test.mjs`.

**Helmet / cape / face cover (Tabard F12, 2026-12-03; R3: in each hero's Bag)**: the Bag has *Show: Helmet / Cape / Face open* under the hero (Settings points there), kept in the preset (`tabard-look.js setDisplay`); the body spec draws them (a different key: the body rebuilds or comes from the pool). Mid-chapter this device's heroes change at once; online the message `display` sets the hero's preset on the server and every snapshot carries it. Tests `tests/net/display.test.mjs`.

A side-scrolling 3D beat 'em up. Four Tabard heroes — Vanguard, Duelist, Arcanist, Warden — fight down the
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
- **Spell / Action**: picks up a road weapon at your feet, talks to the person or uses the thing at a gold marker
  (a choice with a price: the button says "Talk"); otherwise it casts your class's one spell — Ground Slam, Shadow Step, Fireball or Holy Light. The spell
  charges by itself and faster as your hits land; it grows at levels 4, 8, 13 and 17 (the level-up says how).
- **Defend** follows your off hand: a shield **blocks** (hold; block just as a hit lands to stagger the attacker);
  anything else **dodge-rolls** (tap; nothing can hit you for a moment). Roll just as a blow lands and your next Light
  is a **counter**; Light at the end of a roll is the roll attack. Upgrades by level: Vanguard Shoulder Roll, Brace,
  Landslide Roll; Duelist Riposte, Slipstream, Storm Riposte; Arcanist Rift Step (the roll becomes a blink), Rift
  Burst; Warden Shield Rush (Heavy while blocking), Shield Wall, Bell Rush. Levels go to 20.
- **Few knock-downs:** a blow floors one enemy at most, an enemy lies down only briefly and can't be floored again for
  a few seconds; the rest of a crowd is pushed back and staggered — no waiting for enemies to get up.
- **Co-op scales:** each extra player brings one more squad to every fight (12–16 enemies at once), and tougher foes and bosses. Health comes back between fights,
  not during them. Each hero has their own bag and gear, and heroes can trade items.
- **Stop and go:** the screen locks at each fight until every squad is beaten, then GO points on. Crates hold food,
  gold, gear or a weapon to pick up for a few swings (pitchfork, mossy log, anchor, candelabra, wyrm scale, chain).
- **Lives:** three per chapter. A downed hero is picked up by a partner standing beside them (no button); otherwise they lose a
  life and come straight back. Out of lives → retry from the last fight.
- **Squads (R4):** a fight is two or three squads of 5–9 that march on from the screen edge in their shape (a wedge
  behind the officer, a shield line, a column of crossbows) and break into the fight when they reach you or are hit —
  8–12 enemies on screen alone. **Ranks:** fodder (one Light string or one Heavy fells them), soldiers, elites and
  **officers** — named, tougher, with their own bar and a gold ring; the squad hits 15 % harder while he stands, and when
  he falls the squad breaks: its fodder run. Your **KO count** runs on your panel.
- **Enemies** each run a **fixed pattern** you can learn: a thug punches twice then kicks; a knifer darts in, stabs
  twice, hops back and waits; a Lantern guard edges in behind its shield, thrusts, holds; a crossbow aims (its lane
  glows), shoots, reloads; wolves and hounds circle, crouch, pounce; priests mend the most hurt, else throw a flare;
  zealots walk in and charge down a line; bruisers swing twice then grab; stoneskins pound twice then quake. One
  enemy wind-up starts on you per **beat** (0.9 s); the rest hold their place in a ring round you; archers and casters
  fire together on the **volley** beat. Bosses run one loop per phase. Every attack winds
  up visibly first; a roll through it or a shield beats it (a thrown hook too). Some get knocked back instead of down,
  some get up quickly; bosses can't be knocked down over and over. Acts II–III add hollowborn, root callers, drowned ringers, Silver knights and archers, bounty hunters, kiln
  monks, wingspawn, brood drakes, lantern elementals and Order wraiths, plus giant bosses at the back of the street.
- **Story:** cinematics stage the characters in the street. A short scene plays before every Act II/III boss. Two
  choices (end of Act I, end of Act II) pick the road; the map shows the roads you have walked and the endings found.

## Characters: Tabard, fal and the kits (R2, 2026-12-16)
Owner: "Let's get rid of old chibi system and optimize our use of tabard instead" (and on the dragons: "Dragons would not
go well" → Ossmara is a stone serpent, the Brood Mother an Imp Queen). Since R2 there is ONE set of models — no first-start
choice, no Settings → Characters, no Chibi 2.6 anywhere (old saves are converted, see Saved look).
- **Heroes and story people** are Tabard characters (`avatar-3d/tabard`, `js/tabard.js`): a hero is its saved preset (body,
  skin, face, hair, banner, display toggles) wearing its gear (`js/render/hd-map.js heroTabard`: each item's `look` part →
  Tabard items through `data/hd-models.json heroes`; the outfit paints, helms, shoulders, weapons (`fal:<id>` = any fal
  weapon) and shields). Story people with a look are drawn from it (`speakers`, `tabard: true`).
- **Enemies and bosses** are fal.ai bodies (`avatar-3d/fal`), imported straight from avatar-3d, never copied: a model fixed
  or added there shows up as is. `body` may list several (the first in the catalog is drawn). Bosses without a body of
  their own reuse their faction's, scaled by their height and tinted or **recoloured** (`recolour` = a
  `model-library/js/recolour.js` hue shift that keeps the painting: the Imp Queen, the stoneling, the ash imps, the boar,
  Gloomwing, the two giant ghosts). Four-legged bodies (wolf, boar) move by `avatar-3d/fal/js/beast.js`. **No body reads
  as a dragon** (owner D4): the fal drake is not used (the hd-models test fails if it comes back).
- **The giants** (`js/render/giants.js`, `giant:` in hd-models.json) are built from the kits, no paid models, no fal
  scenery: **Ossmara**, a wingless stone serpent that is the land itself — humps of Biome Kit mossy and split boulders
  along a swaying spine that dips under the ground, a ridge of rock shards, a head of split stone with a slab jaw, shard
  teeth and horns, roots hanging from her jaw (Tree Kit bark) and eyes in her mood's colour (wrath orange, mad green,
  ally gold); **the Undermaw** (nine Tree Kit bark roots arching out of the pit with Biome Kit shard teeth, moss-grown
  boulders round the lip, the eye and the heart that come down to be hit) and **its Hand** (a forearm and five knuckled
  fingers of bark, moss-grown stones grown into it, glowing fingertips). **Aldric Eternal / the Lantern Wraith** are fal
  bodies recoloured green, drawn see-through with a green flame aura (`aura`, `ghost`). Review page:
  `tests/render/giants.html?g=serpent|undermaw|roothand&mood=…&anim=…&view=…`, pictures `node tests/giants-shots.mjs`.
- **Her fire** (`sky` on the friendly roads, `js/render/fx-acts.js`): the road cracks open along one lane (a dark split
  that glows hotter as the warning runs out, stones thrown up) and fire bursts up through it while her stone back surges
  through the ground behind the street. Same numbers and timing as the old fly-over.
- **Code:** `js/render/hd-map.js` (pure: who gets what), `js/render/hd.js` (builds every body with one shape: drawn
  height = data height, facing, wind-up glow, hit flash, dead fade, outline; fal body parts merged into one mesh shared
  by every enemy of that kind), `js/render/giants.js`. A brief capsule stands in only while the first body builds.
- **Tabard used well (R2.7, measured with `tools/tabard-cost.mjs`):** bodies are built behind the chapter's loading cover
  with a frame between each Tabard body's heavy steps (Tabard `pace`); one body per foe kind and each hero waits in the
  pool; bones are sent to the GPU only on frames the body moved (with the crowd throttle half the idle foes move every
  other frame); hair and capes swing only for the heroes (everyone else is ~15 m from the camera: calm); on Low, story
  people and Tabard foes use Tabard's two-mesh far model past 13 m (close story shots stay full); repeated story outfits
  share one body texture and one face texture (Tabard `TEXTURE_SHARING`). Phone-sized page, Low, CPU 4× slower, 4 heroes
  + 16 fal foes + a story crowd of 12: frame median 66.6 → 33.4 ms, 90th percentile 66.7 → 50 ms, draw calls 265 → 137.
- **Item icons and portraits** come from Tabard / fal (`js/render/item-icons.js`: the Icon Kit's painted Tabard picture
  when it has one, else the Tabard prop itself or a plain Tabard body wearing the piece; `view.js renderPortrait` takes
  `{ hero: { cls, gear, preset } }` or `{ who: speaker / foe / boss id }`).
- **Tests:** `tests/render/hd-models.test.mjs` (every id exists in the real catalogs, every enemy / boss / speaker has a
  Tabard, fal or giant body, no dragon, every gear look and clip covered, the creator lists Tabard's own options),
  `tests/ui/preset-save.test.mjs` (save v1 → v2), `tests/net/display.test.mjs`.

## Files
| Path | What |
|---|---|
| `js/sim/brawl.js` | the rules: state, step, the four buttons (combo, heavy, Spell / Action, block or dodge roll + counter), damage, knock-downs, the one spell, crates, pickups, lives/revive |
| `js/sim/spells.js` | one spell per class: which one, its numbers at a level (`spellRanks`), what grew |
| `js/sim/foes.js` | enemy brains (R4): each kind's pattern loop, the hero's turn + the beat, the ring, volleys, boss loops per phase, the story ally |
| `js/sim/squads.js` | squads (R4): officers, formations marching in (Crowd Kit `createFormation`), the squad bonus + break, fleeing fodder, co-op's extra squads, no two bodies in one spot (Crowd Kit `steerMoves`) |
| `js/sim/stage.js` | stop-and-go sections, squads in turn (8–12 at once alone, 12–16 in co-op), bosses, pre-boss hold, chapter won/lost |
| `js/sim/big.js` | giant bosses at the back edge (exposed weak points) and Ossmara's sky fire on the friendly roads |
| `js/sim/route.js` | the hero's road: Act I + the two choices → chapter list, progress, old-save migration |
| `js/sim/bots.js` | hero bots (solo companion, dropped online players, tests) |
| `js/sim/items.js` | THE stat function (`heroStats`), item numbers, loot rolls (what gear shows on the body: `js/render/hd-map.js wornOf`) |
| `data/` | classes + spells + class moves, enemies + bosses, chapters (+ ground weapons, ally), story (scenes, lines, speakers, choice), `acts.json` + `story-acts.json` (Acts II/III, merged at load), items (generated), tuning |
| `tools/build-items.mjs` | the gear design tables → `data/items.json` |
| `tools/botrun.mjs`, `tools/stall.mjs`, `tools/kd.mjs`, `tools/fights.mjs`, `tools/spellsim.mjs` | bots play chapters (`node tools/botrun.mjs all 1 1 all` = every chapter by one bot of each class); find fights that never end; how long enemies spend unhittable and knock-downs a minute; a chapter's fight shape (most on screen, the beat, volleys, closest bodies, officers); each spell charm in play |
| `js/render/` | three.js drawing: `view.js` (createView, createPreview, renderPortrait, renderItemIcon), `actors.js`, `hd.js` + `hd-map.js` (Tabard / fal bodies: who gets what), `giants.js` (Ossmara, the Undermaw and its Hand from the kits), `item-icons.js` (icons from Tabard), `tabard-look.js` (old looks → presets), `themes.js` (Act I streets) + `themes-acts.js` (18 Act II/III streets), `stage.js` (staged cinematics), `fx.js`, `props.js`, `kit.js` |
| `js/main.js`, `js/game.js`, `js/save.js`, `js/ui/`, `js/input/`, `js/audio.js` | screens (map with acts and roads: `js/ui/map.js`; pre-boss scenes: `js/ui/bossscene.js`), local session, saves + cloud conflict kit, HUD, touch/keys/pads/mouse (one table: `js/input/bindings.js`; pointer hiding: `js/input/cursor.js`), sound |
| `server/`, `js/net/`, `js/ui/online.js`, `ops/` | online rooms — see `docs/ONLINE.md` |

## Tests
- `node --test prototypes/wyrmroad/tests/sim/` (in `npm run test:unit`) — rule tests: every one of the 26 chapters
  finished by one bot and by four, every road's route and choices (`route.test.js`, `acts.test.mjs`), round 2 rules
  (`round2.test.mjs`: co-op scaling, Defend upgrades, knockdown kinds, the 1-HP bug), the knock-down budget and its rules
  (`knockdowns.test.mjs`), same seed = same chapter, W = up the screen, combos, lane-align, blocks/perfect blocks, shields,
  dodge rolls / counters / roll attacks, the one spell and its charge, Spell / Action, revives, tuning numbers are read, crates/pickups, gear rules
  (rarer = stronger, legendary > rare, stats add up once), every clip and story id exists. Squads (`squads.test.mjs`, R4):
  ranks + patterns, fodder falls to one string or one Heavy, each kind's moves in its pattern's order, one wind-up per
  hero per beat and the ring holding still, volleys together, nobody stands in anybody, a squad marching in its shape and
  breaking when its officer falls, same seed = same fight, co-op squads, per-class chapters in 2–6 minutes with 8–12 at once. Choices with a price (`choices.test.mjs`, R7): the table is whole and asked where it says, gains and costs applied
  once, boons only in their act, the world's choices reshaping their chapters, helpers, spots holding the fight (the toll,
  the crew, the chase, the Blood Bell per hero), old saves keeping their place, bots winning both new chapters.

- `node --test prototypes/wyrmroad/tests/net/` — online tests (rooms, snapshots, rejoin, drop-in, host tools, live server,
  the host's road, pre-boss scene hold + release over real sockets).
- `node --test prototypes/wyrmroad/tests/ui/` — save round-trip (old saves → Act I choice), conflict summary, loot to the
  right hero, sound map. Render: `tests/render/` (stage director, models table, Tabard clips; `giants.html` review page), `tests/render-geometry.mjs` (roofs
  sit on walls).
- `tests/ui/layout-browser.mjs` — map places line up with their buttons at 8 window sizes, no layout shift from boss bars.
- Browser: `tests/walk.mjs` (strict, every screen × desktop + phone; opens on the title — no models choice since R2), `tests/controls-browser.mjs` (keys, touch, pads),
  `tests/net/online-browser.mjs` (desktop host + phone guest through the real play screen), `tests/render-shots.mjs` (`--part chapters|acts|story|story-acts|creator|stress --out <dir>`), `tests/giants-shots.mjs`, `tests/squad-shots.mjs` (R4: a squad marching in, the officer banner + bar, a 12-foe fight, the KO count, a volley, co-op 16), `tools/tabard-cost.mjs` (what a fight costs on a phone-sized page: `--kinds` a squad's mix, `--live`),
  `tests/ui/tour.mjs`, `tests/card-shot.mjs` (the games.radgh.com picture).

## History
- 2026-12-16 — Round 3 R4 (owner: "Need more enemies, Dynasty Wars had fights with 12 enemies … specific attack patterns and behaviors … predictable"): squads with named officers marching in in formation (Crowd Kit), seven fodder kinds (five on Model Library troops), fixed pattern loops for every kind and one per boss phase, the beat, the ring, volleys with lit lanes, the squad bonus and break, KO count, officer bars and banners, crowd-sized Light / Heavy / spells, co-op adds squads, protocol 5; phone frame with 16 foes 49.9 → 16.7 ms. Numbers and checks: `agent/wyrmroad-r3-checklist.md` "R4 results".
- 2026-12-16 — Round 3 R2 (owner: "get rid of old chibi system and optimize our use of tabard"; "Dragons would not go well" → a stone serpent and an Imp Queen): Tabard and fal only, the preset as the look (save v2, protocol 3), the creator on Tabard's options, the kit-built giants, fire through the road, the story lines for a serpent in the earth, item icons and portraits from Tabard, the characters' phone cost halved. Numbers and checks: `agent/wyrmroad-r3-checklist.md` "R2 results".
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
