# Oathwild

**Status:** 2026-12-10 evening **reports #294-#301** (section "Reports 2026-12-10 evening"): the Grand Arena stands in Larkford (Court Street off the Ford Road, the Arena Court with the Arena Master, the Bracket Board and its traders; no separate arena map; old arena worlds and heroes saved there come back in the court), class trainers gone and themed vendors instead (mage's shop, leatherworker, bowyer, charm-seller, blacksmith; Thornwatch armourer / leatherworker / spellwright), natural NPC hair (grey only for the Elder), the hero no longer twitches while walking after a place change, arena waves warmed before they come out (in-match shader builds 9 → 0), tent / pack and eight more props no longer flicker. Before that 2026-12-10 **a friend's own hero model + reports #290-#293** (section "A friend's hero, lag on High, no roll on a horse"): heroes named Stubbar / ScottishStump are drawn with ScottishStump's hand-made model (looks only, held items in his fist, every move and riding); no roll on horseback; a graphics change builds its shaders behind a notice, the shared warm-up now builds the shadow, after-effects and hidden spell-piece programs the frame really uses (switch to High: worst frame 4.8-5.3 s → 0.55 s in most runs, the crowd on High 300-780 → 150 ms, Cleave's first cast 4 programs → 0). Before that 2026-12-10 O21 **the clothier** (section "The clothier"): the Weaver in Larkford sells Tabard's civilian clothes in five qualities (Plain → Splendid), tried on on a 3D stage before buying, worn as town clothes (looks only); the wardrobe lists bought ones. Before that 2026-12-06 P3b **lighter town on Medium** (section "Lighter town on Medium"): the sun's shadows redrawn every second frame on Medium, only the nearest few people in full detail, far people not drawn behind the camera — Medium Larkford 5.65 → 4.5 ms (every run ≤ 5.5), Vale 5.1 → 4.2 on the GPU timer; far-away capes and long hair now sway as people walk and run (Tabard). Before that P3 **lighter forests** (section "Lighter forests"): trees out of sight are not drawn, far trees are the lighter tree, small far bushes drop out, only casters whose shadow can be seen cast, 1 km tree blocks — Medium Larkford 7.4 → ~5.8 ms, Vale 6.1 → 4.9, High −13-25 %, Low / phone −12-25 % on the GPU timer. Before that 2026-12-06 O16 **face variety** (section "Face variety"): up to three face marks, eight face paint / tattoo designs, lip colour, eye paint and age (grey at the temples) in the creator and Change your look, kept by the world server; far heroes' long hair and beards calm down and hold still past 12 m (lighter towns). O15 **beards and hair extras** (section "Beards and hair extras"): Tabard beards with volume (14, 8 new; long / forked / braided swing), hair extras (ribbon, beads, flower, headband, braid rings, 8 colours) in the creator and the wardrobe, synced to everyone. Before that 2026-12-06 O14 **town clothes** (section "Town clothes"): Larkford's named people dress by their job (the Watch and fighters keep armour); a hero can wear any of 37 town / trade outfits over their armour (wardrobe tab Town clothes + a Settings switch, seen by everyone). Before that 2026-12-05 night P2 **far-away people** (section "Far-away people"): townsfolk past 25 / 30 / 35 m (Low / Medium / High) are one mesh each with a quick fade — Medium Larkford 8.7 → 7.7 ms on the GPU timer; hair now hangs from under hats. Also 2026-12-05 evening: reports #270 (two blades take turns at a sensible pace) and #271 (Fan of Knives throws real knives) — section "Reports 2026-12-05 evening". Earlier 2026-12-05 P1 **runs cooler** (section "Runs cooler"): frame-rate limit (60 default) + Render scale in Settings → Graphics, a measured starting tier that starts low and steps down / up by itself, one skeleton per body, High's contact shade without a second scene pass — High −45-65 %, dungeons −40-50 % on every tier. Also 2026-12-05 reports #263-#269 (section "Reports 2026-12-05"): real in-game region pictures, chapter cards wait for dialogs, a level-up arrow instead of chat spam, no stray fences, Diablo-style early quest progress, the creator keeps its view + Pause, the icon frame is back. Before that, 2026-12-04 (K5, Schedule Kit): **villagers live whole days** — out of their own door in the morning, errands, the market on market days, chats on the square, the inn, the chapel on Sundays, home by evening; rain sends them in; they step round you and each other (`js/world/townsfolk.js`, row in the files table; `schedulekit/README.md`). Also 2026-12-04 (K6, Sound Lab music): **music** that follows the screens, the place, fights and bosses, with stingers and a Music on/off + volume in Settings → Sound — section "Music". Also 2026-12-04 (K10, Spell Lab): every spell plays its **own sounds** (wind-up, cast, travel, impact, linger — Sound Lab ids from the Spell Kit's Oathwild catalogue), 13 storm-like spells rain from the kit's sky looks and Static Field stands as a totem; the spell visuals now live in the Spell Kit (this game keeps its mapping) — section "Spell sounds and the kit's looks". Also 2026-12-04 (feedback fixes, section "Feedback fixes 2026-12-04"): shaders built behind the loading screen (no more multi-second freezes arena → town / in town), townsfolk built in slices, shop sorting + sell by rarity, emptied chests hidden, fields off the roads, solid fences and lamps, Fauna Kit birds, quest moves (#239 #243-#256 #262). Also 2026-12-04 (sky storms): **Blizzard** rains from a swirling storm cloud and the Warlock's new level-7 spell **Meteor Storm** drops 14 server-placed stones out of a burning sky rift, each marked first (section below); reports #238 (off-hand wand shoots), #242 (Lightning Strike instant), #257 (Fireball reach follows the camera pitch), #241 (training talents you already have stay shut), #240 (no enhanced armour on jewellery). Before that, 2026-12-04 (Tabard P2): **the wardrobe** — existing heroes change their looks (build, skin, face, hair, banner, show helmet / cape / face cover) from ☰ Menu → Change your look or the Innkeeper's mirror; the 20 armour-set pieces have their own icons drawn from the Tabard models; brimmed hats tuck the hair instead of hiding it. Before that, 2026-12-03 night (Tabard P1): a one-handed weapon in the off hand shows as that weapon in the left hand (`gear.js` OFF_WEAPON -> Tabard `off:<id>`; two blades of sword / axe / mace use the dual chain), heroes walk with Tabard's new planted-feet walk at ground speed and jog above ~2.5 m/s (`hero-anims.js` walkRate / gaitFor), emotes show faces (smile, laugh, eyes closed). Earlier 2026-12-03 hero moves (Tabard animation round + cape cloth): attacks by weapon kind, the new run, riding clips, a fallen hero gets back up, Emotes (G / menu) — section below. Earlier: 2026-12-01 reports round #187-236 (`docs/BRAINSTORM-2026-12-01-reports.md`): abilities hit harder than swings + weapon damage up (Fireball x2), ability press held 0.4 s, 75% cast forgiveness, hits land on swing contact, elemental weak/resist per monster type (holy +50% vs undead, `js/rules/elements.js`), ghost-weapon spell looks, sheathe stance (Z), untrained gear unequipped, rejoin drift fixed; ! ? as world objects + crimson main-story seal, area-edge story NPCs and next-step text, armour-type gear quests to Act 3 + two weapon quests, fixed action bar, Developer mode (Tune camera), fewer sell asks, world map zoom, arena out of the mist; combat shader-compile stalls fixed, Fauna Kit animals, lamps light the ground in dark weather (no day/night clock yet), leaf litter on the ground, signpost/woodpile/cherry/atlas-cache fixes. 2026-11-30 towns on the House Kit's planner ("Towns on the House Kit's planner" below): front yards with gates and paths, back yards, cart-wide alleys, Larkford's market square and market street, Thornwatch walled in stone. 2026-11-29 classes round (D8, "Classes: ranked passives and synergies" below): weapon and armour trainings are free and unlock at their level, passives are ranked (1-5, a point a rank, one more rank each class level) with two new ones per class at level 1, every spell that hits or heals has 1-2 synergies (+6% a point in its passive, +8% a point in a sibling spell) shown on its card, every hero saved before gets their class points back once with a message on Classes / Talents; attack speed fixed (it slowed swings). 2026-11-29 casting round (D3/D4, "Casting" below): spells take 0.4-2 s to cast with a cast bar over the action bar and hit harder for it, Chain Lightning / Drain Life / Blizzard / Heal are channelled, moving or rolling stops a cast and blows push it back 0.2 s, Walking Cast passives (50/70/90%) and the "of the Wanderer" affix let casters walk while casting. 2026-11-29 enemies round (D9, "Enemies and penalties" below): three rolls then winded, no health back in a fight, a Healing Draught with sips and a cooldown (Q / the flask), elites with 1-3 affixes in their name, interruptible casters, shield bearers that block from the front, archers that keep their distance — one lesson per region. 2026-11-29 combat round (D1/D2/D5, "Kiting and marks" below): attacks and ability starts slow you for half a second, backing up is slower, swings land only in front, monsters lunge on their blow; only strong blows show a mark — per-monster specials in five shapes (cone, charge line, circle on you, ring safe inside, ticking pools) that fill from the inside out and land the moment they fill; arena brackets open in order. 2026-11-29 loot round (D6/D7, "Loot" below): weapons roll % and flat damage and on-hit affixes, weapon kinds have their own traits, 18 uniques + 3 sets with powers drop from elites/bosses, every printed affix works, the compare leads with damage per second. 2026-11-29: towns rebuilt from the House Kit — every town building (Larkford's inn, smithy, stable, tower, Elder's house + a new chapel and water mill; Thornwatch, Ashfield, the lone huts) is a kit building with honest colliders, a kit culture per town, a third of houses one storey, farms with gates, tracks and hay stores (reports #179 #182 #183; "Towns" below). 2026-11-28: the arena round (owner): whole waves out of every gate at once, about twice the monsters (each weaker), 5 s breathers that wash off harm and ready every ability, matches of 2-3 min; four gates (no gate markers); no reward chests — win, then hand in at the Arena Master (? over his head, a row in the quest list) in a shop-style reward window (icons → card → Take / Take all); new grounded arena sounds + crowd bed (the old fanfare banned everywhere, report #171); E = Take all in loot windows (#170); the chests' stray contact shadows gone. 2026-11-27 evening: owner reports #146-169 + 4 lag reports all done (`docs/BRAINSTORM-2026-11-27-reports.md`): the face-painting freeze behind the lag (Tabard face.js), arena loot only in the end chest + 10 s breather, death falls + loot sacks, monsters hold their weapons, charge/teleport/aim-cancel, druid shape abilities, Firefox black-screen fix, levelling (no forced attribute pick, ☰ count bubble, respec fix, future abilities), House Kit faces never share a plane. Earlier that day: the regions round (Brightwater Vale 1-5, Ashfield 3-8, the Catacombs 6-8), gear upgrades like D2, reports #139-145.
**Play:** https://games.radgh.com/oathwild/ · LAN dev http://192.168.1.34:8401/prototypes/oathwild/ (start the world server first: `tools/game-servers.sh start oathwild-dev`; https for controllers: https://192.168.1.34:8441/prototypes/oathwild/). Stable 8400/8442 pairs with the `oathwild` unit (8660/8662) after publish-stable.
**Next:** the owner plays Ashfield and the Catacombs (feel of travel, the fog, the open graves, the big halls, the indoor camera); the next regions from the plan (`docs/BRAINSTORM-2026-11-27-regions.md` §5: Saltmere Fen 6-9, Greystone Quarry 7-10, Goblin Warrens 5-8, Lantern Abbey 9-12, Bandit Hills 4-7, Dragonback Cliffs 11-14 — the last two need the level cap raised past 10); the unused Model Library models (goblin warrior / shaman / shieldbearer, bandit archer, lizardfolk) wait for the Goblin Warrens, Bandit Hills and Saltmere Fen; camera tuning, the parked swing trails, real-phone frame rate.
**Parked:** Smithing / Alchemy benches and the Tinker class (later round); Chronomancer, Oracle, Dragon Knight, Starcaller; charm/turn spells; Farhold's resource / afterimage / "consumes" spell rules; playing offline without the world server; chat box (the server relays chat, no UI yet); **placeholder art to replace later: `docs/PLACEHOLDERS.md`** (props, 8 monsters, horse, items — about $23 of models when there is budget).

## Reports 2026-12-10 evening (#294-#301)

**#296 the arena in Larkford** (owner: "The arena itself should be moved to the initial town, instead of being its own separate map you have to travel to … Move the arena to the main map, as well as the board and arena master and vendors").
- **Where:** the map place `larkford_arena` (data/map.json, [-272, 160], south of Larkford between the Ford Road and the shrine trail) carries the arena's own layout numbers (`arena`: a 24 m sand floor, podium wall, seven tiers of stands, the 38 m outer wall, the Heroes' Gate north toward town, West / East / Champions' Gates). `js/world/arena-gate.js` builds it with the old arena map's own layout code (`js/world/arena-place.js arenaLayout`) into the Vale: `W.arena`, its walls in `placements.boxes`, drawn by `render/arena-draw.js` (crowd 70 / 140 / 200 by quality). The arena you see from the road is the one you fight in.
- **The Arena Court:** a small town on the town planner (towns.json / map.json `arena_court`, Court Street off the Ford Road to the gate) with three House Kit shops placed behind their traders (The Arena Forge, The Provisioner, The Tannery); the Arena Master and the Bracket Board by the gate; the Arena Smith (weapons, mail, plate), the Provisioner (robes, wands, charms) and a new Tanner (leathers, bows) stock round the hero's level. NPCs in npcs.json, board in placements.json.
- **Co-op:** the world room runs the arena beside the open world (`server/arena.js`): Start walks onto the sand only the heroes AT the arena (inside its walls or in its court — `atArena`, 80 m from the middle), the match panel, wave news and the arena's monsters go only to them (`local`, `server/world.js` view filter); a friend questing elsewhere is left alone. The Vale's camps fill as usual; a Vale monster that follows someone inside the arena's walls gives up and walks home (the south meadow's deer zone moved off the pad).
- **Old saves:** the `arena` region and its two travel points are gone (data/regions/index.json `moved`): a hero saved in the old arena map, or in an old arena-kind world (it now opens as an ordinary world, keeping its arena record and waiting rewards), comes back in the Arena Court by the Arena Master (`server/hub.js` join → `arrive: 'arena-court'`). Rewards waiting in an old `code~arena` room are copied to the world once (memory store; region rooms were never written to disk — see Known).
- **Kept for tools:** `data/arena/*` + `bootArena` remain the balance sim's arena (tools/sim-arena.mjs) and the regions test's stand-in map; nothing in the game loads them.

**#297 no class trainers, themed vendors.** Classes are taken on the level-up window (the trainer window only showed them), so nothing is lost. Trainer services and the window are gone; trainer-only people are gone (Weapons Master, Fencing Master, Minstrel, Hedge Druid, Wild Fighter, Grove Warden, the arena's Class Trainer); quest people keep their quests (Brother Tobin keeps the respec, the Voice in the Stone her pact). Themed stock: data/loot-tables.json kinds `cloth`, `leather`, `mail`, `plate` (armour by base tier), `arms`, `bows`, `arcane`; `js/game/gear.js shopStock` keeps a themed armour rack to its own tier (below level 5 the loot maker hands out no plate, so a Larkford smith sells weapons and mail). Larkford (levels 1-3): the Tower Mage (wands, staves, orbs, tomes, robes), the Leatherworker (market stall), the Bowyer, the Charm-Seller (moved to a market stall: rings, amulets), the Blacksmith (weapons, mail, plate), the Shopkeeper (general). Thornwatch (3-5): Armourer (mail, plate), Leatherworker (leathers, bows), Spellwright (wands, robes), Quartermaster. The Grove Trial's text no longer promises a warden.

**#301 hair.** `js/game/npc-dress.js npcHair`: a natural spread (14 browns / black / blonds / reds, none pale enough to read white) by each person's hash; grey or white only for an elder (a title / name with Elder, or a Schedule Kit role `elder`). Before, 3 of the 10 picks and every old person were grey or flaxen. Test: `tests/rules/npc-hair.test.mjs`.

**#299 twitching while walking after a place change.** Not the arena: any place change. The new play screen's predictor counted inputs from 1 again, while the old screen's last inputs had already reached the new room and set its ack far ahead; every snapshot then snapped the hero back and the drawn facing (taken from the motion) flipped — for as long as the old count was ahead (minutes after a long session). Now the page counts on (`app.inputQ` → `createPredictor({ q0 })`) and the room takes a count far below its ack as a restart. Measured (`tests/ui/facing-1210.mjs`, page slowed 4×): walking straight in the Vale after a trip to Ashfield, frame-to-frame facing turns over 20°: 2 (170° flips) → 0. Test: `tests/net/input-count.test.mjs`. Lessons rule 107.

**#295 / #298 / #300 arena lag.** The owner's rows (stable a551115e2, before the #290-#293 warm-up fix went live): the arena trip built ~15 shader programs in frames (13 s, 26.5 s, 9.3 s frames), each new monster kind of a wave another (a zombie 0.9 s), and the Fauna Kit animals of the arena map's woods 6.4 + 5.9 s (gone with that map). Now: no place to load (the arena is in the Vale), and the next wave is planned when the pause before it starts (`arena-match.js planNext`, same dice) so its monster kinds go out in the match view (`coming`) and the page builds and warms their bodies during the 5 s (`actors.prewarm`, hidden past the fog, dropped when the match ends). Replay `tests/ui/arena-1210.mjs` (High, desktop, RTX 3080 Ti on Direct3D 11) → `shots/lag/arena-1210-desktop-before|after.json`:

| leg | before (separate arena map) | after (arena in Larkford) |
|---|---|---|
| getting to the arena (15 s) | 21 frames over 100 ms, 1 over 250 (283 ms), 10 programs built | 11 over 100, 0 over 250 (150 ms), 0 programs |
| a Novice match, 5 waves (60 s) | 5 over 100 (117 ms), 9 programs built mid-fight | 2 over 100 (133 ms), 0 programs mid-fight |

On the owner's driver each program built in a frame cost seconds, so the 19 → 0 is the number that matters. Left: 100-150 ms frames as townsfolk bodies are made (Tabard's body build, also in town).

**#294 tent and pack.** The small tent's doorway was a thin box whose front sat in the canvas face and its flap was tilted half across the door; the bedroll's pack had a lid whose top was the pack's top. Now the doorway stands 1 cm proud, the flap is tied back upright beside the door (with its tie), the back panel sits behind the canvas, the lid stands 3 cm over the pack. Every placement of both changes with the builder. A new check (`tests/world/prop-faces.test.mjs`, every kit prop at its placed size) found and fixed eight more: banner trims, the woodpile's posts and rafters, the palisade gate's lintel, the watchtower / lookout rails, the goblin hut's door lintel, the ruined wall's stones (proctown propkit). Lessons rule 83 sharpened.

Pictures: `shots/1210/` (`tests/ui/shots-1210.mjs`, desktop + phone: the arena from the road, the court, from above, on the sand, a match, five shops, the market crowd's hair, the tent).

**Known:** region rooms (`code~region`) are never written to disk (`server/store.js` saves only 4-letter codes), so a region room's own state — waiting arena rewards in the old arena region, a dungeon's opened gates — was lost on every server restart before this round too.

## A friend's hero, lag on High, no roll on a horse (2026-12-10 — owner: a friend's character; reports #290-#293)

**His model.** A hero named `stubbar` or `scottishstump` (any case) is drawn with ScottishStump's own hand-made model (`models/guests/scottishstump-v2.glb`, a copy of `guest/4u49q8dfs3/other-character-v2.glb`) for himself and for everyone else, in the creator preview (typing the name shows it), the character list and the wardrobe / clothier stages. Looks only: stats, gear and moves are unchanged.
- **One config entry**: `data/guest-models.json` (names → model path, `grip`). A new version from him = swap the file (or point `model` at it). `js/game/guest-names.js` reads the table (plain code), `js/client/render/guest-model.js` draws.
- **How**: the hero still gets a Tabard man (male, no far LOD) holding only his held items (weapons, shield, tools — armour, capes, hats and town clothes are left out), so every animation, the weapon holders, sheathing, combat poses and riding on the horse's saddle work unchanged. Its skin, face, hair and eyes are hidden and his mesh is skinned to the SAME skeleton (his file uses the Tabard man's 65 bone names; each vertex takes the Tabard skinning matrix of its bone — what the guest page's per-frame bone copy reaches, here with no copy and no extra bone upload). Held items slide along the hand to his drawn fist: `grip: "auto"` measures his fist against ours (v2: -5.3 cm; v1 was +10 cm).
- **Cost**: his file (600 kB) loads only when such a hero gets a body (the nearest people first, as everyone); warmed with the shared shader warm-up before he shows.
- **Check**: `tests/world/guest-models.test.mjs` (names, held items only, the file ships), browser `tests/ui/guest-hero.mjs [--phone]` (own server 8706, two pages: Stubbar in town, run, sword / sword + shield / two-hander swings, roll, wave, a second player sees him, riding on the saddle, no roll on the horse, fallen; his hand within 6.3 cm of the Tabard hand bone; 0 errors) → `shots/guest/`.

**#291 no roll on horseback**: `js/rules/combat.js` and `js/client/play/predict.js` (step for step the same) refuse a dodge while mounted; the touch Dodge button dims while riding. Test in `tests/rules/dodge.test.mjs`.

**#290 / #292 / #293 lag** (the lag rows: a quality change built 67 programs in one 22.8 s frame; on High more froze at every people fade (dithered copies), new caster's shadow, after-effects pass and the first Cleave — Spell Kit pieces in their High form; at load the 5 s warm-up cap ran out on the owner's driver and the first frames waited 3.0 + 6.2 s):
- **A graphics change mid-play** (Settings or the automatic step down) shows "Applying the new graphics" and draws nothing until the new form's shaders are built: the whole scene (warmed, two frames of update, again until a pass builds nothing new), every body's fade copies (Tabard `lod.js forgetWarmed` + `lod.warm`), the pooled effects and Spell Kit pieces, and the after-effects chain itself (`post.warm`). `js/client/screens/play.js` (afterQualityWarm), `render/view.js`, `render/post.js`, `render/fx.js rewarm`, `render/actors.js rewarmBodies`, `css/loading.css .ow-gfxwarm`.
- **The shared warm-up (`shared/shader-warm.js`) built programs the frame never used**: shadow programs with the world's fog (the shadow map draws with no scene, so no fog) and the old RGBA depth packing (three r186 uses plain depth), custom shadow materials without the drawn material's side / cut-out / picture, and nothing hidden (`hidden: true` now builds a pool's hidden pieces). Every shadow program was therefore built at first sight on Medium / High until now.
- **Bodies** are warmed in the form the frame draws (`view.warm`, was `compileAsync` = the screen form only: wrong on Medium / High). My own body is built in slices like everyone's (one 0.65 s frame at load).
- **Load**: the loading screen waits up to 45 s for the shaders (was 5 s) and builds the effects and the after-effects chain too.
- **Spellbook**: my spells' pictures are fetched and decoded ahead (`icons.js preloadSpellPictures`). The spellbook stall (5.9 s outside our code, no script) did not reproduce here; it came right after a 5.5 s shader build, so it was most likely the graphics process still busy with those shaders.
- **Measured** (`node prototypes/oathwild/tests/ui/lag-1210.mjs --label before|after`; own world server 8705; a page on Low → Settings → High in the real window → the market crowd → Cleave ×3 → spellbook ×2; desktop 1366×860, RTX 3080 Ti, the same Direct3D 11 path as the owner's report; before = the stable pages on 8400) → `shots/lag/lag-1210-desktop-<label>.json`:

| leg | before | after |
|---|---|---|
| switch to High: worst frame / programs built after it | 4.8-5.3 s (68 programs in one frame) | 0.55 s in most runs (one 4.2 s frame in 2 of 6 runs, behind the notice while the graphics process finishes) / 2-5 |
| market crowd on High: worst / programs | 300-783 ms / 15 | 150 ms / 2 |
| Cleave ×3: programs built | 4 (Spell Kit ground, shell, ribbon, glow) | 0 |
| spellbook ×2 | 0 ms | 0 ms |
| load on Low, lag-meter rows after the loading screen: worst | 165 ms | 128-160 ms |

## The clothier (O21 2026-12-10, Tabard's civilian clothing tiers)

- **Who:** the Weaver (`widow_perrin`, Larkford) — `data/npcs.json` service `{ kind: 'clothier', vendors: ['clothier', 'tailor', 'courtier'] }`,
  talk option "Show me your clothes." The shop kinds and mark-ups are Tabard's (`trades.json tiers.vendors`); an outfit two kinds
  both sell costs the lower price (Plain ≈ 7 gold … Splendid ≈ 2,250).
- **What:** every FINISHED civilian outfit (category `civil`, no `wip`). The server release has no avatar-3d folder, so
  `tools/clothier-data.mjs` copies the few numbers into **`data/clothier.json`** (rules key `clothier`); re-run it after every
  Tabard clothing round (`--check` says whether it is current; `tests/rules/clothier.test.mjs` fails when it is not).
- **Rules** (`js/rules/clothier.js`, pure): `clothierStock`, `buyClothes` (all-or-nothing: gold, `char.clothes`, puts it on with
  `look.town` + `look.townOn`, keeps the wardrobe hat; owned = put on for free), `allowedTown` (the wardrobe act drops a sold
  outfit you do not own), `keepWornClothes` (a hero who wore one from the free O20 list keeps it, at join).
- **Server:** act `clothes { npc, outfit, colour? }` (stand by the Weaver), window `clothier { stock, owned, tiers }`.
- **Window** (`js/client/ui/win-clothier.js`, css/wardrobe.css `.ow-cl-*`): the wardrobe's 3D stage + quality tabs; a tap on an
  outfit only tries it on (and its colours); the footer button commits — "Buy and wear — N gold" (greyed with the gold
  missing), "Wear it", "You are wearing it". The wardrobe's Town clothes tab lists civilian outfits only once owned; town and
  trade outfits stay free.
- Tests: `tests/rules/clothier.test.mjs`, `tests/net/clothier.test.mjs`. Shots: `shots/clothier/` (desktop + phone).

## Face variety (O16 2026-12-06, Tabard)

- Face → Marks / Second mark / Third mark (a row offers only marks that do not clash), Face paint + Paint colour, Lips,
  Eye paint + colour, Age — in the creator and in Change your look (`lookRows`), from Tabard's `FACE_OPTIONS`
  (avatar-3d/tabard README "Face variety (O16)"). The world server keeps them (`protocol.js cleanLook`: the marks list one
  per kind, known ids, colours) so everyone sees them; the hero's Tabard preset is v5. Test: `tests/net/display.test.mjs`.
- The world already tells every Tabard body the camera distance (actors.js `setLodDistance`): other heroes' and
  townsfolk's swinging hair, beards and hair extras now calm down from 10 m and hold still past 12 m (Tabard `SWING`).

## Beards and hair extras (O15 2026-12-06, Tabard)

- Beards come from Tabard (`avatar-3d/tabard` README "Beards and hair extras"): built into the hair layer, so a hero, a
  townsperson or a far-away person costs no extra draw. The creator and the wardrobe list Tabard's 14 beards
  (`FACE_OPTIONS.facialHair`) under Face → Beard; the wardrobe no longer clears a woman's beard on save (anyone may wear
  one; a new woman still starts without). Townsfolk pick from the longer list too (seeded), so some changed beard.
- **Hair extras:** Hair tab → Hair extras + Extras colour (creator and wardrobe, `screens/creator.js lookRows`); the look
  carries `hairExtra { id, color }`, the server keeps it (`net/protocol.js cleanLook`, ids in `HAIR_EXTRAS`) and everyone
  near you sees it. A closed helm / mask hides the beard; other head items trim it (Tabard).
- Check: `tests/ui/wardrobe.mjs` picks a flower in gold and a short beard and checks the server's look and the drawn hero.

## Town clothes (O14 2026-12-06, Tabard's town & trades wardrobe)

- **Named people by their job** (O14a): `data/npcs.json` (+ `data/arena/npcs.json`) `body.job` = a Tabard trades job
  (smith, innkeeper, minstrel, miller, weaver, mage, monk, herbalist, …; `avatar-3d/tabard/data/trades.json` dress.jobs),
  `body.role: 'child'`, or `body.wear` = an outfit picked by hand (the Witch Hunter's travelling coat, the Spirit-Talker's
  fur-trimmed tunic) or `'armour'` — the Watch, the rangers, the Paladin, the Weapons Master and the other fighters keep
  their old `outfit`. `js/game/npc-dress.js npcClothes` → Tabard `dressFor`, seeded by the person's id, hands empty (their
  work routines). Same person = same outfit, colour and hat for every player on every visit. `render/actors.js wornOf`.
- **A hero's town clothes** (O14b): wardrobe tab **Town clothes** (Menu → Change your look, or the inn's mirror): Show armour
  / Town clothes, Outfit (14 town + 23 trade outfits), Colour (as made + the outfit's colours), Hat (its own, none, or any
  of the 22 town hats). Saved in the look (`look.town = { id, colour?, hat? }`, `look.townOn`; protocol `cleanTown`), so
  everyone near sees it; the switch is also in Settings (act `display { town }`, like the helmet and cape). The worn
  armour pieces are swapped for the outfit; the hero's weapons and shield stay in hand; stats never read it.
- Tests: `tests/rules/town-clothes.test.mjs`, `tests/net/wardrobe.test.mjs` (town clothes act + display), browser
  `tests/ui/townsfolk-dress.mjs` (Larkford: smithy, inn, the elder's house; desktop + phone) and `tests/ui/wardrobe.mjs`
  (the Town clothes tab). Shots `shots/townsfolk-dress/o14_*`, `shots/wardrobe/*-5b-town.png`.

## Lighter town on Medium (P3b 2026-12-06 — the GTX 1070 friend, round 4: Larkford ≤ 5.5 ms)

P3 left Medium Larkford at 5.3-6.2 ms on the GPU timer here depending on the townsfolk in view; the goal for a GTX 1070
at 60 a second is ≤ 5.5. Measured first (`perf-desktop.mjs --detail --rounds 3`, new variants below), the candidates
from P3 turned out differently than expected: the people's shadow reach (25 → 17 → 10 m) and the crop / house shadow
casters each measured as nothing (± 0.2, the timer's noise — the shadow pass is bound by draw calls and the pass itself,
not by triangles); the sun's shadow map drawn every second frame saved 0.4-0.8 ms every time; my own hero cost 0.2-0.3;
the 10-15 far townsfolk (one draw each) 0.45-0.86 ms, spread over their bone uploads (~0.15), their own materials
(~0.1) and being drawn while behind the camera (~0.12); the other near bodies 0.1-0.5 ms (2-3 in view).

| Piece | What it does |
|---|---|
| `render/view.js` `QUALITY.medium.shadowEvery: 2` | Medium draws the sun's shadow map every second frame (`view.shadowEvery`; three.js `shadowMap.autoUpdate` off + `needsUpdate`). A held map keeps the light's matrix of the frame it was drawn, so still things stay exactly put; a moving person's shadow steps at 30 a second. Low has no shadows, High is unchanged |
| `render/near-budget.js` + `actors.js` | the near-detail budget: only the nearest `max` people inside the LOD line keep Tabard's full look (Low 3, Medium 4, High 10), anyone within `always` m always does (9 / 12 / 16 m), 2 places of slack; the rest are told a distance past the line, so Tabard draws them with the far mesh early (its usual 0.3 s fade). Re-sorted 4 times a second. Matters in a busy square (P3's 6.2 ms run had ~4 more near bodies than the 5.3 one); in the test spots now 0-3 near |
| `actors.js` `tune.shadowShare` | people cast within 40 % of the shadow box on Medium (~17 m; was 60 %, 25 m) — no measurable cost either way, kept for the look (a shadow past that is a smudge) |
| Tabard `js/lod.js` (P3b) | far people culled when out of view (they were always drawn), their bones not re-sent on the frames their clip does not step, the far mesh built only after the cloth has settled, capes and long hair sway on the far mesh (Tabard README "Far-away people") |
| `tests/ui/perf-desktop.mjs --detail` | new variants: `near2/4/6/99` (the budget), `shadowShare6/4/25`, `shadowEvery2/1`, `noMe`, `noFarPeople`, `noNearPeople`, `noHold`, `farSkelFrozen`, `farOneMat`, `farCull`; `people` counts (near / far bodies) per scene |
| `tests/ui/p3b-look.mjs` | the square and the Vale road on Medium, stable vs this tree → `shots/perf/p3b-<before|after>-<square|road>.png` |

**Measured** (`perf-desktop.mjs --tiers medium --scenes larkford,vale --no-phone`, 1920×1080, RTX 3080 Ti GPU timer;
before = the stable copy (= P3, `--base http://localhost:8400`), after = this tree; three runs each, alternated; files
`shots/perf/perf-p3b-{before,after}-{1,2,3}.json`):

| Medium · place | before (3 runs) | after (3 runs) | median | GTX 1070 est. (×3) | 60 a second on a 1070? |
|---|---|---|---|---|---|
| Larkford | 5.68 / 5.60 / 5.65 | 4.50 / 5.46 / 3.86 | 5.65 → **4.50** | 17.0 → **13.5** (worst 16.4) | **yes** |
| Vale | 4.90 / 5.10 / 5.09 | 4.22 / 3.94 / 4.17 | 5.09 → **4.17** | 15.3 → **12.5** | **yes** |

**Goal met: Medium Larkford ≤ 5.5 ms in every after run** (worst 5.46, the run with the most people in view). The chip
test's Medium cost follows (`frame-pace.js BENCH_REF` Medium 6.0 → 5.2): a 1070-class chip (bench ≈ 3x) is predicted
at ~15.6 ms on Medium, still over the 14 ms starting budget, so it starts on **Low** and the automatic watch steps it up
to Medium once it measures that it fits; a chip a little slower than this one at 4K now starts on Medium (was Low).
The look (`p3b-look.mjs`): the same square and road; the far townsfolk now trail their capes and hair when they walk.
Weak spots: the GPU timer moves ±0.3-1 ms run to run and the chip test read 0.8-5.5 ms between runs on the same card
(its clock), so single numbers mean little — the table is three alternated runs; shadows of moving people (and of the
hero) update 30 times a second on Medium; the near budget was not exercised by the test spots (0-3 near people), its
effect is P3's 6.2 vs 5.3 ms busy / quiet difference (~0.2 ms a near body); the ×3 rule for a 1070 is an estimate.
Checks: `tests/world/near-budget.test.mjs` (3), `frame-pace.test.mjs` (12), the Oathwild unit suites (rules / world /
net 733), Tabard unit (incl. `lod.test.js` 8) + `lod-check.mjs` OK; browser `pace-check.mjs`, `lod-look.mjs` (far bodies
inside the line only past `always` m, near ones within the budget), `tree-lod-look.mjs`, `p3b-look.mjs`; game-lint clean;
WebKit (iPhone profile) load check.

## Lighter forests (P3 2026-12-06 — the GTX 1070 friend, round 3: trees + sun shadows)

After P1 + P2 the trees were the biggest single cost on Medium (~2.4 ms of 7.7 in Larkford) and the sun's shadows next
(~1.5 ms). Cause: trees were instanced per 256 m block (512 m on Low), species and look, so whenever any corner of a block
was on screen or in the sun's shadow box, EVERY tree in it was drawn — in full detail, and again into the shadow map;
~half of the "far" trees were 2-4 m bushes and saplings; the leaf litter was 152 separate 64 m pieces, each a draw call.
Measured with the new `--detail` mode of `tests/ui/perf-desktop.mjs`: the GPU timer here charges ~2.5 µs per draw call
(300 extra one-triangle draws = +0.4-0.8 ms) and Medium is NOT pixel-bound (3x the pixels: +0.3 ms), so draw calls and
the number of trees drawn are what count — a cheaper (Lambert) far material, front-to-back order and smaller shadow maps
all measured as nothing.

| Piece | What it does |
|---|---|
| `treekit/js/forest-lod.js` (Tree Kit, `createForestLod`) | every few frames (2 m moved, 3° turned or 0.5 s) sorts each tree: **near** (in view within `near` m ± 6 m band) = the tier's detailed tree with its shadow; **caster** (out of view, in the shadow box, and its shadow on the ground reaches the view) = near too; **far** (in view past `near`) = the same tree one detail level lower (same plan + seed: same outline), no shadow; **unseen** = the rest, and anything past `size` × its height. Only blocks whose set changed are uploaded; a block out of view and out of the shadow box is skipped whole (sort ~0.5 ms CPU, a few times a second while moving). Tree Kit README "Forest LOD" |
| `render/trees.js` `TREE_LOD` | Low: no far level (Low is already the light tree), size 30; **Medium: far = Low's tree past 55 m**, size 30, litter 80 m; High: far = Medium's tree past 80 m, size 45, litter 120 m. Far meshes start empty and share the near ones' materials (no shader built mid-game) |
| `render/world.js` | trees in 1 km blocks on the world root on every tier (were 256 / 512 m on the tiles): far fewer draw calls, the sort does the culling |
| `treekit/js/effects.js` `makeLeafPiles().update` | the leaf-litter pieces only within 80 m (Medium) / 120 m (High) |
| `tests/ui/perf-desktop.mjs --detail [--rounds N]` | per tree part (tufts, bark, leaf cards, far / near trees), per group's shadow (+ shadow triangles), forest options live (old trees, size / near / farMax), the cost of 300 extra draws, what the unnamed meshes are; variants measured in turn over N rounds (3 by default with --detail) and each part's cost = the median same-round saving (one block per variant drifted ±1 ms with the card's clock) |
| `tests/ui/tree-lod-look.mjs` | Larkford square, the Vale road and a forest edge on desktop Low / Medium / High + phone: the same moment drawn with the sort on and off (`options.off`), a picture right after a 120° turn, the sort's counts, 0 page errors → `shots/perf/trees-<device>-<tier>-<spot>-<lod|all|turn>.png` |

**Measured** (`perf-desktop.mjs`, 1920×1080, RTX 3080 Ti GPU timer; before = the stable copy (`--base http://localhost:8400`),
after = this tree; two runs each, alternated, the mean of the two; files `shots/perf/perf-p3-{before,after}-{a,b}.json`):

| Tier · place | Draw calls | GPU ms | GTX 1070 est. (×3) | 60 a second on a 1070? |
|---|---|---|---|---|
| Low · Larkford | 294-301 → 206-224 | 3.09 → **2.72** | 9.3 → 8.2 | yes |
| Low · Vale | 216-219 → 152-154 | 2.46 → **2.08** | 7.4 → 6.2 | yes |
| Medium · Larkford | 803-840 → 443-540 | 7.43 → **5.76** (5.33 / 6.18) | 22.3 → **17.3** | nearly (~58) |
| Medium · Vale | 596-603 → 401-407 | 6.11 → **4.91** | 18.3 → **14.7** | **yes** |
| High · Larkford | 1100-1147 → 664-681 | 9.46 → **7.09** | 28.4 → 21.3 | no (~47) |
| High · Vale | 726-735 → 529-534 | 8.50 → **7.42** | 25.5 → 22.3 | no |
| phone Low · Larkford | 197-207 → 137-143 | 2.65 → **1.99** | — | — |
| phone Low · Vale | 191-192 → 135-140 | 2.41 → **2.13** | — | — |

Triangles: Medium Larkford 2.83 M → 1.73-1.80 M, High 6.7 M → 3.2 M. Trees' share of Medium Larkford ~2.3 → ~0.4-0.7 ms.
The look (`tree-lod-look.mjs`, sort on vs off in the same moment): no visible change at the square, the road or inside the
wood on Medium / High; a few far shrubs gone at the edge of the fog; the far trees' crowns a touch rounder past 55 m on
Medium. A 120° turn shows a full wood at once. The chip test's tier costs follow (`frame-pace.js BENCH_REF`: Low 3.1,
Medium 6.0, High 7.8 ms); a 1070-class chip (bench ≈ 3x) still starts on **Low** (Medium predicted ~18 ms over the 14 ms
budget) — the auto watch steps up once to Medium only if it measures that it fits.
**Goal (Medium outdoors ≤ 5.5 ms here): Vale met (4.9); Larkford 5.3-6.2 depending on how many townsfolk are in view —
not reliably met.** (Met in P3b: section "Lighter town on Medium".) What is left in Medium Larkford: characters ~1.0-1.6 ms (the townsfolk near you and their shadows),
the shadow pass ~1.0-1.1 ms (houses ~180k and crop fields ~175k shadow triangles; trees now ~16-60k), ground / sky / water
~2 ms, after-effects ~0.2-0.4. Next candidates: fewer full Tabard bodies in town on Medium (P1's 16 → 10), crop shadows only
near the hero on Medium, impostor cards for trees past ~120 m (far tufts ~0.25-0.4 ms now).
Weak spots: the GPU timer moves ±0.5 ms run to run (Larkford after: 5.33 vs 6.18 with a different number of people in
view); the ×3 rule for a 1070 is this card's estimate, not a measurement; a far tree's crown changes slightly as it crosses
55 m (a 6 m band stops flicker, there is no crossfade); trees sorted every ~2 m / 3° (a 15° wider view hides it).
Checks: `node --test treekit/tests/forest-lod.test.mjs` (5), `tests/world/frame-pace.test.mjs` (12), the Oathwild unit suites
(world 242, rules 408, net 77), Tree Kit 53, Biome Kit 59, Biome Styles 18, Planet Kit 105, Splat Town 8; browser
`pace-check.mjs` ALL OK, `lod-look.mjs` 0 errors, `tree-lod-look.mjs` OK 0 errors; game-lint clean.

## Far-away people (P2 2026-12-05, Tabard's far LOD)

Every Tabard body but your own hero gets the graphics tier's far LOD (`render/actors.js`: `lod: quality`, the camera
distance each frame): past 25 m (Low) / 30 m (Medium) / 35 m (High) a townsperson or another hero is ONE mesh with
ONE material (a shared 512² atlas), about 40 % of the triangles, no hair / cloth physics and half the clip steps; a
0.3 s screen-door crossfade + a 3 m band, no shader built mid-game. How it works: `avatar-3d/tabard/README.md` "Far-away
people". The chip test's tier costs (`frame-pace.js BENCH_REF`) follow: Medium 8.7 → 7.7 ms, High 11.7 → 10.4 ms.

Measured (`tests/ui/perf-desktop.mjs`, 1920×1080, RTX 3080 Ti GPU timer; before = the stable copy, after = the median of
the clean runs — the timer moves ±0.5 ms run to run and two runs where every part read 2x were thrown out):

| Tier · place | Draw calls | GPU ms | characters' share | GTX 1070 est. (×3) | 60 a second on a 1070? |
|---|---|---|---|---|---|
| Low · Larkford | 360 → 305 | 3.55 → 3.2-4.0 (noisy) | 1.20 → 0.8-1.0 | 10.7 → ~10 | yes |
| Low · Vale | 248 → 213 | 2.59 → 2.3 | 0.76 → 0.6 | 7.8 → 6.9 | yes |
| Medium · Larkford | 939 → 792-835 | 8.74 → **7.7** | 2.59 → 1.3 | 26.2 → **23.2** | no (~43) |
| Medium · Vale | 653 → 590-605 | 6.69 → **6.15** | 1.62 → 1.25 | 20.1 → **18.5** | no (~54) |
| High · Larkford | 1321 → 1164-1182 | 11.78 → 10.4-10.8 | 3.16 → ~1.9 | 35.3 → ~32 | no |
| High · Vale | 807 → 724-732 | 8.66 → 8.45 | 0.28 → 0.1 | 26.0 → 25.3 | no |
| phone Low · Larkford | 241 → 182-195 | 2.39 → 2.2-2.6 (same) | 1.09 → ~1.0 | — | — |

In Larkford on Medium 16 of the 17 people in view are past 30 m (`tests/ui/lod-look.mjs`: 16 draws for them instead of
~180, 0 errors, desktop Medium / High + phone). **Not reached: Medium outdoors at 60 a second on a 1070-class card** —
the characters' share is now ~1.3 ms of Medium Larkford (most of it the people near you, and their shadows); the rest
is trees (~2.4 ms), the sun's shadows (~1.5 ms), after-effects (~0.8 ms), town pieces (~0.5 ms), grass (~0.3 ms) and
the ground, sky and water (~0.9 ms). Medium outdoors needs ~5.5 ms here for a 1070 at 60: trees and shadows are next.
The chip test still starts a 1070 on Low (Medium predicted ~23 ms).

## Runs cooler (P1 2026-12-05 — a friend on a GTX 1070: "when I got into the game it was set to Medium graphics, my whole machine got kicked into overdrive. Even on Low my computer was all 'whurrrr'. Terrible frames with Medium, much better on Lowest.")

**Why.** (1) No frame-rate limit: requestAnimationFrame runs at the screen's rate, so a 144-240 Hz monitor made every tier draw 144-240 frames a second — the card never rests, even on Low. (2) The first-visit pick gave High to any GeForce with 6+ cores (the friend got High, the old slow-watch stepped it down once to Medium, which is still ~25-29 ms a frame on a 1070). (3) Sharp desktop screens (125-200 % Windows scaling, Retina) drew up to 2-4x the pixels on Medium / High. (4) Two hidden costs that a fast PC never showed, found by measuring the GPU per part (below): every skinned PART of a body had its own skeleton — 210 bone-texture uploads a frame in the Catacombs, 6.8 of the 7.4 ms frame on Low — and High's ground-contact shade (GTAO) drew the whole scene a second time for its normals (1,000-1,400 draw calls, 5-7 M triangles a frame).

| Piece | What it does |
|---|---|
| `js/client/render/frame-pace.js` (pure) | `capFor` (the limit, lowered to 20 while the window is not focused, 30 under a full window, 5 hidden), `createPacer` (skips rAF callbacks on a fixed schedule: a 144 Hz screen at 60 draws 60 a second on average; restarts after a gap), `pixelRatioFor` (desktop Low / Medium at most 1 picture pixel per screen pixel, High 1.5; phones exactly as before), `gpuHint` (starts LOW: only strong cards — RTX 3060+/40/50, RX 6700+/7000/9000, Apple M Pro/Max — get High from the name; GTX 10/16, RTX 20, unknown → Medium; built-in → Low), `tierFromBench` (the tier whose busiest place would take ≤ 14 ms on the measured chip, at most one step over the name), `createTierWatch` + `ladderDown` + `upCostFrom` (below) |
| `js/client/render/gpu-bench.js` | First visit (and once for anyone on an older automatic pick): ~6 full-screen noise draws on a 1024² canvas of its own, read back; 5.4 ms on this RTX 3080 Ti; a slow chip stops after one draw. Kept in `settings.bench` { ms, gpu, hint, tier }. Not run under automation (`navigator.webdriver`: Low, as before) |
| `js/client/render/pace-live.js` | `app.pace` (installed in main.js): focus / hidden / covered (`.ow-shade:not(.ow-clear)`, What's new, dialogs, sign-in) → `cap()`; `?fps=0|30|60|120` for one visit (tests). `createGpuTimer` — EXT_disjoint_timer_query_webgl2 around the frame, only while the automatic watch runs (Chrome / Edge; Firefox and Safari have none: then only slow frames step down) |
| `screens/play.js` | the frame loop draws only when the pacer says so (fixed simulation steps still follow the real clock); the automatic watch (only when `qualityAuto`): DOWN when the median frame is over 1.25x the limit's interval and over 22 ms for 6 s after 8 s to settle, or the GPU is busy > 85 % of the frame — High → Medium → Low → Low at 75 % pixels (desktop, Render scale Auto), each with a toast ("Graphics lowered to Medium to keep the game smooth…"); UP once a session, never after a step down, only with the GPU timer, when this tier's GPU time × what the next tier costs (Medium 2.5x Low, High 1.4x Medium) fits in 75 % of the frame — saved at once and applied at the NEXT loading screen (its shaders are built behind it). Throttled frames (unfocused, covered) are not counted as slow |
| `screens/creator.js` | the creator / character-select stage keeps the same limit |
| `lagmeter.js` | a frame held back on purpose (limit ≤ 33 a second) is a gap, not a stall |
| `ui/win-settings.js` | Settings → Graphics: **Frame rate limit** 30 / 60 (default) / 120 / Unlimited and **Render scale** Auto (default) / 100 / 85 / 70 / 50 % — applied live (render scale only resizes the drawing; nothing recompiles) |
| `render/share-skeletons.js` + `actors.js` | a body's skinned parts with the same bones + bind matrices share ONE skeleton (checked a few bodies a frame, new gear joins); nobody past the fog is drawn, posed or shadowed (dungeon fog 46-70 m) |
| `render/post.js` | High: the scene is drawn once into a target that keeps its depth (`SceneDepthPass`), GTAO reads that depth (normals from depth) — no second scene pass; leaf cards now shade by their real cut-out instead of solid squares. Medium / Low unchanged |
| `render/view.js` | `view.pixelRatio()`, `view.setRenderScale(scale, autoScale)`; a move to another screen re-fits the pixel ratio |

**Measured** (`node prototypes/oathwild/tests/ui/perf-desktop.mjs --label after`; before = the same script against the stable copy, `--base http://localhost:8400 --label before`; 1920×1080 desktop page, deviceScaleFactor 1; GPU time per frame from EXT_disjoint_timer_query_webgl2 with 6 frames drawn back to back so the card holds its full clock; "1070 est." = × 3, the owner's rule of thumb — the 3080 Ti has ~5x the raw shader throughput, so this is the optimistic end). Results in `shots/perf/perf-before.json` / `perf-after.json` (per scene also: render size, shadow map, passes, ground-cover slots, and the GPU ms with shadows / after-effects / ground cover / trees / characters / town pieces each switched off, at 3/4 shadow map and at 3x pixels).

| Device · tier | Place | Draw calls | Triangles | GPU ms, RTX 3080 Ti | GTX 1070 est. (×3) | 60 a second on a 1070? |
|---|---|---|---|---|---|---|
| desktop low | larkford | 360 → 381 | 1207k → 1324k | 4.4 → **4.6** | 13.3 → **13.9** | yes |
| desktop low | vale | 242 → 250 | 708k → 829k | 2.7 → **2.4** | 8.2 → **7.3** | yes |
| desktop low | fight | 314 → 321 | 786k → 903k | 3.2 → **3.0** | 9.7 → **9.1** | yes |
| desktop low | glowroot | 328 → 268 | 491k → 451k | 5.0 → **2.8** | 15.1 → **8.3** | yes |
| desktop low | catacombs | 297 → 212 | 186k → 155k | 5.3 → **2.6** | 15.8 → **7.7** | yes |
| desktop medium | larkford | 1126 → 959 | 2983k → 2964k | 10.2 → **8.7** | 30.6 → **26.0** | no (~38) |
| desktop medium | vale | 739 → 678 | 2273k → 2379k | 7.2 → **6.5** | 21.7 → **19.5** | no (~51) |
| desktop medium | fight | 811 → 727 | 2341k → 2426k | 7.9 → **6.7** | 23.7 → **20.0** | no (~50) |
| desktop medium | glowroot | 358 → 323 | 970k → 934k | 5.7 → **3.6** | 17.1 → **10.8** | yes |
| desktop medium | catacombs | 316 → 285 | 201k → 185k | 5.2 → **3.3** | 15.5 → **10.0** | yes |
| desktop high | larkford | 2595 → 1291 | 13539k → 6895k | 21.7 → **11.7** | 65.1 → **35.2** | no (~28) |
| desktop high | vale | 1729 → 788 | 10087k → 5127k | 16.1 → **8.6** | 48.2 → **25.9** | no (~39) |
| desktop high | fight | 1931 → 859 | 10287k → 5194k | 17.6 → **9.0** | 52.7 → **27.0** | no (~37) |
| desktop high | glowroot | 685 → 355 | 3130k → 1547k | 10.8 → **4.5** | 32.3 → **13.6** | yes |
| desktop high | catacombs | 630 → 294 | 432k → 205k | 11.3 → **4.0** | 34.0 → **12.0** | yes |
| phone low | larkford | 218 → 258 | 764k → 913k | 2.7 → **3.0** | 8.2 → **8.9** | yes |
| phone low | vale | 209 → 232 | 647k → 782k | 2.5 → **2.6** | 7.4 → **7.9** | yes |
| phone low | glowroot | 291 → 239 | 435k → 396k | 4.6 → **2.6** | 13.9 → **7.9** | yes |

Where the GPU time went BEFORE (ms of the frame each part cost: the frame minus the frame without it):

| Before: tier · place | shadows | after-effects | ground cover | trees | characters | town / kit pieces |
|---|---|---|---|---|---|---|
| desktop low · larkford | 0.5 | 0.0 | 0.0 | 1.4 | 2.2 | 0.8 |
| desktop low · vale | 0.3 | 0.2 | 0.3 | 0.8 | 1.1 | 0.2 |
| desktop low · fight | 0.1 | 0.2 | 0.1 | 0.9 | 1.1 | 0.2 |
| desktop low · glowroot | 0.0 | 0.0 | 0.0 | 0.1 | 4.0 | 0.4 |
| desktop low · catacombs | 0.1 | 0.1 | 0.1 | 0.3 | 4.7 | 0.2 |
| desktop medium · larkford | 3.0 | 0.4 | 0.0 | 2.5 | 4.4 | 0.5 |
| desktop medium · vale | 2.3 | 0.5 | 0.1 | 2.1 | 2.6 | 0.4 |
| desktop medium · fight | 2.6 | 0.7 | 0.1 | 2.2 | 2.8 | 0.7 |
| desktop medium · glowroot | 0.2 | 0.5 | 0.2 | 0.1 | 4.2 | 0.6 |
| desktop medium · catacombs | 0.0 | 0.1 | 0.0 | 0.0 | 3.8 | 0.0 |
| desktop high · larkford | 7.2 | 10.3 | 0.0 | 5.0 | 6.5 | 0.0 |
| desktop high · vale | 5.7 | 7.9 | 0.0 | 4.4 | 4.6 | 0.2 |
| desktop high · fight | 6.0 | 8.8 | 0.5 | 6.4 | 6.4 | 2.9 |
| desktop high · glowroot | 0.0 | 5.2 | 0.0 | 0.0 | 7.4 | 0.6 |
| desktop high · catacombs | 0.0 | 5.8 | 0.0 | 0.0 | 8.5 | 0.1 |
| phone low · larkford | 0.3 | 0.1 | 0.1 | 0.6 | 1.5 | 0.0 |
| phone low · vale | 0.1 | 0.0 | 0.0 | 0.8 | 1.3 | 0.0 |
| phone low · glowroot | 0.0 | 0.0 | 0.0 | 0.1 | 4.1 | 0.1 |

And AFTER (small values are within the noise, ~±0.3 ms):

| After: tier · place | shadows | after-effects | ground cover | trees | characters | town / kit pieces | render size, shadow map, passes |
|---|---|---|---|---|---|---|---|
| desktop low · larkford | 0.9 | 0.0 | 1.0 | 1.6 | 2.3 | 1.2 | 1440×810 @0.75, no shadow |
| desktop low · vale | 0.0 | 0.0 | 0.0 | 0.6 | 0.8 | 0.0 | 1440×810 @0.75, no shadow |
| desktop low · fight | 0.0 | 0.0 | 0.0 | 0.5 | 1.0 | 0.0 | 1440×810 @0.75, no shadow |
| desktop low · glowroot | 0.0 | 0.0 | 0.0 | 0.0 | 1.5 | 0.2 | 1440×810 @0.75, no shadow |
| desktop low · catacombs | 0.1 | 0.1 | 0.0 | 0.1 | 2.1 | 0.2 | 1440×810 @0.75, no shadow |
| desktop medium · larkford | 1.5 | 0.6 | 0.1 | 2.6 | 2.6 | 0.6 | 1920×1080 @1, 1024 shadow, Render → Shader → UnrealBloom → Output → Shader → SMAA |
| desktop medium · vale | 1.5 | 0.3 | 0.0 | 2.1 | 1.7 | 0.3 | 1920×1080 @1, 1024 shadow, Render → Shader → UnrealBloom → Output → Shader → SMAA |
| desktop medium · fight | 1.6 | 0.3 | 0.0 | 1.9 | 1.6 | 0.6 | 1920×1080 @1, 1024 shadow, Render → Shader → UnrealBloom → Output → Shader → SMAA |
| desktop medium · glowroot | 0.1 | 0.1 | 0.2 | 0.1 | 1.9 | 0.5 | 1920×1080 @1, 1024 shadow, Render → Shader → UnrealBloom → Output → Shader → SMAA |
| desktop medium · catacombs | 0.0 | 0.2 | 0.0 | 0.0 | 1.8 | 0.0 | 1920×1080 @1, 1024 shadow, Render → Shader → UnrealBloom → Output → Shader → SMAA |
| desktop high · larkford | 3.2 | 1.1 | 0.2 | 3.9 | 3.2 | 0.7 | 1920×1080 @1, 4096 shadow, SceneDepth → Shader → GTAO → Shader → Shader → UnrealBloom → Output → Shader |
| desktop high · vale | 1.7 | 1.4 | 0.0 | 3.5 | 0.3 | 0.2 | 1920×1080 @1, 4096 shadow, SceneDepth → Shader → GTAO → Shader → Shader → UnrealBloom → Output → Shader |
| desktop high · fight | 1.8 | 1.0 | 0.0 | 3.4 | 0.4 | 0.3 | 1920×1080 @1, 4096 shadow, SceneDepth → Shader → GTAO → Shader → Shader → UnrealBloom → Output → Shader |
| desktop high · glowroot | 0.1 | 0.7 | 0.0 | 0.1 | 1.1 | 0.8 | 1920×1080 @1, 4096 shadow, SceneDepth → Shader → GTAO → Shader → UnrealBloom → Output → Shader |
| desktop high · catacombs | 0.0 | 0.9 | 0.0 | 0.0 | 1.0 | 0.0 | 1920×1080 @1, 4096 shadow, SceneDepth → Shader → GTAO → Shader → UnrealBloom → Output → Shader |
| phone low · larkford | 0.2 | 0.3 | 0.1 | 0.5 | 1.6 | 0.1 | 409×886 @1.05, no shadow |
| phone low · vale | 0.1 | 0.0 | 0.1 | 0.8 | 1.3 | 0.4 | 409×886 @1.05, no shadow |
| phone low · glowroot | 0.1 | 0.1 | 0.1 | 0.1 | 2.1 | 0.4 | 409×886 @1.05, no shadow |

**What changed per tier.** Every tier: 60 a second by default (the biggest saving on any 120-240 Hz screen: Low on a 144 Hz screen drew 144 frames, now 60 — about 40 % of the GPU work a second), lower when not looked at; one skeleton per body; nobody past the fog. Low: dungeons about half the GPU time (Glowroot 5.0 → 2.8 ms, Catacombs 5.3 → 2.6); outdoors unchanged (Low outdoors was never character-bound; the "after" runs also carry K11's new ground cover, ~+100k triangles, ≤ 0.3 ms); desktop pixel ratio capped at 1 (× 0.75 as before) on sharp screens. Medium: dungeons −37 %, Larkford −15 % (people cast shadows only within ~25 m: 383 → 201 shadow draws), Vale / fight −10-15 %; on sharp desktop screens at most 1 pixel per screen pixel (was up to 1.4² = 2x the pixels). High: −45 to −65 % everywhere (GTAO from the scene's depth: 2,600 → 1,300 draw calls, 13.5 M → 6.9 M triangles in Larkford; people's shadows within ~48 m), same 4096 shadow map (a 3/4-size map saved nothing measurable: the shadow pass is bound by its draw calls, not its pixels), pixel ratio 1.5 at most on sharp screens (was up to 2). Phone: the same pixel numbers and settings as before; dungeons cheaper (4.6 → 2.6 ms), outdoors the same within noise.
**Top costs that remain** (after table): Medium/High in Larkford — characters 2.6-3.2 ms, trees 2.6-3.9, shadows 1.5-3.2; the after-effects 0.3-1.1 ms. K11's new ground cover is cheap on every tier (≤ 0.4 ms).
**The friend's GTX 1070** (estimate, × 3): before — the old first-visit pick was High (~50-65 ms: 15-20 a second), the old watch stepped it down once to Medium (~22-31 ms: 32-45 a second, "terrible frames"); Low at ~8-16 ms but drawn up to 144 times a second, so the card ran flat out ("whurrrr"). Now — the name says Medium, the chip test (≈ 16.5 ms there, est.) picks **Low**: ~7-14 ms a frame at 60 a second, the card about half busy; Medium would be ~20-26 ms (38-51 a second), so the watch would not step up to it. High is now cheaper than Medium was before.

Checks: `node --test prototypes/oathwild/tests/world/frame-pace.test.mjs` (12: the limit on 60-240 Hz screens with jitter, Unlimited, the restart after a gap, background rates, pixel ratios incl. phones unchanged, the name hint — RTX 3080 Ti High, GTX 1070 Medium, UHD 630 Low —, the bench tier — reference High, ~3x slower Low, 4K a tier lower —, the ladder, the watch down / not while settling / GPU-busy down / up once only with a GPU timer and never after a down) and `tests/world/share-skeletons.test.mjs` (3). Browser: `node prototypes/oathwild/tests/ui/pace-check.mjs` (desktop + phone page, own world server 8697): drawn frames a second at the default 60, 30 picked in the real Settings window (whose Graphics tab shows both new rows — `shots/perf/<device>-settings-graphics.png`), 30 under the settings / bag window, Unlimited = every refresh, 20 when the window loses focus, Render scale 50 % halves the drawing width live, 0 page errors. High looks: `shots/perf/high-<square|woods>-<before|after>.png` (the weather differed between the two runs).
Weak spots: (1) The 1070 numbers are this RTX 3080 Ti × 3 (the owner's rule); its raw shader speed is closer to 5x, and the chip-test thresholds (frame-pace.js BENCH_REF) are calibrated on this one card — no real mid-range card was tested; the auto watch is the safety net. (2) Medium outdoors is only 10-15 % cheaper; characters, trees and shadows each still cost 2-4 ms in town, so a 1070-class card starts on Low. Next candidates: fewer Tabard bodies in town on Medium (16 → 10), tree shadow casters beyond ~30 m, a simpler material for far people (needs its own warm-up so it never builds a shader mid-game). (3) GPU times move ±0.3-1 ms between runs (the card's clock); timed frames are 6 frames back to back to keep it at full clock. (4) The step UP needs the GPU timer (Chrome / Edge); Firefox and Safari only step down. A step down that changes the tier rebuilds the after-effects (a one-time hitch, as the old step-down did); a render-scale step does not. (5) The before / after High pictures had different weather. (6) An unfocused window draws 20 a second — a player watching the game on one screen while typing in another will see it at 20 until they click back.

## Reports 2026-12-05 evening (#270 two blades, #271 Fan of Knives)

- **#270 "Dual wield rogue attacks way so fast lol".** Cause: a weapon in the off hand struck 0.15 s after EVERY main-hand
  swing, at the main weapon's own (dagger: 0.17-0.34 s) clock — 3.9 swings and 7.8 hits a second with two daggers, the
  body playing a clip per swing at up to 3× speed. Now the hands take turns (`js/rules/combat.js` dualSwing,
  `data/combat.json` dualWield): each hand on its own clock = its weapon's time × handPace 2, never quicker than
  minHandSeconds 1 (both ÷ attack speed), the off hand half a swing behind, the off hand at Farhold's 60 % share; a
  slowed hand hits harder by the same factor, so each blade keeps its damage a second. Every blow is one 'swing' event
  naming its hand; the body plays that hand's clip (`js/game/hero-clips.js` DUAL_HAND: dualR / dualL, dualStabR /
  dualStabL). Numbers (level 10, a still dummy, `tools/dual-probe.mjs`): two daggers 3.9 → 2.0 swings a second (7.8 →
  2.0 hits), damage a second 315 → 332 (one dagger 212); sword + sword 0.97 × a two-handed sword; battleaxe pair 0.78 ×
  a two-handed axe (unchanged — the two-handed axe's own family bonus). Tests `tests/rules/dual-wield.test.mjs` (cadence,
  strict alternation, parity, attack speed, one clip per hand). Browser `tests/ui/reports-1205b.mjs` (rogue with two
  daggers: ~2 blows a second, hands alternating, each hand's clip; desktop + phone, 0 errors).
- **#271 "Fan of Knives should actually create knives that shoot outward".** It was drawn with Whirlwind's spin. Now
  `js/client/render/knife-fan.js`: a ring of 12 painted throwing knives (code-built, canvas-painted steel / bronze guard
  / leather grip) leaves the rogue's waist, each flies straight out along its spoke tumbling end over end with a faint
  streak, reaches the spell's TRUE radius (where the server's damage ends) in 0.28 s and shrinks away there; the spell's
  sparks land in a ring where they stop. One instanced draw for every knife in flight + one for the streaks, pooled (60),
  compiled at load (a zero-size copy is always drawn), no lights. Data: `data/spell-visuals.json` knifeFans. Sounds:
  a blade whirl on the throw, an arrow thud on each body hit (Spell Kit catalogue). Tests
  `tests/world/knife-fan.test.mjs`; shots `shots/reports-1205b/`.

## Reports 2026-12-05 (#263-#269 + a friend's pause ask)

| Report | Fix |
|---|---|
| #263 no AI pictures on loading screens / region cards | `tools/region-shots.mjs`: own dev world server (8689), a hero sent to each region (dev-only `devRegion`, the travel hand-over), stood on the spots in `data/regions/index.json` `loading.shots` (`at` + yaw / pitch / dist, or `room` in a kit dungeon), the game's camera, HUD hidden, 1600×900 → `img/regions/<id>.webp` (the `pick`ed spot; every spot kept in `shots/regions/`). `loading.art` points there for all five regions (loading screen + the map's region cards); `img/loading/*` (Codex paintings) removed. Re-run after a region changes. Found on the way: **the Catacombs drew black** — `render/dungeon-draw.js` merged House Kit parts (with the `hkCut` cutaway attribute since 2026-12-01) and stone strips (without), `mergeGeometries` returned null; now only the shared attributes are merged. |
| #264 the chapter card over dialogs | `ui/chapter-card.js`: cards queue; one shows only when no window (talk, reward, shop…), question or loading screen is open, 0.6 s after the last closes (`chapterBusy()`); a card for a screen you left is dropped. |
| #265 "You can level up" on every kill at the XP cap | `levels.js addXp` returns `earned` (levels THIS XP brought); combat's 'xp' event carries it; the server says the line only when `earned > 0`. The unit frame shows a gold up-arrow beside "Level N" while a level waits (`hud.js .hud-me-up`, tap → level-up window). |
| #266 stray fence in a field | The six lone hand-placed `fence-rail` props (two in the Miller's Field, four "corners" of the shepherd's fold) removed (placements + `tools/place-world.mjs`); Ashfield's two rails joined into a 3-bay run; town open-ground trees keep their crowns out of fields (`town.js` 4b — three blossoms stood in the South Fields); West Fields narrowed off Lark Tower's corner (`map.json`). `tests/world/fences.test.mjs`: no lone fence segment (town + hand-placed, Vale + Ashfield), no fence inside a field, nothing but farm things in the crops; proves it catches the old rails. |
| #267 quests like Diablo | `world/quests.js`: `remember` keeps the world's history (`ws.history`: kills by monster and camp, places reached, quest items taken — per world and per hero; shared by every region room, saved with the world); a step that starts (`enterStep → early`) counts it: a named foe (count-1 target, or `early: true`), a visit, items already picked up; a camp already cleared counts its named foe (old saves). Packs ("6 wolves") still count from the step on. `looseObjects`: quest items of a later step can be picked up early (a Search prompt, no glint). Chat: "<quest>: already done before — …". Tests: `tests/world/early-quests.test.mjs`, `tests/net/reports-dec05.test.mjs`. |
| #268 creator / wardrobe view snaps back | `createPreview.setFocus` moves the camera only when the focus CHANGES (every redraw used to reset the turn to the front). Pause / Play (`paused`: the idle holds; turn and zoom still work) in the creator's tools, the wardrobe beside Turn, and the Tabard dressing room's stage. |
| #269 the icon frame | `css/ability-icons.css`: the clean painted picture sits in a two-tone bronze bevel (UI, outside the picture) in the bar (40 px picture in a recessed 52 px slot; 33 px on phones), spellbook and class trees; gold on hover / pad focus / aiming. The class line stays. |

Checks: unit `tests/rules/reports-dec05.test.mjs`, `tests/world/fences.test.mjs`, `tests/world/early-quests.test.mjs`, `tests/net/reports-dec05.test.mjs`; browser `tests/ui/reports-1205.mjs` (own server 8691, desktop + phone → `shots/reports-1205/`).

## Sky storms: Blizzard and Meteor Storm (2026-12-04 — owner: "I want some spells like blizzard to create a cloud above that rains down instead of a ground effect, and a similar meteor storm ability for another class")

| Part | What it is |
|---|---|
| Blizzard (Mage level 4, unchanged numbers) | 0.5 s wind-up, then channelled: 8 pulses 0.5 s apart, each hitting everything within 7 m (rank II 9 m, rank III 12 pulses) for 0.29x spell power and leaving Chill 2 s; 18 mana, 16 s cooldown. **Look**: visual `blizzard_storm` — a dark swirling snow cloud ~5.8 m over the circle (the Spell Kit's new `cloud` layer), snow and ice shards falling out of it all over the circle (cosmetic spots: the damage is the whole circle each pulse), frost chips and puffs where they land, a faint frost rim and patch on the ground. Moving or being stopped ends the channel and the cloud stops and thins away (`channelEnd`). |
| Meteor Storm (Warlock level 7) | Why the Warlock: Pyromancer already has Fire Storm (the same "fire raining on a circle" capstone), Mage has Blizzard and Meteor, Spellblade's capstone is a sword spin, Stormcaller's a lightning storm, and Starcaller (the perfect fit) is locked past the level cap; the Warlock's only big area is the single Dark Star, and a rift torn in the sky fits its "gates you pay for". Level: 7, an ordinary pick (it was first a third level-10 capstone; moved the same day so it can be used now — a Warlock needs Mage 3, so under the level-10 cap a Warlock reaches class level 7). Numbers: 1.5 s cast, range 28 m, area 7 m, 14 stones 0.25 s apart from 0.3 s after the cast (3.5 s), each 1.4x spell power to everything within 3 m of its spot, knock 2 m + 0.6 s down, Burn 4 s; 26 mana, 28 s cooldown. A foe standing still catches ~3.5 stones (~4.9x): under the level-10 storms scaled to level 7 (Fire Storm 7.5x and Thunderstorm 8.4x × 7/10), tested, and a level-10 hero on the Warlock bot plan (Mage 3 + Warlock 7) can buy it (tested). Synergies: Dark Power +6% a rank, Shadow Nova +8% a rank. Card: "Calls 14 burning stones over 3.5s onto spots within 7 m … each deals … within 3 m of where it lands, marked on the ground 0.7s before". |
| server | `row.scatter` { radius, warn } (`js/rules/spells.js` SUPPORTED): the repeats land on their OWN spots. `spells.js scatterPlan(n, R, rng, edge)` picks them from the world rng — an even golden-angle spiral visited out of order, so stones hop round the circle. `combat.js`: a 'meteor' job emits `{ t: 'meteor', who, spell, at, r, land }` (the mark) and schedules the blast `warn` s later on that spot only. A dead caster's remaining stones never fall. Placed spells with repeats now send `r` / `sec` on their 'cast' so every client draws the caster's rank. |
| client | `spell-look.js`: a ground spell whose visual is an AREA visual is drawn with `kit.area` (cloud / rift + falling pieces) for the server's radius and seconds; `look.meteor(e)` = `handle.drop(spot, { warn, mark })`: a red circle fills on the spot for 0.7 s and the stone falls out of the rift to land as it fills (the hit is the server's own); `look.channelEnd(e)`. Sounds: `explosion.large` as a stone lands near you. Camera shake respects Settings → Camera shake AND the device's reduce-motion setting. Aiming shows the usual aim circle (rule 39). Icons: Blizzard the frost-shard glyph, Meteor Storm the painted meteor glyph on the Warlock's plate. |
| tests | `tests/rules/storm-spells.test.mjs` (9): Blizzard's data + card, 8 pulses 0.5 s apart inside 7 m and none outside, Chill, `r`/`sec` on the cast, rank II 9 m; Meteor Storm at level 7, reachable by a real level-10 hero, balance vs the other storms per level, scatterPlan (inside, every quarter, same seed = same spots, stones hop about), 14 marks 0.25 s apart, each blast 0.7 s after its mark and only near its spot, 30 s cooldown, a new seed moves the stones, a fallen caster stops the rest, the card. Browser: `node prototypes/oathwild/tests/ui/storm-shots.mjs [--phone]` (world server on :8661, dev build; dev-only `devSpells` learns the two): both cast through the server with the real keys / bar buttons, pictures mid-storm from the game camera, 4 storms at once timed → `shots/storms/` (`<desktop|phone>-blizzard-1/2.png`, `-meteor_storm-1/2.png`, `-perf.json`). Result 2026-12-04: 0 page errors on both; Blizzard 32 hits on 5 dummies (8 pulses × 4 in the circle); Meteor Storm 14 marks, 11–12 hits on desktop. **Frame time, 4 storms at once** (2 Blizzards + 2 Meteor Storms, peak ~2,170 pieces of 9,000 / 6,000, ~55 spell draws, 0 pooled items taken over, 0 births refused): phone-sized page (390×844, Low) 16.7 ms before → 16.7 ms during (p95 18.0 → 18.3; it stays on the 60 fps frame); desktop 1366×860 High 22.7 → 23.2 ms avg in a quiet run, 28.9 → 31.4 ms (p95 34 → 43) in a run while other jobs loaded the PC. This PC's RTX GPU, not a real phone. |

## Spell sounds and the kit's looks (K10, 2026-12-04 — owner: "yes but use Oathwild spells, not Wyrmroad")

| Part | What it is |
|---|---|
| visuals in the kit | `data/spell-visuals.json` keeps only the mapping (`spells`, `fallback`, `"kitVisuals": true`); the visuals are the Spell Kit's `avatar-3d/spellkit/data/visuals.json` and the kit merges them in when it loads (`render/fx.js` unchanged). Mapping written by `avatar-3d/spellkit/tools/map-spells.mjs`. |
| the whole catalogue as recipes | `avatar-3d/spellkit/data/oathwild-catalogue.json`: all 221 spells as look recipes (delivery, true size, wind-up, look, icon glyph, sounds, who teaches it) for other games; browsable by element in the Recipe Range. Re-run `node avatar-3d/spellkit/tools/oathwild-catalogue.mjs` after changing spells or their looks. |
| own sounds | `js/client/play/spell-sounds.js` reads each spell's cues from that catalogue; `screens/play.js` plays the wind-up on the key press, the cast on the server's 'cast', the travel on a spell's bolt or a Meteor Storm stone, the impact on my hits (crits keep their own), a linger when a zone lands near me. Before it loads, the old generic cues. 86 different sets: Blizzard `ice.form` / `spell.ice.launch` / `ice.crack`, Meteor Storm `meteor.fall` / `explosion.large`, Thunderstorm `thunder`, Cleave `melee.swing` / `melee.hit`, heals `heal`… |
| area + emitter looks | `render/spell-look.js`: Thunderstorm, Lightning Storm, Storm Volley, Great Storm, Fire Storm, Ice Storm, Plague Cloud, Curse Cloud, Holy Ground, Flame Pillar, Volcano (+ Blizzard, Meteor Storm) are drawn with `kit.area` — a one-blow spell (Flame Pillar, Volcano) shows the look's warning circle for its own delay and strikes when the server does; a zone (Holy Ground) lasts the zone's seconds. Static Field = the kit's `storm_totem` emitter for its zone's seconds, zapping the nearest foes (`unitsNear`). The damage stays the server's. |
| tests | `tests/world/spell-sounds.test.mjs` (3): every spell's cues are real Sound Lab ids and the catalogue's, 25+ different impacts, the generic fallback; `spell-look` / `swings` tests read the kit's visuals + the mapping. Browser: `tests/ui/storm-shots.mjs` also casts Thunderstorm and checks the cues the game played. |

## Music (K6, 2026-12-04 — Sound Lab's music layer)

| Part | What it does |
|---|---|
| engine | `sfx/js/music.js` (Sound Lab; README "Music"): moods cross-fade on the playing track's beat / bar, stingers over a ducked bed, ducking, streamed MP3s, starts on the first tap. Set `medieval` — every track CC0 (RandomMind's medieval series, cynicmusic, yd, mintodog); credited in the Credits window (`shared/credits.json` Music group). |
| driver | `js/client/play/music.js` (`installMusic(app)` from `main.js`; `app.music`): reads the page every 0.5 s — menu screens → menu; `W.dungeon` → dungeon; in a town (the town-ambience test) → town; else (and the arena) → explore; `view.night` ≥ 0.6 → night (**no night clock yet**, so this waits for one); my unit's server fight flag (UF.fight) → combat, held 6 s after it drops; a boss / champion alive within 45 m in a fight → boss. A talk window ducks the music. |
| stingers | Level up (replaces the level-up sound effect), quest done (over its bell, also a chapter opening), a boss you beat (seen under 30% health then gone), defeat when you go down. |
| settings | Settings → Sound → **Music** on/off + **Music volume** (`musicOn`, `musicVolume` 0.6 by default), live. |
| tests | `sfx/tests/music.test.js` (engine state machine, fades, ducking, data), `sfx/tests/music.spec.js` (review page), `tests/ui/music-check.mjs [--phone]` (silent until the tap, menu tune, world music, combat on a fight, frame cost, 0 errors). |

## UI Kit (K3, 2026-12-04)

Oathwild's windows, toasts, controller menus, touch stick and buttons, key bindings + Settings → Controls, and Report a bug run on the playground's shared UI Kit (`uikit/`, README there). `js/client/ui/kit.js` is now a small adapter (`createWindows({ classes: CLASSES.oathwild })`, so every window keeps its `.ow-*` look and every `win-*.js` imports the same names); `input/padnav.js` is gone (`main.js` uses the kit's `createPadNav`); `input/bindings.js` keeps the action table and LB/RB chords. Nothing looks different; two bug fixes came with it: the tap that opens a window can no longer land on its backdrop and close it (lessons rule 86), and any `data-close` button inside a window closes it. Checks: `tests/ui/uikit-check.mjs [--phone]` (Controls rebinding by key and controller, Report a bug payload, the opening tap keeps the ☰ menu open, the bag focus), `tests/ui/controls.mjs` (keys, mouse, mocked controller in menus), `window-scroll.mjs`, `smoke.mjs` desktop + `--phone`, `phone-slots.mjs`, `tap-interact.mjs`.

## Reports 2026-12-04 (#238 #240 #241 #242 #257)

| Report | Fix |
|---|---|
| #238 an off-hand wand doesn't shoot | `sheet.offCaster` = the off-hand wand's own plan (`casters.js attackPlan`); `combat.js offWand` fires it 0.15 s after each main-hand attack (magic weapon or weapon swing) for the off hand's share (60%) through `casterAttack(…, { plan, echo })`; the 'attack' event says `off: 1` so the shot leaves the LEFT hand (`caster-fx.js`) without replaying the main hand's clip. A tome / orb / focus in the off hand stays a rider. The wand's card: "In the off hand: fires its … right after each of your attacks, for … damage (60% of its own)". |
| #242 Lightning Strike: instant, then strike after 0.25 s | `tools/trees/mage.mjs`: no `cast` (instant), `delay` 0.25; losing the 1 s cast's x2 is half paid back (mult 2.1 → 2.8). Card: "Instant, lands after 0.25s". The casting tests that used it as their wind-up example now use Fireball. |
| #257 Fireball's reach follows the camera pitch | `js/client/play/reach.js` (pure): `pitchReach` = 30 m looking about level → 14 m looking fully down; `reachAt` pushes the crosshair's ground point out along the aim to at least that, never past the spell's range (the server clamps the same). A foe under the crosshair is still hit where it stands. Only exploding balls (Fireball). |
| #241 a wand-training talent when the class already trains wands | `talents.js talentRefusal`: a training talent whose every training you already have from a LASTING source (class, another talent — never a worn item) stays shut: "You can already use Wands (from Wand Training (Mage 1))." The talent window shows it greyed with that line; bots skip it. |
| #240 rings rolled "enhanced armour %" | `gear-power.js empower`: an item with no damage, armour, block or barrier of its own rolls no enhanced share; `describe.js` never prints the line for such an item (old saved rings keep a silent roll). |

Tests: `tests/rules/reports-dec04.test.mjs` (6). Whole rules folder 385/385; world + net 262/264 — the 2 failures are the fields / roads checks (`tests/world/fields-roads.test.mjs`, #255), in another helper's work in progress, not these changes.

## Feedback fixes 2026-12-04 (owner reports #239 #243-#256 #261/#245 lag, #262)

- **Shaders before the first frame (lag #245 9.1 s arena → town, #261 3-8 s standing in town):** `shared/shader-warm.js` `warmShaders(renderer, obj, { camera, scene, into })` builds a material's program in the form the frame really draws it — into the post effects' render target (no tone mapping) when there is one, else for the screen — plus its shadow-pass depth form, and waits (KHR_parallel_shader_compile, capped). `render/view.js` `view.warm(obj = scene)`; `place.js preparePlace(app, waits)` runs it for the whole scene behind the loading screen once a place's world, kit props and ambient birds are in (play.js, every place, the first one too). Monsters, townsfolk and heroes (`actors.js warmed`, my own body too), the spell kit (`fx.js`, play.js — the kit's own `warm()` compiled the whole scene for the screen in one frame), dungeons and the graveyard use it. Before, every warm-up compiled the SCREEN form while the frame draws into the post target, so the real frame built a second program anyway.
- **Kits read at boot:** `main.js` imports the Biome Kit and Fauna Kit modules while the title shows (the Biome Kit's data used to arrive mid-play, a 1.3 s stop).
- **Bodies in slices:** Tabard `createTabard({ pace })` awaits `pace()` between its heavy steps; `actors.js` builds one townsperson / hero at a time, each starting on a fresh frame with `pace` = next frame (my own body skips the line). Townsfolk share composed body and face textures already (Tabard TEXTURE_SHARING, on by default).
- **Measured:** `tests/ui/lag-places.mjs` (own world server 8677; world → arena → a fresh page IN the arena → Larkford for the first time + 60 s idle → the market crowd; frames over 100 / 250 ms, worst, programs built after the place showed, the lag meter's stall rows; `--base`/`--label` for before / after) → `shots/lag/places-*.json`.
- **Shop (#243, #244):** `shared/dialog.js askCheck` handed the caller a bare `true`, so "Sell it" after the question did nothing (the shop read `.ok`). Sort chips (newest, rarity, price, kind, name; remembered) and "Sell all common / magic / rare" (`js/game/shop-sort.js`; upgrades and rare finds stay; server `sell` with `items`, one line for the lot, all under "Sold this visit").
- **Chests (#253):** an emptied chest is not drawn and offers nothing until it fills again (`js/rules/loot.js chestsGone`: within 95 m and not listed by the server = empty for me; further off keeps what was known). The refill-minutes line is gone.
- **Fields off the roads (#255, also #125 / #179):** three fields ran 2-3 m onto lark_west, lark_ring_sw and north_track; `data/map.json` fields moved / narrowed, `tests/world/fields-roads.test.mjs` checks every field's whole area 2.5 m clear of every road (and proves it catches the old data).
- **Town pieces (House Kit):** fences are solid (`housekit/js/layout.js fenceBox`, used by `js/world/town.js` for every yard, front-yard and farm fence; hand-placed fence bays `box`, lamp posts `solid`, `js/game/ground.js`), street lamps are solid (House Kit collider), farm fences end at the gate posts (`planFarm`: whole bays up to the gate, never skipped; #256), a house's balcony door only on the first floor (`describe.js`; #251 a top-floor door to nowhere), the anvil is the House Kit's trade anvil (#250), the village banner's tail hangs from the cloth (#249). Tests `tests/world/colliders.test.mjs`, `housekit/tests/describe.test.mjs` #251.
- **Places and quests:** the Weapons Master's training yard ~15 m off Well Lane (#252); the Silent Bell's bell hangs by Lark Bridge and the Fisher there offers the quest and takes the hand-in (#246/#248: the River Road's edge has someone to ask — `tests/world/story-guide.test.mjs`); after an arena match heroes come out beside the Arena Master (#239, `server/arena.js backToCourt`).
- **Birds (#262):** `render/ambient.js` flies the Fauna Kit's crows (circling 24-40 m up) and songbirds (swooping, landing near you) — one instanced draw a flock, Low: crows only at half count; their areas follow you.
- **Checks:** `tests/ui/fixes-1204.mjs` (own world server 8687; desktop + phone: the shop, sell-ask, sell all, the emptied chest, birds, #247 shake probe after the arena, pictures → `shots/fixes-1204/`).

## Hero moves (2026-12-03, Tabard's extra clips)

- **What:** heroes (not townsfolk) get Tabard's extra clips (`avatar-3d/tabard/js/anims-extra.js`, wired in `js/client/render/hero-anims.js`). Attacks follow the held weapon's kind (`js/game/hero-clips.js` CHAINS): sword slash -> backhand -> overhead, axe / mace chop -> hack -> smash, dagger stab / flurry, spear thrust / sweep, great weapon two-hand / overhead / sweep, two blades (the hero's own off-hand weapon, Tabard `off:<id>` since P1; the main weapon mirrored only when Tabard has no item for it) dualR / dualL / crossSlash, crossbow shot, the side-on bow started near full draw (`BOW_FROM`: it looses 0.12 s after the server's shot). Spells: a wand flick, staff / orb / tome casts, the weapon's heavy blow, spins (`styleFor`). The new run at ground speed / its planned speed (feet planted); the new walk the same (P1), a jog above ~2.5 m/s. Two staggers in turn, a shield block. A downed hero falls (`fall`) and gets back up when revived (`standUp`). Riding: `ride` / `rideGallop`, the seat measured in that pose. Emotes: `js/game/emotes.js` (15), the Emotes window (`js/client/ui/win-emotes.js`, G or the ☰ menu); the server relays act `emote` as `{ t: 'emote', who, e }` (known ids only, one a second, not while down or riding) — the only new message. My own cape on Tabard's fine cloth grid, everyone else's on the crowd grid.
- **Timing + trails:** each clip's blow moment and stroke path come from `avatar-3d/tabard/data/anims/strokes.json` (`tools/anim-strokes.mjs` there); `render/swings.js` speeds the clip so the blow meets the server's `hitIn` and draws the kind's trail along that clip's own stroke.
- **Cost:** clip data per kind used (the bare-hands kit clip by clip); a clip is built once per body + held items and shared by every hero (29 builds, 115 shared, 0.26 s in all for 12 heroes, one per frame ahead of use). Frame time with 12 more heroes running + swinging (desktop, `tests/ui/hero-anims-look.mjs`): their update 1.1 ms a frame vs 1.8 ms on the library clips; frame 16.7 / p95 18.3 ms vs 16.7 / 18.2.
- **Tests:** `tests/rules/hero-clips.test.mjs`, `tests/net/emote.test.mjs`; browser `tests/ui/hero-anims-look.mjs` (desktop + phone: run, a real swing, 8 weapon kinds, a staff cast, the wave from the Emotes window, riding on the saddle; 0 errors; `shots/hero-anims/`).
- **Weak:** trails follow the man's measured stroke (a woman's arc is a little shorter); a few chain clips still put the blade 8-15 cm into the body (Tabard F1 note); townsfolk keep the library clips.

## Named armour sets from level 5 (2026-12-03, Tabard F9)

- **What:** the Tabard armour pilot's four sets as gear — Bellflower (cloth), Nightjar (leather), Stonereach (mail), Highmoor (plate), each a headpiece, chest, gloves, legs and boots. `data/armour-sets.json` holds the 20 bases (laid over Emberveil's armour bases in memory, `js/rules/engine.js`), their stats (the plain piece of the same kind + about a fifth more armour) and the Tabard pieces each wears.
- **Where they come from:** `loot-tables.json kinds.armour` (drops and every armour shop); below item level 5 a set piece is made as the plain piece of its kind (`power.armourFromLevel`), so monsters from level 4-5 up drop them and the Arena Smith (hero-level stock) sells them from level 5. They ask for level 5 (`proficiency.js levelGate` reads the base's `minLevel`) and the usual training.
- **Look:** `js/game/gear.js tabardItems` — the chest brings the set's shoulder guards and belt, the gloves its bracers (Oathwild has no slots for those; Tabard `preset.js SLOT_FOLD`). The old outfits stay the look of plain gear. Item pictures: the plain piece's picture for now (`icon` in the data; `js/client/ui/icons.js`) — painted set icons are not made yet. A quiver beside a bow is now drawn on the back (Tabard's Fletcher's Quiver; at the hip while the bow is put away).
- **Checks:** `tests/rules/armour-sets.test.mjs` (data, level gate, drops / shops only from 5, the look); browser `tests/ui/armour-sets-look.mjs` (page server 8401; starts its own world server on 8669): two level-7 heroes equip the sets from the bag on desktop and phone, every Tabard piece drawn, the quiver stays on the back through a bow shot → `shots/armour-sets/`.

## Saved look + riding (2026-12-03, Tabard helper)

- **Saved look**: every new hero keeps a Tabard look preset (`char.preset`, `js/game/tabard-look.js`; server `protocol.js cleanPreset`, 4 KB cap, shape only). The creator's **My saved look** loads the traveller the Tabard dressing room or Wyrmroad left (localStorage `tabard.look`): body, face, hair, name, banner; a new hero hands its looks back. The banner rides in `char.look` as its short code and shows on heroes in the world. Heroes from before have no preset: `charPreset` rebuilds one from their look. Not done: changing an existing hero's look or banner (no screen for it yet). Tests `tests/net/look-preset.test.mjs`.
- **Helmet / cape / face cover (Tabard F12, 2026-12-03)**: Settings → Game → *<hero>'s look* (in a world): Show helmet, Show cape, Face cover open (only while the helmet shows). act `display` → server `char.look` (`showHelm` / `showCape` / `faceOpen`, only non-defaults kept: `protocol.js cleanLook`) and `char.preset` (Tabard preset v3); the unit info resends the look so everyone near redraws it; `render/actors.js` switches it live with `setDisplay` (no repaint). Tests `tests/net/display.test.mjs`.
- **The wardrobe (Tabard P2a, 2026-12-04)**: `js/client/ui/win-wardrobe.js` — ☰ Menu → *Change your look* (in a world) and the Innkeeper's service `mirror` (data/npcs.json; server `openService` → win `wardrobe`). Tabs Body / Face / Hair (the creator's `lookRows` / `lookRowHtml` and its 3D stage `createPreview`, which now also shows the display toggles), Banner (from your name, random, pattern, field colours, emblem + colour, border, outline on cloth, shows on shield / cape / tabard / chest — Tabard `banner.js`), Helmet and cape. The hero wears their real gear (the armour stays as equipped). Save → act `wardrobe` { look, preset } → server `char.look` (cleanLook; a woman never keeps a beard) + `char.preset` (cleanPreset; no preset sent = dropped, rebuilt from the look); the unit info resends the look and `render/actors.js` rebuilds the body when the build changes. Closing with unsaved changes asks first. The traveller (Tabard dressing room) gets the new look too. Tests `tests/net/wardrobe.test.mjs`; browser check `tests/ui/wardrobe.mjs` (desktop + phone, 0 errors; shots/wardrobe/).
- **Riders sit in the saddle**: `render/actors.js setMounted` uses the Fauna Kit's `attachRider` on the horse's `spine_2` (was a fixed spot ~0.7 m too high). Still the chair-sitting clip (legs forward, no straddle) until Tabard has a riding clip. Browser check `tests/ui/ride-look.mjs` (needs the page server on 8401; starts its own world server on 8661) → `shots/ride/`.

## Scenery from the kits, not fal.ai (2026-11-30 — owner: "Basically all the scenery by Fal.ai is unusable and really bad. Let's make a rule that Fal.ai only used for characters going forward … Everything else should not be used in games and should be flagged as deprecated.")

| What | Where |
|---|---|
| Only six fal scenery models are still loaded: `chest-common`, `chest-rare`, `chest-epic` (OK — need improvement), `loot-sack`, `stolen-goods` (OK), `shrine-respawn` (OK, not very good) | `data/art.json` status "ready" |
| Every other fal prop the world places is status "kit" (same id, same `size` = the fal model's measured size, so ground wear, crops, the scatter keep-out and placements did not move; server colliders are the placements' own `r`, unchanged) | `data/art.json` (generated by `avatar-3d/fal/tools/oathwild-art.mjs`) |
| Shared-kit pieces (`textured: true`): House Kit props on its painted atlas — barrel, cart, lamp-post (lantern), fish rack, rowboat (boat on trestles), fence-rail (wood fence bay); Oathwild pieces made of House Kit parts — weapon rack, sack pile; Biome Kit carved stone — gravestones a/b/c, ruin wall, ruin pillar, standing stone, road marker, rubble | `js/client/render/shared-props.js` (pure: SHARED, fitting, PLACED_IN_CODE, TOWN_ART) + `shared-props-draw.js` (one House Kit mesh per tile; Biome Kit buildProps per tile) |
| The rest (camp gear, banners, totems, cage, barricade, junk, anvil, wheelbarrow, scarecrow, wanted board, waystone, druid stone/altar, seal stones, sarcophagus, ruin arch, statue, hag hut, lookout, pumpkins, spirit pool…) are kit-props.js builders, now drawn with painted pictures (wood grain on browns, rock on greys, a weave on cloth) by kit-draw.js | `js/client/render/kit-props.js`, `kit-draw.js` |
| Not placed anywhere → status "deprecated", never loaded: cottage-thatch/stone/log, inn, smithy, watermill, watchtower, well, palisade-gate, market-stall (towns draw these with the House Kit) | `data/art.json` |
| Tests: every placed id resolves to a kit builder, a shared kit or a kept fal file; no deprecated fal GLB is loaded; shared pieces fit their ground and use House Kit atlas looks | `tests/world/kit-props.test.mjs` |
| Gallery: `tools/kit-gallery.html` (`?only=shared` for the shared-kit pieces) | |

Not done: the Biome Kit's ruined arch has its arch stones floating in the air, so `ruin-arch` stays on the kit-props builder (a Biome Kit fix, not made here). The chest needs improvement (owner) — not started.

## Chapters and the world map (2026-11-30 — owner: "Oathwild starting out is confusing. There too many places to go. Please make it more linear, besides the arena bit … one clear way forward, and everything else off limits basically. Like nwn2. Can we have a region map too. Stylized as always, nothing placeholder or mvp")

| What | Where |
|---|---|
| The Vale's seven chapters (Larkford → the River Road → the Ford → the Old Hill → the Thornmere Gate → Thornmere → the Barrow Downs), each a set of map.json `areas`, opened by the main quest that leads into it; the road to Ashfield waits for the Barrow King; the Arena gate is always open | `data/chapters.json` |
| Pure rules: which chapter a spot is in (inside an OPEN area's circle = open; else the area it is deepest in / nearest to), the open set, the current / next chapter, closed travel points | `js/world/chapters.js` |
| The server turns a hero back at a closed edge (a line saying what opens it, at most every 5 s); one found inside closed land goes to the spawn; a closed travel point refuses | `server/world.js` (step, 'goto') |
| The browser stops at the same edge (the predictor's `settle` wraps the lock: no rubber band); a misty veil stands along every closed edge (one mesh, rebuilt when a chapter opens) | `js/client/screens/play.js`, `render/chapter-veil.js` |
| A chapter's title card on arrival and when a new one opens (numeral, title, line, levels, the next step) | `ui/chapter-card.js`, `css/hud.css` `.ow-chap` |
| Side quests wait for their chapter (`requires`: the Miller's Sacks, the Runaway Mare, Wanted: Rook Varrow, Trouble on the Ford Road → the Silent Bell; Goblin Trouble → the Ford Road) | `data/quests.json` |
| Map → **World**: the Vale and Ashfield painted from their terrain on one parchment, chapter seals I-IX on a red-ink route, the East Road, the Catacombs, the Grand Arena, closed land under fog, you are here; the chapter list with what opens each and "your way forward" | `ui/map-world.js` |
| Map → **This region**: painted as an inked map (watercolour biomes, light on the hills, ink water and roads, tree and peak stamps, towns as roofs, closed chapters hatched behind a dotted red edge, wax seals) | `ui/map-paint.js` |

Test: `tests/world/chapters.test.mjs` — the data hangs together, a new world's open land, each main quest opens the next stretch, and **no quest sends you into closed land** (every target is open once the quest can be taken).

## Trees and foliage (Tree Kit round 3, 2026-11-30 — owner: "Add the new tree system to oathwild and redecorate. Add more trees than before to the main village and arena and other zones … a grass/foliage density option")

The trees are the Tree Kit's (`treekit/`, its README "Round 3"): own leaves per species, forked crowns, pointed
conifers, the whole tree swaying, snow, falling leaves. In the game:

| What | Where |
|---|---|
| 23 new tree kinds + 13 understory kinds (maple, beech, silver birch, aspen, poplar, gnarled oak, autumn maple, blossom, fir, larch, cedar, dead snag, swamp cypress, yew, apple / pear / cherry / plum, yard fruit trees, small blossom, elder oak; rose, lilac, hydrangea, elderflower, holly, boxwood, heather, gorse, rhododendron, juniper, berry bush, fern clump, birch sapling) — sizes and MEASURED colliders | `treekit/data/species.json` "oathwild" |
| Each region its own mix; Ashfield's trees (it had none outside marsh and shore); woods ~33 % denser (`TREE_STEP` 11 → 9.5 m: the Vale 1,828 → 2,430 trees, the Arena valley 459 → 646); landmark trees named by the map (`"tree": "elder-oak"` on the Hartwood: 58 m) | `js/world/scatter.js`, `data/map.json` places |
| Town trees: more (Larkford 25), more kinds (blossom, fruit, maple, beech), small trees on the squares, a fruit tree in back yards whose crown clears the house, flowering bushes in yard corners (`P.shrubs`, drawn with the understory) | `js/world/town.js` 4b-4c |
| Meadow bushes of several kinds (by spot); leaf litter under some broadleaf trees; leaves falling from the trees near you (one draw call) | `js/client/render/world.js`, `render/trees.js` |
| Snow settles on the trees while it snows (the weather's snow → `wind.setFromWeather({ snow })`) | `js/client/render/weather.js` |
| **Settings → Graphics → Grass and foliage**: Sparse 0.5 · Normal 1 · Dense 1.3 · Lush 1.6 — grass density and reach, bushes and saplings, leaf litter, falling leaves; the world redraws in place | `js/client/ui/win-settings.js` `FOLIAGE`, `screens/play.js` 'foliage' |

**Small trees** (fruit, blossom, yew, yard trees — `small: true` in the kit's oathwild block) are the one exception to
lessons rule 74's 18 m: at least 6 m tall, lowest leaves above head height (the near-camera fade does the rest);
`tests/world/town.test.mjs` and `textured.test.mjs` hold both classes.

## Classes: ranked passives and synergies (2026-11-29 — owner: "add synergies and passives to the class system, and passive points, like Diablo 2's skill tree. I have so many points remaining but it isn't worth spending them")

Calls: `docs/BRAINSTORM-2026-11-29-depth.md` row D8. A live level-6 hero had 9 class points left with only trainings and +25% masteries to buy.

| Part | What it is |
|---|---|
| free trainings | `tools/build-trees.mjs` marks every `prof` node `free`: it unlocks at its level (grantFree), no point. The card says "Unlocks at Warrior level 4", the tile "Unlocks at level 4". |
| ranked passives | `ranked(id, name, level, perRank, { max })` in `tools/trees/_dsl.mjs` → a passive node with `maxRank` (2-5) and `mods` PER RANK. Rank r opens at class level `level + r - 1` (`classes.js rankCapAt`, Diablo 2's one rank a level). `passiveMods` multiplies by the rank. The old big passives became 5-rank ones at about a quarter a rank (+25% → +6%, crit chance +4%, crit damage +12%); masteries +6% a rank. One-rank `passive()` stays for switches and trade-offs (Walking Cast I-III, Glass Cannon, Fire Heart). Two new ranked passives per class at level 1 (and one at level 2 where a row was thin). |
| synergies | A spell node's `synergy: { nodeId: pct }`: +pct% per point in each node (a passive's ranks, or how many of a spell's I / II / III nodes are owned). Written on the spell row in a tree file (`synergy: {...}`, `{}` = none) or, if missing, the default from build-trees: the class's ranked passive of its element / kind opened closest below it (+6% a point) and the nearest other spell of its element (+8% a point). Only spells whose power is read get them (damage, heals, zones, summons — not shapes or plain buffs). `classes.js synergyOf` → `castRow` multiplies `classPower` (and `petPower` for summons); the card's "Synergy" block (`describe.js` → `tip.js .tt-syn`) lists each part, its share a point, the points in it and the total now. |
| one free respec | `classes.js TREE_VERSION` (2); a saved hero with no / an older `char.treeVer` gets every bought node back once on join (`cleanNodes`), the bar keeps what is still known, and `char.respecNotice` = { points } shows a message on top of Classes and Talents until "Got it" (act `notice-seen`, `seeRespecNotice`). New heroes are made with `treeVer` (levels.js blankCharacter). |
| bots | `suggestSpend` raises damage passives before safe ones. Every bot build spends every point at every level 1-10 (scratch power probe). |
| attack speed fix | Farhold's `swingTiming(item, step, hasteK)` takes a TIME factor; combat.js passed `1 + haste%`, so every attack-speed bonus (passives, gear, weapon kinds, songs) made weapon and bow swings slower (16 → 12 swings in 12 s at +30%). Now `1 / haste`. Found by the passive reader test. |

Numbers (bot builds, damage a second on a still dummy, levels 1-10; before → after, both runs on the same day's code): warrior 27/99/295/868 → 30/94/288/929 (lv 1/4/6/10), mage 57/102/138/193 → 60/110/156/231, paladin 27/93/283/580 → 30/87/274/510, stormcaller 57/115/168/327 → 60/133/198/411; no level jumps more than before; 0 points unspent at every level for every bot. `tools/sim-fights.mjs` lv 3-5 1v1 / 1v2 all classes: same win rates within a kind or two, times within about a second. `tools/sim-arena.mjs` b1-b5 solo at 50% rolls: 100/100/75/88/100% → 100/100/88/75/100% (the rogue / bard wave-5 losses move between b3 and b4). Note: `sim-fights --levels 6` finds no level-6 monster kinds (a region data question, not D8).

Tests: `tests/rules/trees.test.mjs` (trainings free, ranked passives at level 1, room for every point at every class level, 1-2 synergies on every spell that hits or heals and none on the rest, top-rank 20%+), `tests/rules/classes.test.mjs` (ranks and the rank gate, free trainings, the one-time respec and its message, synergies read on the card AND dealt in the sim — Ice Spikes with one point in Frost Nova hits 8% harder, two Frost Study ranks add 12% more; a summon's synergy reaches the imp), `tests/rules/passive-readers.test.mjs` (every passive of every offered tree, at its top rank, MOVES a number the world sim works out — swing damage, a spell's hit, a blow taken, a cooldown, a walk, a heal, the imp — with and without it). Real page: `flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/classes-look.mjs` (360 px phone + desktop: ranks 2/5 and pips, Raise spends a point a rank on the server, "Unlocks at level 4", the Synergy block, the respec message on Classes and Talents) → `test-results/oathwild-classes-*.png`.

## Casting (2026-11-29 — owner: "everything is basically instant cast … for casters there needs to be more channeling, more cast times, more delays"; "I enjoy games that let you move around (at a penalty) while channeling/casting though it should only be possible via unlocks")

Calls: `docs/BRAINSTORM-2026-11-29-depth.md` rows D3 / D4.

| Part | What it is |
|---|---|
| spell data | `cast` (seconds of wind-up) and `channel: true` on a row, written in `tools/trees/<class>.mjs` (built into `data/spells.json` by `tools/build-trees.mjs`; never edit the built file). Small spells 0.4-0.8 s (Fireball 0.8, Ice Spikes 0.6, Thorn Blast 0.4, Tornado 0.8), mid 0.8-1.2 s (Lightning Strike, summons 1.2), big 1.5-2 s (Meteor 2, Judgement 2, Inferno 1.8). Instant: every weapon / melee ability, leaps, charges, Teleport, shapes, buffs, and the round-you panic blasts (Frost Nova, Holy Nova, Thunderclap, Fire Nova, Shock Nova, Bone Nova, Shadow Nova, Arcane Blast, Sound Blast, Grasping Roots). Channelled: Chain Lightning (3 pulses / 0.4 s), Drain Life (4 / 0.4 s), Blizzard (0.5 s wind-up, then its 8 pulses), the cleric's Heal (heal over time, 4 / 0.5 s). |
| `data/combat.json` `casting` | `pushbackSeconds` 0.2 (a blow during a wind-up), `pushbackMaxSeconds` 0.8 a cast, `moveCap` 90 (% speed), `powerPerSecond` 1 (a spell hits / heals × (1 + 1 × its base cast time): Fireball ×1.8, Meteor ×3 — the price of standing still; cast speed shortens the wait and keeps the power). |
| `js/rules/casting.js` | The ONE set of formulas: `castSeconds` / `castSteps` (after gear cast speed), `channelSeconds` / `channelSteps`, `castPowerOf` (spells.js `spellRow` puts it on the row as `castPower`; combat.js `spellMultiplier` and `healUnit` read it), `castMoveShare`, `pushSteps`. |
| `js/rules/combat.js` | `u.casting` = a wind-up (`startCastWindup`, counted down in `stepCasting`, goes off with `castSpell(…, { wound })` where you aim NOW; mana and cooldown paid only then), `u.channel` = a channel (`startChannel`; its pulses are the row's repeats scheduled with the channel's id, so `stopCasting` drops the rest; a channelled beam turns with your aim; a heal over time pulses `type: 'heal'`). Moving stops both unless `castMoveShare` > 0 (then you walk at that share); a dodge, a stagger, knockdown, sleep, fear or silence, a knock, being downed, a leap, or another spell stops them; no weapon swing meanwhile; a blow from a foe pushes a wind-up back (`pushBack`). A wind-up leaves no D2 slow after it (it already held you); instant spells still slow. Events `castStart`, `castPush`, `castEnd {why}`, `channel`, `channelEnd {why}`. |
| D4 unlocks | **Walking Cast** passives (`castMovePct`, sheet `castMovePct`): 50% on Mage (lv 3), Pyromancer (4), Stormcaller (3), Warlock (3), Necromancer (4), Cleric (4), Shaman (5), Druid (5); rank II +20% (Mage 6, Pyromancer 7, Stormcaller 6, Warlock 6, Necromancer 7, Cleric 8, Shaman 8); rank III +20% (Mage 9) — each needs the one before; placed last in its level so the bots' spend order is unchanged. Gear: **"of the Wanderer"** (`data/affixes.json` row `wanderer`, stat `castMove`, staves / wands / boots / necklaces, 20-30% at item level 1 → 30-45% at 10) adds to it; the total is capped at `moveCap`. Tooltips: the spell card's Cast row ("0.8s cast, moving stops it" / "…, you walk at 50% speed while casting"), the passive and the affix lines say the share. |
| server / browser | Snapshot `cs` (wind-up steps left, pushback included), `cn` (the channel after it), `ct`, `cc` (channel steps left); unit flag `UF.casting`. `js/client/play/predict.js` runs the same steps (held at the move, stopped by a move or a dodge, counted down after it, the press, no swing while casting) and `syncAct(…, { cs, cc, cn })` replays from the server's numbers. play.js sends the press plan (`castSteps` / `channelSteps` from my sheet) and my `castMoveShare`. The cast bar (`hud.castBar`, `.hud-cast`) is the first row of `.hud-bottom`, just over the action bar: gold filling for a wind-up, pale blue draining for a channel, name left, seconds right. Channelled spells are ordinary taps / placed spells now (the old held-button channel is gone). |
| bots | `hero-ai.js botInput`: stands still while its cast runs (walks on with Walking Cast); starts a wind-up over 0.8 s or a channel only when no melee foe reaches it first (heals are cast anyway). Champions (arena): a spell with a cast time spends part of the 0.7 s tell winding up; the mark covers both. Monster casters are D9's (they have their own interruptible bolts). |

Tests: `tests/rules/casting.test.mjs` (data by size, knobs move the formulas, wind-up timing and payment, cast speed, pushback and its cap, move / dodge / silence stop it, Walking Cast I/II/III = 50/70/90% walking with the cast going on, the Wanderer affix on the sheet and its line, channels pulse / stop / follow the aim / heal over time, castPower in the numbers and the card, prediction = server step for step without and with Walking Cast and with pushback, a bot caster never walks out of its own cast), `tests/net/casting.test.mjs` (castStart, `cs` counting down, `UF.casting`, the cast, walking stops it with nothing paid — through the real server). Real page: `flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/cast-shots.mjs [--phone]` → `shots/casting/` (the cast bar half-way on desktop and a 360 px phone, then walking stops a cast).

Balance (`tools/sim-fights.mjs`, the 9 caster classes at levels 3-5 vs 1/2/3 same-level monsters, averaged; same tree before/after): fights won 91% → 94%, health left 77% → 75%, time to kill 6.1 s → 6.4 s (Mage 88/81 → 93/74, Cleric 97/74 → 97/83, Druid 99/91 → 97/85 (Grasping Roots made instant and Tornado 1.2 → 0.8 s: the roots are the druid's guard, landing them after the pack arrived cost it ~20 points of health), Bard 79/56 → 89/68, Shaman 91/70 → 92/65, Warlock 81/68 → 90/68, Pyromancer 92/82 → 95/82, Stormcaller 96/93 → 93/83, Necromancer 95/81 → 97/85; won/left). The old casters' quick kills were an instant burst of every spell in half a second — the thing the owner asked to end; the burst is now spread over a few seconds, paid back by `powerPerSecond`. Bots never buy Walking Cast (it sits last in its level), so these are the standing-still numbers. Arena (`tools/sim-arena.mjs` b1-b5): b1, b2, b5 100% either way; b3 solo 75/88% → 75/75% (bard and rogue lost either way), b4 solo 63/63% → 88/88%, b4 trio 88/100% → 100/100% (at 25/50% rolls); caster losses 6 → 2 (both bard).

## Enemies and penalties (2026-11-29 — owner: "I feel like I have mastered the game already but I have barely started … I want more advanced combat systems, more penalties")

Calls: `docs/BRAINSTORM-2026-11-29-depth.md` row D9. There were no potions before this round: the Healing Draught is new.

| Part | What it is |
|---|---|
| `js/rules/stamina.js` + `data/combat.json` `stamina` | A full bar is `dodgeCharges` (3) rolls whatever its size; spending pauses the refill `regenDelay` s; spent to empty = WINDED (no roll, no power attack) until full, which takes `refillSeconds` (6 s; the sheet's staminaRegen = max / refillSeconds, faster with stamina-regen gear). The ONE set of rules for combat.js stepPlayer and `predict.js` (refill, then the roll / power spend, the same steps); each snapshot sends `stm` = [value, pause steps, winded, max, rate] for the acked input and `syncStamina` replays since. `UF.winded`; the HUD bar has a notch per roll and turns red while winded. |
| `regen.inCombatHealth` | 0: no health back in a fight (mana still). Out of combat as before. `inCombat` now counts a fight at t = 0. |
| `combat.json potion` + combat.js `drinkPotion / potionRefusal / fillPotion` | The Healing Draught: `charges` sips of `heal` of max health, `cooldown` s between, one sip back every `refillSeconds` out of combat, full on join / respawn; not refilled in arena breathers; champions carry none. `BTN.potion` (512), key Q / pad L3 (`bindings.js potion`), the red flask left of the action bar (phones: above Attack, touch.js) with cooldown sweep + seconds + sips (`hud.js drawPotion`, snapshot `pt`). The hero bot drinks under 40%. |
| `data/foes.json` + `js/rules/foes.js` | Elites: Farhold's champion rank + 1-3 affixes (`fast`, `strong`, `fire` ring + death burst, `teleport`, `shielded` ward, `vampiric`), named by them ("Fast Vampiric Bristleback Boar"). Rolled for a roam pack's lead (`encounters.js spawnZone`) and a camp's first fighter (`spawnCamp`) by `elites.byRegion` chance; champion / rare spawn rows always roll; the Catacombs' `elite` pack leads are champions now (`dungeon/place.js`); arena brutes get 1 affix from level 3. Traits: `interrupt` (casters cast 0.8 s; a hero's blow or a stagger / knockdown / sleep cancels it, 1.5 s lockout, then 3 s it cannot be interrupted), `shield` (front ±60° takes 35% of physical blows; turns at 140°/s, so step round it; event `hit.shield`), `spacing` (backs off within 7 m for at most 1.6 s, then rests 5 s, never past 30 m from home). `foeLines` = the inspect lines with their numbers (target-frame chips from `unitInfo.ax / tr`). |
| `teach` | One lesson per region, gentlest first: Brightwater Vale's casters (interrupt), Thornmere's barrow skeletons (shield), Ashfield's skeleton archers (spacing), the Catacombs (elites 10%, 2-3 affixes). Goblin warriors hold a buckler but do not block (the Vale teaches interrupts). |
| client | `play.js`: "Interrupted", "Ward n", "Blocked" + a bright flash on the shield + the block sound, a Teleporting elite's blink, a Fire Enchanted elite's burning ring on the ground at its true radius, the death burst drawn as a hostile pool (full = it lands). Dev `devFoe { id, ax, still }`. |

The draught was tuned down (35% / 20 s / 3 sips → 25% / 30 s / 2 sips) after the first sim pass made 1v3 fights and arena Steel easier than before the round.
Tests: `tests/rules/penalties.test.mjs` (3 rolls then winded until full, power refused while winded, prediction = server step for step 3 snapshots late, no health in a fight + the knob is read, the draught's heal / cooldown / sips / refill, champions carry none), `tests/rules/foes.test.mjs` (data + lines, teach order, elite rolls, each affix in the sim, spacing budget, interrupt + grace + stagger, shield front / back / side / fire + its turn). Real page: `flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/foe-shots.mjs [--phone]` → `shots/foes/`.

## Kiting and marks (2026-11-29 — owner: "Kiting is very easy … hold backwards and keep swinging and you land 100% of the hits and the enemy can't land any … reduce those indicators to only what is significantly strong")

Calls: `docs/BRAINSTORM-2026-11-29-depth.md` rows D1, D2, D5.

| Part | What it is |
|---|---|
| `data/combat.json` `kite` + `js/rules/kite.js` | D2: every attack and every ability start slows you to `actSlow` (50%) for `actSlowSeconds` (0.5 s, whole 20 Hz steps); walking backwards is `backMult` (65%) of your speed (sideways full, blending between); a weapon swing lands only within `meleeFrontDegrees` (±70°) of where you aim; a monster's plain blow lunges up to `lungeMetres` (1.3 m) over its windup's last `lungeSeconds`, only to inside its own reach. Rules numbers, so here and not in `data/tuning.json` (the browser-only panel would split the server from the prediction). `kiteMoveMult` is the ONE formula for the sim and `js/client/play/predict.js`. |
| prediction | The browser runs the same slow: a held attack starts a predicted swing when the server's swing clock runs out; each snapshot sends `sw` (seconds to the next swing), `sl` (slow steps left) and `se` (the last swing's pace) for the acked input and `predict.js syncAct` replays the steps since. |
| `data/specials.json` + `js/rules/telegraphs.js` | D5: ordinary blows have no mark (`combat.json monsters.special.plainDamage` 0.85, `plainWindup` 0.3). 17 specials in five shapes — cone (cleave, maul), line (charge, pounce, aimed shot, bola), circle on the target (slam, frost burst, volley), ring safe inside (quake, whirl, dirge), pool that ticks (poison, void, roots, bile) — given to 29 monsters by id (bosses two, used in turn; chargers open with the charge). `every` s cooldown, `first` s into a fight. combat.js `startSpecial` fixes the mark (`tg`) and snaps the windup to whole steps; `resolveSpecial` lands it on everyone inside on the step the fill ends (a pool's first tick that same step); a charge then runs the line, a shot draws a ghost arrow. |
| client | `play.js tell()` draws `tg` with the Spell Kit's indicator in its new telegraph mode (`avatar-3d/spellkit` `indicator(shape, { fill, inner })`, `ring` shape, `flash()`): a faint tint over the whole shape + a solid rim, a fill growing from the inside out with a bright leading band, on the SERVER's clock (`telegraphFill(at, seconds, now)`), and a flash at the edge. Pools stay in their element's colour, the fill beating with each tick, until `zoneEnd`. |
| D1 arena | `data/arena.json` brackets `needs` the one before; `arena.js bracketRefusal` (server start + board); a bracket already won stays open (old saves). The board dims a locked card ("Clear Steel first") and Start says why. |

Tests: `tests/rules/kite.test.mjs` (knobs, server slow steps, front arc, lunge, prediction = server step for step with a
3-step-late swing clock, the KITE BOT: holding backwards + swinging takes hits from every melee monster, face-on still
kills them, with the rules off it takes none), `tests/rules/telegraphs.test.mjs` (data, plain blows unmarked, every
special ≥ 25% of a same-level hero's health or a status, five shapes taught Vale → Thornmere, hit time = mark full time,
shapes, stepping out avoids each), `tests/rules/arena.test.mjs` + `tests/net/arena.test.mjs` (order). Real page:
`flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/telegraph-shots.mjs [--phone]` (dev `devTell`
stretches a special's windup; each shape mid-fill, a flash, a pool ticking, the board's locks) → `shots/telegraphs/`.

## Loot (2026-11-29 — owner: "I still haven't found any interesting weapons, just minor upgrades … loot that rolls % damage and # damage and all combinations, like Emberveil and Farhold")

Calls: `docs/BRAINSTORM-2026-11-29-depth.md` rows D6 / D7.

| Part | What it is |
|---|---|
| `data/affixes.json` + `js/rules/item-affixes.js` | Oathwild's own affixes, rolled on top of Farhold's (`loot.js rollItem` → `rollOwnAffixes`): enhanced damage / spell power, adds x–y physical / fire / frost / lightning, poison over 3 s, ignore armour, attack speed, cast speed (magic weapon attacks), life / mana on hit, crushing blow, open wounds, knockback, slow, +rank to one class's spells. `count` by rarity (weapons 1-2 / 2-3 / 3-4), `t` = where in its range each rarity rolls, `lv1` → `lv10` ranges. A weapon keeps fewer Farhold rows (`farholdKeep`). `retired`: Farhold stats Oathwild cannot honour (fiends, level reduce) — never roll, no card line on old items. `weaponKinds`: dagger fast + crit, mace stun, axe bleed, spear reach, sword crit damage, two-hander knock, crossbow pierce, staff spell damage. |
| `data/uniques.json` + `js/rules/uniques.js` | 18 uniques + 3 sets (9 pieces), levels 2-8, each with a power (`POWER_KINDS`: chainEvery, spellPatch, spellTrail, killBurst, critNova, spellEcho, blockBlast, lastStand, killCooldown, frenzy, healShield, poisonSpread, thornBurst); set bonuses at 2 / 3 pieces (mods + a power). `drops`: elite 8%, boss 30%, boss chest 25%, camp chest 3%, brute 1.5%, near the drop's level. |
| `js/rules/item-powers.js` | What worn gear does in a fight, called from `combat.js` at fixed moments (`Gear.tick / beforeStrike / afterHit / onSwing / onCast / onKill / onBlock / onHeal`, `GEAR_OPS`): the on-hit affixes, weapon traits, unique powers, and Farhold's conditional affixes — the ones Farhold works out inside `rpg.strike` get their clock and events (`fx.update`, `onHit`, `onCrit`, `onSwing`, `onKill`, `combatStart`); five Farhold cannot see in Oathwild are read here (`sheet.js OATHWILD_READS`). `spellPatch` changes spell rows in `classes.js castRow` (so the spell card shows it). |
| `js/rules/dps.js` | Weapon damage per second from a 16 s sim against a still monster of your level (cached by gear); the item compare's first row. |
| `sheet.js` | enhanced damage + added physical on the weapon dice, attack speed (incl. Farhold's `of Haste`), cast speed, cooldown gear, weapon traits, set mods, `gearFx` / `powers` / `ow` for the sim; `farholdGear` is also what `rpg.strike` sees (`u.equipment`) and the strike's effect cache is refreshed on every gear change. |

Tests: `tests/rules/affix-readers.test.mjs` (rolls 9000 items, then puts EVERY stat that can roll on a hero and measures a
number the game works out moving — sheet, strike, kill, blow taken, spell row, loot; plus card wording, rarity size,
item-level growth, weapon kinds, the damage-per-second compare), `tests/rules/uniques.test.mjs` (every power in the sim,
sets by pieces, drops). Real page: `flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/loot-cards.mjs`
(desktop + phone bag cards → `shots/loot/`; dev `devGold` takes `loot: n` and `uniques: [ids]`).
For the cast-time round (D3): cast speed is on the sheet as `castSpeedPct` — spell cast times should read it, and the
card line (`item-affixes.js` LINES.castSpeed) then names cast times too.

## Model Library monsters (2026-11-29 — owner: "use the Model Library's Meshy enemies in Oathwild")

Monsters that borrowed another monster's body now draw a Model Library (`model-library/`) Meshy model:
skeleton archer → `skeleton_archer` (bow) · zombie, crypt zombie → `zombie` · named dead → `skeleton_warrior`
(longsword) · the Sexton, choir speaker → `cultist` (staff) · hill ogre → `ogre` (club, 2.8 m; its own fal model is
flagged) · grave robber, Rook Varrow → `bandit` (short sword) · Redtusk → `orc_warrior` (axe). The map (monster id →
model, height, clip map, weapons) is `data/library-mobs.json`; `js/client/render/library-mobs.js` draws it with
Grimring's loader (`prototypes/grimring/js/render/actor.js` loadModel: one load per model, clips made in place) and
Grimring's weapons, cloned per monster with SkeletonUtils, one shared Lambert material per model, culled off screen;
`render/actors.js` asks it first for any monster and falls back to the old body (art.json) if the model cannot load.
Monsters past 22 m / 40 m pose every 2nd / 4th frame. Nothing loads until such a monster is in view (the title screen
and the Vale never fetch a model; the mob-shots check asserts it). Colliders are unchanged (rules sizes).
`?mobs=off` draws the old bodies (before/after checks).
Caster monsters (report #180, "goblin shaman shoots arrows?"): a ranged monster with role `caster` or a magic element
throws a spell bolt of its element (`monsterShot()` in `js/rules/combat.js`: projectile `vis` `w:<element>:bolt`, drawn
like a wand's bolt, + `cast` on the projectile event → the cast clip); archers keep arrows.
Tests: `tests/rules/library-mobs.test.mjs` (every mapped model exists, clip map covers idle/walk/run/attack/cast/hit/death
and names real clips, weapons exist, sizes; casters shoot bolts, in data and in the sim). Real page:
`flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/mob-shots.mjs [--phone]` (travel to the Catacombs,
a pack in the first pillared hall, frame times before/after, a close-up of each model, an ogre killed for its body)
→ `shots/mobs/`. Dev `devDummy` takes `defs` (monster ids), `r`, `face`, `clear`.

## Icons from the Icon Kit (2026-11-27 — owner: "use the Hairline frame for Oathwild with class colors"; passives "like a buff"; items "a square border")

Spells, class-tree passives and items are drawn by the playground's Icon Kit (`iconkit/`, its README). `js/client/ui/icons.js`: `loadIconKit(rules)` runs once at boot (`main.js`); until it lands, `spellIcon` returns the old SVG medallion (it stays synchronous) and the HUD redraws on the `ow:icons` event. Spells: class-tinted stone, the spell's glyph + element glow, a hairline ring in the class colour, round. Passives, trainings and modifiers on the class tree: the kit's passive look (no frame, soft faded edge). Items in the bag (worn + carried), loot, shop, repair and trade cells: the kit's item icon (square, round for jewellery, frame tinted by rarity; red X when you cannot wear it, red wash when broken). The world server never imports the kit. Check: `flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/icons-shots.mjs` (bar, spellbook, class tree, bag; desktop + 360x740 phone; every icon measured square and centred) → `shots/icons/`.

## Linked words and long press (owner reports #174 / #176, 2026-11-28)

Card text names a rule instead of explaining it: the rules mark a word with `term(id, label)` → `[[id|Label]]`
(`js/rules/terms.js`; `plainTerms()` takes the marks out for plain text). `tipCard()` (`js/client/ui/tip.js`) draws every
mark through `termsHtml()` (`js/client/ui/terms.js`): in a card inside a window (bag, shop, trade, repair, spellbook, class
tree, level-up, talents) it is a button with a dotted underline — hover (mouse), tap, Enter or the pad's A opens a small
card beside it; Esc, B, a tap elsewhere or moving the mouse away closes it; a word inside it opens in its place. In the
floating hover tooltip the word is underlined but inert (that box follows the pointer). Ids: `prof:<training>` (what it
asks for, where to learn it, whether you have it), `attr:<key>` (the sheet's attribute card), `el:<element>`,
`rarity:<r>` (its enhanced range from loot-tables.json), `status:<id>`, or a plain key of `data/glossary.json` `terms`
(block, durability, ilvl, enhanced, armour, magicResist, crit, dodge, cooldown, training, twohand). Item requirements are
model `reqs` lines ("Requires Plate armour training", red while missing; no item name). The "How it's worked out" part
shows only with Settings → Game → **Advanced tooltips** (`settings.advancedTips`, default off). A long press (0.5 s,
touch or mouse) on an action-bar button opens the spellbook on that spell's card (`openWindow('spellbook', { spell })`,
`.sb-detail`); a tap casts on release; a ground spell still starts placing on the press, a held spell has no long press.
Tests: `tests/rules/terms.test.mjs` (no dead links), `tests/ui/terms-shots.mjs` (desktop + phone).

## The Glowroot Caverns — the first Dungeon Kit dungeon (K1 + K4, 2026-12-04)

**Why this one:** of the kit's three themes, the Glowroot Caverns fit the level curve and the map best: its goblins and
troll are the Vale's own foes (every model already exists, only the boss is new), its band sits right where the Vale's
story ends (~6) and under the Catacombs (6-8), and a cave belongs in the hills. The Sunken Keep's crypt floor would
repeat the Catacombs' undead; Ashfang's Lair is 8-10 with a level-12 boss, past the cap.

**How players find it:** the cave mouth is on Ogre Hill's south flank (Thornmere, chapter VII's land), at [509, 95]
(point `vale-glowroot`, map place `glowroot_mouth`, the painted cave-mouth model). The Herbalist, once she is safe at
the Mire Shrine, gives **The Glowroot Diggers** (level 5): find the mouth, go down, defeat Old Rootjaw. The world map's
chapter list names it too.

| Part | What it is |
|---|---|
| `data/dungeons/glowroot.json` | The spec: kit theme `glowroot-caverns`, seed 4, levels 5 / 6 / boss 7 (the kit's own are 4 / 6 / 8), links, labels, respawn minutes, the boss's reinforcements |
| `tools/bake-dungeon.mjs` → `data/dungeons/glowroot.plan.json` | The kit plan baked once (every kit check must pass), so server and page load the same dungeon |
| `js/world/dungeon/kit.js` | The baked plan → the game's dungeon (walk grid, gates, pather, packs); `place.js` makes it a region: camps with per-member levels, patrols, the ambush, kit loot as chests (hidden caches show only within 3.5 m) |
| `server/dungeon-kit.js` | Server-authoritative play (the `dungeon` act, `wstate.dg`): the lever opens the troll's gate, the bar lifts from the deep side, a cracked wall opens to a search, keys and locked gates (none in this seed), traps go off as marked circles (rockfall, gas vent, tripwire, snare…) and re-arm in 25 s, the bat ambush springs when a hero comes close, patrols walk their corridors (`combat.js` wanderStep), the boss fight: the gate seals behind the party, phase two at half health brings three goblins and falling rock every 6.5 s, the gate opens again when the boss falls, the party wipes or he walks home |
| Monsters | `deep_troll` (Old Rootjaw: the troll model, bigger, moss-green), and for the other kit dungeons `drake_whelp`, `drowned_lord`, `ashfang` (the drake and drowned-brute models recoloured) — stats, specials, elements, loot families |
| Drawing | `render/dungeon-draw.js` kit branch: the kit's own builder (`dungeonkit/js/scene3d.js`, the same meshes as its review page) with a rock roof, the painted pieces (K4), the fire baked in; this file adds the light pool, flames, dust and the dungeon air |

Also fixed on the way: every region room filled EVERY region's camps (Vale bandits snapped onto the Catacombs' floor) —
`server/world.js populate` fills only the place's own; the Catacombs' surface exit stood in a column at seed 1 —
`planDungeon` snaps entrances / exits with `walk.standAt`. The release needs `dungeonkit/js` on the droplet (added to
the RGS `update_oathwild` ALLOW list, local commit).

Tests: `tests/world/glowroot.test.mjs` (the bake is current and passes every kit check, every spawn fits, a hero walks
mouth → boss only with the lever pulled), `tests/net/glowroot.test.mjs` (the whole dungeon through the real hub),
`tests/ui/glowroot-walk.mjs` (desktop + phone: in, a pack fought, the lever with E, the boss wakes and the gate seals,
frame times; shots in `shots/dungeon-k1/`).

## Regions (2026-11-27 — owner: "new regions, separated by travel points and loading screens … each zone a specific level bracket … I am reminded of never winter nights 2")

Plan + every call: `docs/BRAINSTORM-2026-11-27-regions.md`. A hosted world holds several **regions**, each its own map
and level band, entered through **travel points** (walk up → "Travel to Ashfield? Levels 3-8" → loading screen with
the region's painted picture, levels, a line, a tip and real progress). **Brightwater Vale** (the old map, now levels
1-5: the Vale 1-3, Thornmere 3-5; its whole story ends round level 6) → the Lark Road's east end → **Ashfield** (3-8:
Ashfield Crossing hamlet with 6 quests, the walled Old Graveyard in fog — 4 quarters of procedural gravestones, each
with a name, open graves to dig: a cache, a skeleton, a named dead or a ring) → the Crypt Gate (or the collapsed grave,
opened by a quest) → **the Catacombs** (6-8: the Ossuary, the Pillared Deep with goblins and a troll, the Barrow
Throne with the Deep King). Shrines are waypoints across regions (found once, travel from any shrine).

| Part | What it is |
|---|---|
| `data/regions/index.json` + `js/world/regions/index.js` | The region list (name, levels, kind, loading picture/line/tip), travel points; `bootRegion`, `pointsIn` (index points + the generator's, normalised), `arrivalAt` |
| `js/world/regions/graveyard.js`, `graves.js`, `data/regions/ashfield*.json` | The graveyard generator (reusable for any cemetery: plots per quarter, styles, lean/sink/moss, names from Name Forge, open-grave outcomes) |
| `js/world/dungeon/*`, `data/dungeons/catacombs.json` | The reusable dungeon system (README there): one 2 m walk grid every body uses (no void), sight for noticing (no aggro through walls), paths home (no teleports), spacious rooms + a camera check; `place.js` = a dungeon as a region (camps from packs, travel points, `dungeonAI` sight + steering on the sim) |
| `js/world/regions/books.js`, `boot-all.js` | ONE quest book for the world (every room and the page know every quest; people/objects stay in their region; markers carry the region); the server boots every region at start |
| `server/hub.js` | One room per region per world (`code` = home, `code~region`), sharing quests, flags, shrines and found places by reference; travel moves the player's seat; a rejoin returns to the region; region rooms save their own record + write the shared parts into the world record |
| `js/client/place.js`, `loading.js`, `css/loading.css`, `img/loading/*.webp` | The page swaps to any region's place behind the loading screen (built once, kept); the play screen restarts on a region change |
| XP (`data/levels.json`) | Like classic MMOs but ours: 5+ levels below = no XP, −20% a level below, +8.3% a level above up to +25%; levels 1-6 ×2.2…1.15; every party helper gets the full XP |

Tests: `tests/net/regions.test.mjs` (travel core with a stand-in region), `tests/net/ashfield.test.mjs` (Vale → Ashfield →
Catacombs → back, the blocked shortcut, open graves), `tests/world/graveyard.test.mjs`, `tests/world/dungeon.test.mjs`.

## Early game round (owner reports #181, #184-#186, 2026-11-29 — "focus on below level 10")

Calls: `docs/BRAINSTORM-2026-11-29-early-game.md`.
- **#184 level gap:** a monster above you costs `combat.json levelGap.perLevel` (8%) of your damage a level, at most
  `max` (25%), and adds the same to its blows; its armour / blows are read at your level first (`js/rules/level-gap.js`,
  called from `combat.js hit`). Before, armour grew on the health curve (1.316 a level): a level-6 warrior hit a
  level-8 Wraith Knight for 30.6 (42.8 at level 6, 71%), now 63.2 (84% of 75.2); its blows 39.1 → 24.2. The Wraith
  Knight's own armour / damage were 3-10x the other brutes' (monsters.json: armour 6, dmg 0.22).
  `tests/rules/level-gap.test.mjs`.
- **#185:** Ashfield's Mausoleum Hill (Wraith Knight boss) stood 84 m from the level-3 chapel yard at levels 6-8; it
  moved back to the crypt gate and is 5-7. `tests/world/quest-levels.test.mjs`: every quest's camp is within 2 levels of
  the quest and no camp within its walk is more than 2 above (both maps).
- **#186 xp:** `tools/sim-xp-rate.mjs` (the quest bot with a play clock vs arena matches) — before: the arena gave
  ~8-10k xp/h at levels 1-8, the open world 1-8k (world/arena 0.11-0.8). Now kill xp 0.35 → 0.5, quest xp x1.35
  (x2.6 / x3 for level 1 / 2 quests) and gold x1.5 (`regions.json questRewards`), arena kills x0.2 (`arena.json
  match.xp`), three road quests (Tusks in the Barley, The Walking Scarecrows, Trouble on the Ford Road): world/arena
  1.3, 0.73, 1.26, 2.3, 1.64, 1.06 at levels 1-6; the Vale still ends round level 7 (campaign test).
- **#181:** the ☰ menu closes only once the window it opens is up; a window that fails to open leaves the menu with a
  message. Not reproduced on emulated phones (Chromium touch, real HUD taps); walk step `menu-to-talents`.

## Arena (2026-11-26 — owner: "a new hosting option for waves mode … a massive arena … other heroes … somewhat like oblivion")

Brainstorm + owner answers: `docs/BRAINSTORM-2026-11-27-arena-camera.md` §2; rulings in PLAN §0 "Focus + arena".
**Where (owner report #296, 2026-12-10):** the arena now stands IN Larkford — see "Reports 2026-12-10 evening"; the travel gate and the separate arena map described below are gone. **Before (owner report #186, 2026-11-29):** the arena is no longer its own game mode. **The Grand Arena** stands by
Larkford in every world (south, by the ford road: the House Kit's arena piece, `housekit/js/arena.js`, placed by
`js/world/arena-gate.js` from the map place `larkford_arena`); walk into its gate (the travel point `larkford-arena-gate`,
`data/regions/index.json`) and you are in the arena place as one more region of your world (`kind: "arena"`; the room
runs the arena mode because its place has `W.arena`). The "New arena" button is gone; old arena worlds still load as
they were. "The road to Larkford" by the court's shrine takes you back. Arena kills give a fifth of their open-world
xp (`arena.json match.xp` 0.2) — the arena is the other way to level, questing the quicker one (`tools/sim-xp-rate.mjs`).
**How to play:** walk into the Grand Arena's gate by Larkford → you stand in the **Arena Court** by the shrine
→ walk to the **Bracket Board** by the gate (or talk to the Arena Master) → pick a bracket → **Start**: everyone in the
arena walks onto the sand → five waves, each one bursting out of every monster gate at once (owner 2026-11-28; the panel on the right says
wave x/5, enemies left and the breather's count-down; arrows at the screen's edge point at enemies you cannot see —
never at the gates) → win: **hand in at the Arena Master** (a ? over his head, a row in the quest list's Hand in tab;
his gold answer opens the reward window: every waiting win, the gold, the items as icons — pick one for its card, then
Take, or Take all / E). Four gates: the Heroes' Gate (south), West, East and the Champions' Gate (north), which waves
use too. Breathers are 5 s and wash off harm and ready every ability (`breatherReady`). Between matches: the smith
(gear round YOUR level, repair), the provisioner, the tanner (the class trainer went with #297),
level-up windows. The board's **Champions** tab: ten made-up heroes, rank 10 Garran Ashcroft to rank 1 Aldis Merrow, the
Grand Champion; each opens after a bracket and the rank before; beat one for their unique item, a title shown with your
name (switch or hide it there) and the next rank.

| Part | What it is |
|---|---|
| `data/arena.json` | Brackets, the wave table, party scaling, rewards, champions (class plans, gear, hp/dmg, dodge, titles, lines) and their uniques; `_goal` = the tuning goal |
| `data/arena/*.json` + `js/world/arena-place.js` | The place: its own small map (terrain, woods of big trees, the court as a town planned by the town planner); the arena's walls, gates, seats, torches, banners and balcony laid out once — the walls are solid boxes `js/game/ground.js` reads (placements.boxes), so the server walks the drawn walls |
| `js/rules/arena.js` | Pure: brackets + board marks, rosters, `wavePlan`, `arenaScale` (the ONE party-size multiplier), `rewardShare`, `makeUnique`, champions, the hero's `char.arena` record (clears, firsts, beaten, titles, title) |
| `js/rules/arena-match.js` | Pure: one match on the combat sim (gather → waves / bout → breathers → won / lost); the SAME code in the server and the sim |
| `js/rules/hero-ai.js` | A hero played by the computer — the test bot grown up (tests/rules/bot.mjs now re-exports it): champions use `championInput` (a red mark before every big ability, rolls out of heroes' bolts and zones) |
| `server/arena.js` | The arena mode of a world room (hooks in server/world.js marked `arena`): board, ladder, start, match messages, rewards handed in at the Arena Master (kept in the world save — `ws.arena.chests`, the old name — until taken; `talkOptions` adds his gold "hand in" answer; actions arena-claim / -take / -gold / -all), titles; dev `devArena` clears what is out |
| `js/client/place.js` | The page swaps the drawn place (world ↔ arena) when you enter, with the same refill the map editor uses |
| `js/client/render/arena-draw.js` | The arena drawn from the layout with the House Kit's painted atlas: podium wall, ten tiers, outer wall with buttresses and battlements, the Heroes' Gate passage, monster gates whose portcullises rise as a pack comes out, the champions' balcony, torches, swaying banners, a cheering crowd (instanced; 140 / 320 / 520 people by quality), painted sand |
| `js/client/arena-ui.js`, `ui/win-arena.js`, `ui/win-arena-reward.js`, `play/arena-quests.js`, `css/arena.css` | The match panel, enemy edge markers, banners, the arena sounds (horn, portcullis, drum, crowd roar/groan; `ambience.arena` bed in screens/play.js); the board (Brackets / Champions tabs); the reward window (shop-style pick → card → Take); the waiting rewards as Hand in rows in the quest log + tracker |

**Balance** (`node prototypes/oathwild/tools/sim-arena.mjs`, 8 runs a row = one per base class, hero at the bracket's
LOW level, plain kit to level 3; 2026-11-26): alone at the new-player bar (rolls out of 25% of tells) brackets are won
50-100% (Novice 100%, Steel and Master 50%), at the average bar 63-100%; a party of three 88-100%; a match takes 3-4 min
alone, 5-6 with three. Champion bouts at the champion's level: 63-100% won at both bars, 17-42 s of fighting; the Bard
loses most bouts and the Rogue the boss waves (both already weak in tools/sim-fights.mjs). Tests:
`tests/rules/arena.test.mjs` (tables, scaling knob, rewards, uniques, champions, record, a short balance pin),
`tests/net/arena.test.mjs` (through the real hub: New arena, five waves, chest → bag, losing, a champion bout → unique +
title, save / reload of the record and an unopened chest, the same hero in the open world), `tests/ui/arena-shots.mjs
[--phone]` (the player's path in a real browser), walk.mjs lines `worlds-new-arena`, `arena-board`, `arena-ladder`,
`arena-chest`, `arena-hud`.

## Levelling screens (live reports #148, #151, #152, #154, #165, #166 — 2026-11-27)

- **Points waiting** (`js/client/ui/alerts.js`, #151): no Level up button in the control area any more. `waiting(app)`
  counts what can be spent NOW (levels, banked attribute points, class points with something to buy, talent points
  with a talent open — a point with nothing to buy is never counted, so the bubble can't nag forever) and `bubble(n)`
  draws the one red count bubble. The ☰ button carries the total and glows; in the ☰ menu a lit **Level up** row
  (first for the pad) leads to the level-up window and the Character / Classes / Talents tiles are lit with their own
  counts; on desktop the bottom-right window buttons get the same bubble. N still opens the level-up window. Use
  `waiting` + `bubble` for any later "something to spend" button.
- **Attribute points are banked** (#152): the level-up window never asks for one (the preview says "+1 attribute
  point — spend it on the Character sheet, any time"); the sheet's + buttons spend it whenever. The server always
  accepted a level-up without one.
- **Respec re-picks** (#166): `levelUp`'s `gained` reads the class-level total, not `char.level` — after a full
  respec `char.level` stays at the XP level while the hero re-picks, so every re-picked level claimed an attribute
  point and the third pick could not be confirmed. Banked attribute points are earned by the levels actually TAKEN
  (`attrPointsLeft` counts the class-level total), so after a respec they come back level by level, not all at once.
  Tests: `tests/rules/levels.test.mjs` "#166" and "#166 repeat" (level 4 → respec → warrior 1, cleric 1, warrior 2,
  cleric 2). The level-up window redraws only when what it shows changed (not on every 2 s `me`).
- **Trainings known from another class** (#154): `classes.js trainedElsewhere` — a weapon / armour training node the
  hero already has from another class (or a talent) shows ticked "From Mage", can't be bought, and counts as owned
  for the mastery that needs it. Test: `tests/rules/classes.test.mjs` "#154".
- **What a class can use** (#165): `classes.js classOutlook(rules, cls)` (weapons, armour, spells by the class level
  they open at) is on every class card (level-up and Classes → All classes, `win-classes.js outlookHtml`); All classes
  has **Can use** chips ("Sceptres" keeps only the classes that teach sceptres); the level-up tree shows the later
  levels too ("Later in the Cleric tree"), each readable.
- **A requirement is said once** (#148 + its repeats): an opened node card (`win-classes.js cardOnce`) leaves out its
  red needs line and, when the reason is the level gate, its "Opens at" row — the action row under it says it; the
  level-up window says why a level can't be taken only in the footer (not also under "After this level"); an All
  classes card shows "Needs …" only once it's met, else only what is missing; the trainer's class card the same
  ("What you need" while unmet, "Opens with" once met).
- Browser check: `flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/levelling-reports.mjs` (desktop + phone).

## Lag reports (2026-11-26)

Owner: "severe stalls/lag on desktop … How can we capture that info to investigate?" The lag recorder
(`js/client/lagmeter.js`) runs all the time in the world: the last two minutes of frame times and every stall (a frame
of 50 ms or more) with what was going on in it — the game's own work vs drawing, new shader programs compiled, new
models/pictures uploaded, the memory change (a big drop = a browser clean-up pause), draw calls and triangles, the spot
on the map, the graphics setting, and on Chrome the scripts that ran long. **☰ → Send a lag report** (`ui/win-lag.js`)
shows a frame graph + numbers and sends the whole record (kind `lag`, about 40 KB) to the report box; every bug report
also carries the short summary. Reading them: the admin page's Reports tab, or on the droplet
`ssh rgs` then `sudo -u postgres psql rgs -c "SELECT id, at, text, detail->'lag'->'summary' FROM playground.reports WHERE game='oathwild' AND kind='lag' ORDER BY at DESC LIMIT 5"`
(the full stall list is `detail->'lag'->'stalls'`). Browser check: `tests/ui/lag-check.mjs [--phone]`.

**Reports #157/#158/#164/#168 (2026-11-27, arena court):** a 1.2-2.2 s freeze every time a townsperson near you got
their body (court NPCs, villagers — one every ~1-2 s on arrival). Cause: Tabard's face painting (`avatar-3d/tabard/js/face.js`)
drew 61 hairline strips + brows + eye creases each under a canvas `blur()`; a canvas filter runs draw call by draw call
through a layer as big as the whole 1024² face, and Chrome does that work when it flushes the canvas at the END of the
frame (`CanvasRenderingContext2D::FinalizeFrame` in a trace) — outside our update/render timing, which is why the stall
rows showed tiny update/render and an empty script list. Fix: `soft()` in face.js draws each blurred shape on a small
side canvas and blurs it once (754 ms → 13 ms measured alone; the frame after a body 1.15-1.26 s → 0.12-0.16 s).
Checks: `avatar-3d/tabard/tests/face-cost.test.js` (no blur over more than one drawImage) and the body-build timing in
`tests/ui/lag-check.mjs` (fails over 600 ms). The recorder also gained: `outside` (ms of the frame not in our code),
`loaf` + `scripts` matched AFTER the frame (Chrome delivers them late — the list was always empty before) and
`newPrograms` (which shader compiled in a stall).

## Tools for building the world (2026-11-26 round)

**Rule (owner 2026-11-29):** town and building changes go into `housekit/` (trees into `treekit/`) as reusable pieces (signs, fences, sheds, landmarks…); Oathwild only passes data. Only decoration special to one region and outside its town's style may live here in the game. See housekit/README.md "The rule".

All on the VM (dev copy, port 8401 — `http://192.168.1.34:8401/…`); stable copies on 8400 after publish. Also linked
from the Oathwild card on the playground home page (`http://192.168.1.34:8400/`).

| Tool | Where | What it's for |
|---|---|---|
| Map editor | `prototypes/oathwild/editor/` | Fly over the real world; place/move trees, fix bridges, roads, rivers, ground; effect zones and region looks; weather preview; note pins. Live with Claude (`tools/map-edit.mjs`). Needs the dev world server: `tools/game-servers.sh start oathwild-dev`. |
| House kit | `housekit/` | Every house style, piece and decoration Oathwild's towns use, with all settings; the game draws from the same files. |
| Tree kit | `treekit/` | Trees built from parts, species gallery, forest in the wind; live with Claude (`treekit/tools/tree-edit.mjs`). |
| World builder | `worldbuild/` | The generator for the planned 4 × 4 km world: each step's picture, the check report, a 3D fly view. Command line: `worldbuild/tools/build.mjs`. |
| Older map tools | `tools/map-preview.mjs`, `tools/kit-gallery.html`, `tools/tree-gallery.html`, `tools/town-preview.mjs` | Map picture, scenery kit gallery, story-tree gallery, town picture. |

A third-person open-world fantasy RPG for 1–10 players in one shared, saved world. The heart of it is levelling:
every level you pick a class (27 to choose from, unlimited per character), each class is a mastery tree of spells,
ranks, modifiers, passives and training, plus attributes, talents and non-combat skills. Independent project by
Radley Sustaire.

- Owner rulings and the plan: `docs/PLAN.md` (§0 first). Code map and contracts: `docs/ARCH.md`.
- The rules in plain words: `docs/RULES.md`. Every class, where it came from, and its tree: `docs/CLASSES.md`.

## Map editor (2026-11-26 — owner: "Can we create a map editor so i can add more trees or fix bridges, possibly give you realtime access to update what i see")

**Open it:** start the dev world server (`tools/game-servers.sh start oathwild-dev`), then
http://192.168.1.34:8401/prototypes/oathwild/editor/ (`?at=x,z` starts at a spot, `?quality=low|medium|high`). It draws
the world with the game's own renderer and its full look — sky, sun and shadows, the after-effects (grade, bloom, SMAA,
GTAO on High), atmos mist + cloud shade, water, grass, ambient life, effect zones — with a Quality switch (the game's
Low / Medium / High). The game has no time of day or weather yet, so there is no slider for them; the top bar keeps an
empty `data-slot="weather"` spot for the weather helper.

**Moving:** WASD fly, Q / E down / up, Shift faster, right-drag (or drag with the Look tool) to turn, wheel forward,
**M** the map from above (click to fly there). Phone: drag to turn, the stick to fly, ▲ ▼ up / down; Look, Trees,
Effects and Notes tools. Layers ▾: road / river lines, colliders (red circles and orange boxes = what stops a walker),
level areas, tree and rock names, effect zone rings, "fly to where Claude edits".

**Tools** (keys): Trees **T** (place any tree or rock kind + size, drag to move, click to remove, brush an area: set a
density, add more, or clear) · Bridges **B** (pick a crossing: drag its two end handles, snap them to the road, deck
height, width, level run onto each end, bridge or ford, wood or stone; "work it out again" forgets the hand values) ·
Roads **R** (drag a road's or river's points, add / remove points — roads are re-graded and crossings worked out again)
· Ground **G** (raise / lower / flatten / smooth brush; a drag is one undo step) · Things **H** (drag shrines, chests,
camps, roaming packs, people, props; turn them; put back) · Effects **F** (zones of ground fog, fireflies, falling
leaves, dust motes, light shafts, marsh glow, embers, or colour only — size, soft edge, amount, and the air inside:
mist, saturation, contrast, brightness, bloom, tint) · Looks **L** (per region: brightness, saturation, contrast,
warmth, bloom, mist, fog colour, sun colour — fading across the border) · Notes **N** (pin a message; orange = open,
green = done). Ctrl+Z / Ctrl+Y undo / redo (one list on the server, everyone's changes). The Look tool's panel lists
recent changes and any edit whose target is gone.

**How edits are kept** (`js/world/edits.js` explains every field):
- `data/edits.json` — the layer on top of generated things: trees removed (by an id from where they stand:
  `t<x·10>_<z·10>`), trees added, brushed areas, rock edits, ground strokes (applied to the raw ground before rivers,
  places and roads are cut in, so roads stay graded), moved things (`group:id`, props by where place-world put them),
  effect zones, region looks, notes. The world pipeline can regenerate the map: these keep applying; one whose target
  is gone is listed (editor + `map-edit.mjs report`), never dropped, until someone takes it out.
- `data/map.json` — roads, rivers and crossings are hand data: edited in place, keeping the file's hand layout (only
  the changed lines are rewritten). Crossings may carry `a`, `b` (ends), `deck`, `width`, `ramp` (level run, m).
- One code path everywhere: `js/world/boot.js` applies the layer, `js/world/live.js` `worldScene()` gives the trees and
  rocks, `rebuildWorld()` + `swapInto()` rebuild after an edit and put the new world into the same objects — used by the
  server (`server/main.mjs`), the game page (`js/client/live-edits.js`) and the editor. Colliders and drawing agree.

**Live:** the editor talks to the **dev** world server on `/ws/edit` (`server/editor.js`): each change is checked,
written, the server's world rebuilt (≈2 s), and sent to every open editor and every connected game page, which redraw
it without a reload (zones and looks without rebuilding anything). The line is **dev only**: stable and the live droplet
refuse it (HTTP 403) unless started with `--editor` — never do that on the droplet; edits reach players through the normal
publish (`tools/go-live.sh oathwild`). History: `saves/<build>/edit-log.jsonl`; undo / redo keep 200 steps in memory
(a server restart starts a fresh undo list).

**Claude's side — `tools/map-edit.mjs`** (same edits, from the command line; a blue marker shows where it last acted,
and editors with "fly to where Claude edits" follow it):

```
node prototypes/oathwild/tools/map-edit.mjs notes                      # open notes (--all for every note)
node prototypes/oathwild/tools/map-edit.mjs note done n12 "Added six oaks here"
node prototypes/oathwild/tools/map-edit.mjs tree add oak-b -150 60 1.2   # tree remove <id | x,z>, tree area x z r density [add|set] [kind]
node prototypes/oathwild/tools/map-edit.mjs bridge list                  # bridge set troll_bridge deck=14.9 ramp=2 a=337.5,-30.5 b=363.4,-29.2
node prototypes/oathwild/tools/map-edit.mjs ground raise 60 -120 10 2    # raise|lower|flatten|smooth x z r [amount] [y]
node prototypes/oathwild/tools/map-edit.mjs effect add fireflies 256 -246 r=30 amount=1.2   # effect list|set|move|remove
node prototypes/oathwild/tools/map-edit.mjs look set thornmere_wilds saturation=1.18 fogColour=#c8d4d0
node prototypes/oathwild/tools/map-edit.mjs probe 60 -120                # height, walk height, colliders, trees near a spot
node prototypes/oathwild/tools/map-edit.mjs undo | redo | history | report | state | marker x z [what]
```
To see what the owner sees, open the editor in game-eye (`?at=x,z`). Pictures: `tests/ui/editor-shots.mjs [--phone]
[--live]` (`--live` plants a tree through the CLI and waits for it to appear in the open page, then undoes it).
Tests: `tests/world/edits.test.mjs` (every edit kind, same layer server/browser, orphans, map.json layout),
`tests/net/editor.test.mjs` (real server: write, rebuild, broadcast to editors + game pages, undo, CLI, stable refuses).

**Starter effect zones** (data/edits.json): mist over the Thornmere Mire, fireflies at the Druid Circle, embers over
the bandits' fire.

### How the look is put together (for the next helper: look presets, weather)
Per frame `view.render()` (js/client/render/view.js) runs: **1.** `view.applyLook(view.tuning)` — the `?tune` Look group
(data/tuning.json) sets exposure, sky light, sun, fill, atmos mist + clouds, bloom and the grade uniforms; **2.**
`view.afterLook()` — set by `render/zones.js`: `lookAt()` (js/world/edits.js, pure) blends the region looks across the
border and adds every effect zone the player stands in (mist, saturation, contrast, exposure, bloom, tint), then writes
exposure, `ATMOS` mist, fog colour, sun colour and the grade uniforms (`post.grade` uSat / uCon / uWarm / uCool,
`post.bloom.strength`); **3.** post.js draws (Low has no post: there only exposure, mist, fog and sun change). All are
uniform / value sets — nothing recompiles (rule 29). The numbers are plain data (`edits.looks[region]` absolute values,
zone fields as additions), so a preset can multiply or offset them in ONE place: wrap or extend `applyLook` in
zones.js (the `base` it blends from is the game's numbers after step 1). Particles: two instanced quad meshes with a
fixed pool per quality (Low 240 / Medium 640 / High 1100), spent on zones within 70 m.

## Weather (world-tools round 2026-11-26)

Owner: "Can we have weather from thousand vale, it has lightning and storm effects." The weather is the **server's**,
per region, so everyone in a world sees the same storm.

- **What the weather is** — `js/world/weather.js` (pure; server, browser and tests) with its numbers in
  `js/world/weather-data.js`. World Forge (`worldgen/js/weather.js`) gives each region its odds from a climate
  (Brightwater Vale: mostly fair, the odd shower; Thornmere Wilds: wetter, foggier, more storms — `bias` leans each one).
  Kinds: Clear, Fair, Cloudy, Overcast, Drizzle, Rain, Thunderstorm, Fog (Snowfall / Blizzard kept for a high or
  northern region later: `snow: true` on its climate). A weather holds 10–26 real minutes (no day clock yet, so this
  stands in for "a few in-game hours") and rolls into the next over 50 s. Across the region border the two weathers
  blend over 45 m.
- **Saved and sent** — `ws.weather` rides in the world save; the world-state message carries `wx` (per region
  `[from, to, how far, seconds, held]`) and `wxs` (the seed lightning is timed by). The browser rolls a change on between
  messages from the world clock.
- **Lightning is the same for everyone** — one roll per second of world time from the world's seed
  (`strikesBetween`); each player hears the thunder after their own distance (343 m a second).
- **Drawing** — `js/client/render/weather.js`: the Tree Kit's ONE weather (`treekit/js/weather-fx.js` through
  `treekit/js/kit.js` — Farhold's rain on the graphics card moved there 2026-11-30 and improved; this game no longer
  imports Farhold's copy): rain in a near and a far layer leaning and gusting with the ONE wind, splash rings and crowns,
  grey sheets far out, a rain curtain blowing past, low mist and spray in heavy rain, drips under wet trees, wet bark
  and leaves, blown leaves in a gale, and wet ground with puddles on flat low spots (rippled; reflections by quality), a cloud layer inside the sky (Thousandvale's painted cloudy sky round the horizon — `img/sky/cloudy.webp`,
  copied from `thousandvale/assets/sky/` — plus Farhold's cloud deck crossing overhead downwind, grey veil in a storm),
  a bolt with branches, a light made once with the view that flashes the ground (rule 29), the sky lit from inside,
  thunder (`sfx` `thunder`), gloom (less sun and sky fill, slate-grey fog, slightly lower exposure and colour), fog that
  pulls the view in and thickens the valley mist, cloud shadows that come and go with the cover, and the rain / storm sound bed (`ambience.rain.*`, `ambience.storm`).
  Motes fade and butterflies shelter in the rain (`render/ambient.js` `wet`, `bedOverride`).
- **Wind** — the weather drives the ONE wind (`render/wind.js`, tree kit round): every frame `setFromWeather({ strength: wind × 1.55, gust })`, so a storm bends the woods hardest and the rain leans the same way as the trees and grass. (Farhold's wind stands in only if the one wind is missing.)
- **Cost** — all pooled and made at start, drawn once hidden in the first frames (High's mirror too) so nothing compiles
  when the first storm arrives (0 programs built while the weather changed, checked 2026-11-30). The graphics setting maps
  straight onto the Tree Kit's tiers (`WEATHER_QUALITY`): Low 2,600 streaks, wet glossy ground and dark puddles, no
  splashes, sheets, mist or reflections; Medium + far rain, splashes and crowns, curtains, mist, spray, the sky in the
  puddles; High more of each and a real mirror in the puddles (drawn every other frame here). Measured on the dev PC
  (RTX 3080 Ti, uncapped, in a storm next to Larkford): Low +0.6 ms a frame, Medium +1.3 ms, High +3.5 ms.
  Pictures: `tests/ui/weather-shots.mjs`.
- **Dev** — `{ t: 'devWeather', key: 'storm', region?, lock?, instant?, secs? }` or `{ t: 'devWeather', release: true }`
  (dev world server only). Map editor: `mountWeatherPicker(slot, { weather, onForce })` from
  `js/client/weather-picker.js` (preview here, or hold one for the dev world). Tests: `tests/net/weather.test.mjs`
  (through the real hub: a forced storm reaches every client, save round-trip, the clock, the border blend, strikes),
  `tests/ui/weather-shots.mjs` (pictures + numbers per weather, shader programs built while the weather changes = 0,
  frame time).

## Look setting (world-tools round 2026-11-26)

Owner: "shaders like visual effects like used in minecraft with mods … Can we have some shader options to adjust the
look." ☰ Settings → Graphics → **Look** (per device, kept in `localStorage` with the other settings — rule 43), and the
same panel in the map editor (`js/client/ui/look-panel.js`).

- **Presets** (`js/client/render/look-presets.js`): **Classic** (today's picture, bit for bit), **Vivid** (storybook
  colour, rich sky, shining water), **Cinematic** (warm light, cool shade, light shafts, soft lens in the distance),
  **Moody** (deeper shadows, quieter colour, heavier skies), **Custom** (starts from the look you had; every slider).
- **Colour and light** are factors on the Look tuning numbers (`data/tuning.json` group Look) through a stand-in tuning
  object (`js/client/render/look.js`), so the map editor's region looks, the effect zones and the weather all keep
  working on top. Switching changes numbers only — nothing is rebuilt.
- **Effects** (each shows its phone cost; the heavy ones are off on Low): light shafts, soft long shadows, contact
  shading, distance blur, water shine (reflections, shoreline foam, finer ripples — `render/water-look.js`), rich sky,
  wet look in rain. Waving grass and leaves are not a setting: the one wind moves them in every preset.
- **Water (K9, 2026-12-04)**: rivers and marsh pools are drawn by the shared Water Kit (`waterkit/`) on the same grid
  mesh as before (drawn = swum): rivers wear the kit's clear mountain stream style and run downhill (flow from the grid's
  own surface slope, `gridWater`), marsh pools the marsh pool style; rain rings and choppier water come from the
  weather (one line in render/weather.js), and the Look's water shine is the kit's extra shine. So Classic's water is
  no longer exactly the old water. `?oldwater=1` keeps the old water (before / after: `tests/ui/water-look.mjs`).
- **How it is wired**: `view.setLookFx(fx)` (render/view.js) — sky richness (`rich` uniform in the sky shader), the
  sun's shadow reach (+70%) and softness (wider filter), water shine (`WATER_LOOK` uniform; the water carries its depth
  per corner from the terrain's water grid), and `post.setLook(fx)` (render/post.js) — light shafts (High's faint rays,
  up to 25% stronger, or built on Medium), contact shading (High's GTAO, or built on Medium), distance blur (a 12-tap
  blur by depth; the scene is then drawn into its own target with a depth texture, `look-passes.js SceneDepthPass`).
  The wet look is `ATMOS.set({ wet })` (render/atmos.js, a uniform on every fogged material) = how soaked the ground is
  (render/weather.js) × the preset's `wet`. All of these are in the shaders from the start at strength 0, so Classic
  draws exactly what it did; a pass a quality never had is built once on pick behind a short dark fade
  (`.ow-look-fade`), and `view.afterQuality` re-fits the Look and the weather when the graphics setting changes.
- **Map editor**: a compact Look menu and the Weather menu in its top bar (`mountLookPicker`, `mountWeatherPicker`);
  the editor keeps the Look with the game's own settings on that device.
- Tests: `tests/world/look-presets.test.mjs` (Classic returns the very same numbers, presets move only Look numbers,
  bloom ≤ 0.15 and no black lift in any preset, Custom clamps and round-trips), `tests/ui/preset-shots.mjs` (each preset
  picked through the real Settings buttons, pictures + numbers, difference from today, shader programs built on a
  second round of switching = 0, the pick survives a reload, phone settings picture), `tests/walk.mjs` settings line.

## Combat reports #146-169 (2026-11-27, arena play)

Plan and every call: `docs/BRAINSTORM-2026-11-27-reports.md` §B.
- **Charges stop at the first foe** (#146): `js/rules/spells.js chargeLength` — a `dash` stops a body short of the first
  foe in its path (that foe is hit and thrown forward, still in front); foes beside the path are hit as they are passed.
  `dash.through: true` keeps the old run-through (Stampede, Shadow / Lightning / Flame Dash, Blade Rush, Dancing Blade).
  One function for the server (`combat.js` cast) and the browser's prediction (`play.js predictRush`).
- **Teleport is a blink** (#153): spell row `blink: true` → rush kind `'blink'`, ONE sim step, a `blink` event (a burst
  where you vanish and where you appear, `spell-look.js blink`), `land` with `blink: true` (the ring of force, no slam).
  On a phone a spell waiting to be placed puts its marker under the finger (touch and drag moves it, lifting places it
  — `touch.js` + `play.js placeAim`); before, the marker sat at the screen's middle while the tap went elsewhere.
- **Attack or another spell cancels aiming** (#155): `play.js slotDown` / the attack press cancel a spell waiting to be
  placed or being aimed (the same spell again just cancels). `S.aimingSlot` 0 no longer reads as "not aiming".
- **Staffs attack at a heavy pace** (#149): `data/casters.json staffMinEvery` (0.95 s); each hit raised by the same factor
  so damage per second is unchanged (`casters.js slowStaff`). The druid's quarterstaff fired 2.2 bolts a second.
- **Shapes have their own abilities** (#162): a shape's `form.skills` (rows with `formOnly`) — Wolf: Rend, Howl; Bear:
  Maul, Stomp; Mountain Cat: Rake, Spring. Known with the shape, no tree node; in the shape they take the bar's first
  buttons, never over a shape button (`classes.js barFor`, read by the server's slot lookup and the HUD). The saved
  bar never changes. Written in `tools/trees/druid.mjs`.
- **Wolf bite bleed stacks** (#169): `form.basic.stack` (5) → the bite's status `stackMax`.
- **Called wolves spread and face their target** (#167): `combat.js stepPet` — pets always face where they go / what they
  bite, and a pack takes spots round its target on the owner's side.
- **Firefox full-screen effect** (#159/#160): reproduced at High in Firefox — the whole picture went black for about a
  second on every staff attack (11-15 black frames per burst). Cause: a few NaN / infinite pixels from the scene draw
  (half-precision buffer with 4× anti-aliasing; a full-precision draw of the same frame is clean) spread over the frame
  by the bloom's blur (`--strip safe,bloom`: no black frames). Fix: `render/post.js SafeShader` — NaN / infinite pixels
  turned black and values capped at 64, right after the scene draw (High) and right before the bloom (Medium + High).
  Lessons rule 87. Check: `xvfb-run -a node tests/ui/firefox-attack.mjs --quality high` (Firefox runs headed in
  `xvfb-run`: no WebGL headless on this VM) measures how flat each frame is while attacking; 0 black frames now.
Tests: `tests/rules/feel.test.mjs` (charge, blink), `tests/rules/shapes-pets.test.mjs` (#149 #162 #167 #169); browser:
`tests/ui/shape-bar.mjs` (wolf abilities on the bar and cast from button 1, desktop + phone). The dev game server must be
restarted after a rules change (`systemctl --user restart oathwild-dev`) — the page loads fresh, the server does not.

## Swing effects (owner report #138, 2026-11-26)

Owner: "make even auto attacks … have more particle effects … like the Cleave ability but with a little less detail …
indicate the swing direction and motion … different versions for different type of weapons if they have different
animations." Every basic attack now leaves a light trail along the blade's real stroke, sparks thrown off the tip, and a
burst on the body it hits, landing when the blade does.

- **Shipped:** swords and daggers (steel-white trail, sparks off the tip, a burst on contact) and axes / maces /
  hammers (warm trail, dust and chips). Bows: a flash at the hand as the arrow leaves, and arrows now fly as the Spell
  Kit arrow (shaft + streak) instead of a dot. Magic weapons keep their own caster attack (it already has a launch
  flash). Monsters: a light reddish crescent at their reach; a **special** blow (the ones with a red ground mark) gets
  the heavy red-orange slash when its tell ends.
- **Built but parked** (`data/swing-visuals.json` `parked`): two-handers, halberd, dagger quick-slash, spear, bare
  hands (cross + jab clips). In the in-game check their trails drifted about 1 m off the real blade (cause not found;
  any clip speed other than 1 broke the match too, so everything plays at normal speed). Those weapons keep the old
  look until their row passes `swing-shots`; daggers use the sword's trail meanwhile.
- **Follows the clip, not a fixed delay.** `tools/measure-swings.mjs` plays each kind's clip on a real hero holding a
  sample weapon and records the grip and blade direction 60 times a second; the stroke it finds goes in the data as
  `path` + `contact`. `render/swings.js` draws the ribbon along that path on the clip's own clock, in the body's frame,
  so the hip twist / lunge (`render/moves.js` blade / heavy / quick / thrust / jab, timed to the same stroke) and the
  hero's facing carry it. Re-time a clip or add one → run the tool again. The shared sword clip strikes at 0.40–0.54 s:
  high over the right shoulder, down across the front to the left hip.
- **Plumbing:** `actor.act('attack')` asks `actors.swingHook` (render/swings.js) for the kind's clip and speed and starts
  the trail; a spell's swing passes `{ spell: true }` and gets none. Monster tells call it too (`a.swingTell`). The kit
  side is `kit.pathSwing()` (avatar-3d/spellkit). No lights, pooled ribbons and particles only; layers marked
  `quality: "high"` are skipped on Low.
- **Checks:** `node --test prototypes/oathwild/tests/world/swings.test.mjs` (every weapon base maps to a look, every
  trail has a measured path that runs the way its blade moves, textured, no lights, lighter than Cleave);
  `flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/swing-shots.mjs [--phone]` (pictures per kind in
  `test-results/oathwild-swings/`, the trail's tip against the real blade tip in the game, shader programs, draw calls).
- **Not done:** the parked kinds above; a real spear thrust, two-handed overhead chop and bow draw need new clips;
  monster crescents and the bow flash have no pictures checked yet.

## The rules core (`js/rules/`, pure — runs in Node, the server and the browser)

| Module | What it does |
|---|---|
| `farhold.js` | The one door to Farhold / Emberveil / Thousandvale code and `shared/format.js` (by path; never edited). |
| `data.js`, `boot.js`, `engine.js` | Load the data, build one `rules` object (Farhold's `Rpg` on Oathwild's balance, statuses, spell catalogue). |
| `attributes.js` | Point buy, level points, per-point values. |
| `sheet.js` | The character sheet: every number from attributes, classes, passives, talents, background, gear. |
| `classes.js` | Classes as masteries: unlocks, class points, ranks, paths, modifiers, capstones, `castRow`. |
| `spells.js` | The spell catalogue: reused rows + Oathwild's own, ranks, modifiers, targeting kind, power source. |
| `talents.js` | Talent points and rows. |
| `skills-use.js` | Non-combat use-skills (Sneak, Lockpicking, Pickpocket, Speech, Enchanting) and their effects. |
| `proficiency.js` | `canWear` / `canWield` with reasons in plain words; training enchantments. |
| `inventory.js` | Carry weight, durability, enchanting, the horse. |
| `levels.js` | The character record, XP, `levelUp`, respec. |
| `auras.js` | Buffs and debuffs on Farhold's statuses: stacking, ticks, cures, control, display data. |
| `combat.js` | The world sim for ≤ 10 players: weapons, spells, auras, monsters, pets, death, XP, loot, camps. |
| `casters.js` | Magic weapons: which wand / tome / staff style, sceptre swing or off-hand rider an item has (Thousandvale's caster forms), the attack plan, and its card with real numbers (`data/casters.json`). |
| `caster-attack.js` | Carries a caster plan out in the world sim with combat.js's own shapes: bolts, fans, chains, seeking, cones, beams, rings, lobs, forks, wards, lingering ground, riders. |
| `loot.js` | Individual loot per player, gold that must be taken, chests that refill per player. Loot tables by monster family (owner reports #172 / #177, 2026-11-28; `data/loot-tables.json` `families`, `tables`, `trophies`, `trophiesOf`): critters, beasts, people, goblins/orcs, the dead, spirits, plants, brutes + elite / boss by rank; a level-1 bandit ~10 gold (was 2-7), gear from ~1 kill in 3, elites/bosses always. Trophies = sellable goods that stack (full value at any shop, `js/game/gear.js sellPrice`). `bestRarity` / `shareBest` / `chestPeek` = the colour a body or chest glows in (`js/client/render/loot-bags.js`, the prompt's `data-rar`). Worn goldFind gear raises kill gold. No gold lost on death (#173). Tests `tests/rules/loot.test.mjs`; browser `tests/ui/loot-glow.mjs`. |
| `gear-power.js` | How strong gear is (owner 2026-11-27, "upgrades like D2"): item level grows the base (+12% weapon, +10% armour a level), rarity adds enhanced damage / armour (magic +20-40%, rare +45-75%, legendary +80-120%), tier words on the name (Steel / Tempered / Masterwork…), plate only from item level 4. Every item maker goes through it (`engine.js`). Knobs: `data/loot-tables.json` `power`; plan `docs/BRAINSTORM-2026-11-27-gear.md`; test `tests/rules/gear-power.test.mjs`. |
| `describe.js` | The one tooltip text model for spells, items, auras, talents, class nodes, classes, skills. |
| `world-state.js` | The shared saved world: flags, quests (per-player rewards), camps, chests, shrines. |

## The world (`js/world/`, pure) — details in `docs/WORLD.md`

| Module | What it does |
|---|---|
| `terrain.js` | The ground from `data/map.json`: heights (mesh = walked surface), rivers, marsh, graded roads, bridges and fords, biomes, forest, regions, level bands, walkable, reach on foot. |
| `scatter.js` | Trees and small decor, the same everywhere, clear of roads, water and footprints. |
| `encounters.js` | Camps and roam zones on top of the combat sim; bosses sized to the number of heroes (Guessed). |
| `quests.js` | Quests (shared progress, per-player rewards), NPC talk with choices, escorts, services, the quest log model. |
| `boot.js` | Loads map, placements, quests and NPCs; builds the terrain and the quest book. |

Data lives in `data/*.json` (each file's `_doc` says who reads it). `data/art.json` and `data/spell-visuals.json`
belong to the art and spell-visual helpers.

## Server and client (round 1, 2026-11-23)

| Part | What it is |
|---|---|
| `server/main.mjs` | Node + ws world server: dev 8661 (wss 8663), stable 8660 (wss 8662), `/status`, admin feed; saves in `saves/<dev|stable>/` (JSON, gitignored) |
| `server/hub.js` | Hello (device id or games.radgh.com account ticket → profile), characters, world list, create/join by code, reconnect keeps your hero 90 s, empty worlds saved and put away |
| `server/world.js` | One world: the 20 Hz combat sim, the ground check, camps + roam packs, quests, loot per player, talk, level-up, gear, shops, shrines, travel, respawn; per-player snapshots (units within 95 m) |
| `js/net/protocol.js` | The wire: message checks, rate limits, button bits |
| `js/game/ground.js`, `gear.js` | Shared by server and browser: where a body may stand (prediction uses the same check); equip rules, prices, gear → Tabard pieces |
| `js/client/` | `main.js` (the app contract), `screens/` (title, chars, creator, worlds, play), `play/` (camera + aim, prediction, HUD, minimap, touch), `render/` (view, world, actors, fx + Spell Kit, `caster-fx.js` = how each wand / tome / staff style looks), `ui/` (window kit = the playground UI Kit's windows + toasts in Oathwild's look, the ONE tooltip renderer `tip.js`, every window), `input/` (one binding table on the UI Kit's `createBindings`, keyboard/mouse/pad/touch; menu navigation is the UI Kit's `createPadNav`) |
| `ops/` | `oathwild` / `oathwild-dev` user units (linked, never enabled: `tools/game-servers.sh start oathwild-dev`) |

Controls (rebind in Settings → Controls): WASD move, mouse look (click the world), left click attack, F power attack, Space dodge, X sneak, R horse, E talk/loot/use/revive (hold), 1–8 spells (ground spells: hold to aim, release to cast), Tab target, B bag, C character, K trade skills, N level up, L classes, T talents, P spellbook, J quests, M map, Esc menu. No block key and no run: a shield blocks by itself (a chance on the sheet and the shield's card), and walking is quick (owner 2026-11-25). Controller: left stick move, right stick look, RT attack, A dodge, X use, Y power, B sneak, LB/RB + A/B/X/Y spells, Start menu, d-pad up horse. Phone: stick + drag to look, Attack and Dodge buttons (no Use button since 2026-11-26: the on-screen prompt is the use button — tap it to use, hold it to bring a fallen friend back), tap a person / remains / chest / shrine to use it (walks there when far), tap a ground spell then tap the ground. Mouse: with a free mouse, click a person / remains / chest / shrine.

## The ground, sky and light (2026-11-24, "the world looks MVP")

| File | What it does |
|---|---|
| `data/ground.json` | Every knob: the nine painted layers (surface, tint, metres per repeat, tone), biome → layer, how roads wear the ground, town paving (squares, cobbled streets, yards round buildings and yard props), the crops in each field, grass per quality. |
| `js/client/render/ground-plan.js` | Pure (node-tested in `tests/world/ground.test.mjs`): paints two splat maps (1 m a texel; 2 m on Low) from the biomes, fields, roads, towns and placements, and plans the crops + fences (proctown `cropField` / `fenceLine`, none on a road, in water or in a footprint). |
| `js/client/render/ground.js` | The ground mesh (the terrain's own grid, GRID SPLIT), its shader (up to nine texture layers mixed per pixel, rock by slope, a second larger sample on Medium/High so the repeat does not show), water, and the fields (swaying sheaves). Roads are worn into the ground, not laid on it. |
| `js/client/render/grass.js` | Grass tufts on the graphics card round the camera (one draw call; a slot per lattice square, Farhold/Thousandvale's idea), grown from the splat, standing on the drawn triangles, fading out at the edge, a few flowers. |
| `js/client/render/kit-props.js` | Pure (node-tested in `tests/world/kit-props.test.mjs`): every scenery piece without a GLB (98 ids: buildings, camp gear, shrines, stones, ruins, graves, chests, trees, rocks, plants) as unit-shape parts — proctown's set-piece kit (`propkit.js`), building kit (`buildkit.js` + `offices.js`) and Oathwild's own pieces in the same style — fitted to the art row's planned size (so placement radii and colliders still match) and turned so the front faces -Z like every placement. Gallery: `tools/kit-gallery.html` (`?group=building`); pictures: `tests/ui/kit-shots.mjs`. |
| `js/client/render/kit-draw.js` | Draws them: every placed piece in a 128 m tile goes into one InstancedMesh per unit shape (plus an unlit one for glowing parts); trees / rocks / bushes are baked to one low-poly mesh per kind (three variants) for the scatter; campfires flicker, the mill wheel turns. Cost check: `tests/ui/perf-kit.mjs --spot larkford` (draw calls + triangles; `--swap` serves older files for a before/after). |
| `js/client/render/tufts.js` | Leaf crowns as fluffy tufts (2026-11-24, owner: "trees look bad compared to Thousandvale"): each clump of a story tree is a ball of camera-facing tuft quads (the stylized "fluffy tree" technique — douges.dev / Pontus Karlsson, three.js forum), normals out of the clump, a painted dense leaf / needle tuft picture, a depth material for tuft-shaped shadows; conifer tiers as rings of needle tufts. Same full crown on High / Medium / Low (counts change, never flat cards). Gallery: `tools/tree-gallery.html`; pictures: `tests/ui/tree-gallery-shot.mjs`, `tests/ui/tree-shots.mjs`; test: `tests/world/tufts.test.mjs`. |
| `js/client/render/view.js` | The painted sky (gradient, sun + glow, drifting clouds), warm sun + cool sky fill, horizon-coloured fog, shadow box that moves in whole texels (no crawling edges); soft shadows on High. |
| `img/ground/*.webp` | The layer pictures, baked from highdef-3d's painted surfaces by `tools/bake-ground.mjs` (run it after changing `layers`). |

Check: `node prototypes/oathwild/tests/ui/ground-probe.mjs --quality low|medium|high [--phone] [--at x,z]` (draw calls, triangles, forced frame time, who draws what, shader errors, a picture) and `tests/ui/look-shots.mjs --tag ground`.

## The air, light and life (environment round, 2026-11-24)

Owner's guide (`oathwild-environment-guide.md`, written by another thread without the code) → what was built:

| File | What it does |
|---|---|
| `js/client/render/atmos.js` | Height mist (pools in low ground) and drifting cloud shadows on EVERY fogged material, by wrapping `Material.onBeforeCompile` once (each material keeps its own hook and program identity). Numbers: `ATMOS.set`. |
| `js/client/render/post.js` | After-effects per quality: Low none; Medium bloom (half size, only the brightest) → tone map → grade + vignette → SMAA; High 4× MSAA + GTAO ground-contact shade (read from the scene pass's own depth since P1 2026-12-05) + the same. The grade is a LUT written as numbers (warm highs, cool shadows, calmer greens, barely lifted blacks). |
| `js/client/render/view.js` | Late-afternoon sun (~28°, warmer), image-based light baked from our own painted sky (PMREM; no HDRI download), distant hill rings inside the far plane, Look numbers from `data/tuning.json` applied live (`?tune` panel, group Look), `?envoff` = this round switched off (before/after), `?tone=agx` to compare tone mapping. High: one wider 4096 shadow box (80 m) instead of cascades (CSM replaces material hooks and adds a shadow pass per cascade). |
| `js/client/render/ambient.js` | Dust motes, falling leaves from nearby crowns, chimney smoke (tops found by kit-draw.js), bird flocks, butterflies over meadows, and the ambience bed for where you stand (forest / town / marsh / wind, `sfx` library). |
| `js/client/render/contact.js` | A soft contact shade under every building, prop, shrine and chest, tilted to the slope (one instanced draw). |
| `js/world/scatter.js` `understory()` | Shrubs at tree feet and a stepped wood edge (saplings → shrubs → meadow); drawn by trees.js with leaf tufts (the kit's bush balls became tuft shrubs too); client only, walk-through, 0.15 s. Test: `tests/world/understory.test.mjs`. |
| ground | Big straw/deep-green colour patches on grass (`ground.js`), leaf litter painted under every crown (`ground-plan.js paintGround({ trees })`), rippling water that reflects the sky (Medium/High). |
| tufts | Backlit leaves glow with the sun's colour when you look toward it. |
| quality | First visit picks a tier from the graphics chip's name + a short measured chip test, starting low; an automatic pick steps down while slow and up once at a loading screen (section "Runs cooler", `render/frame-pace.js`); `?quality=low|medium|high` for one visit. |

Measured (2026-11-24, `tests/ui/env-shots.mjs`, Medium): the first tune washed out (saturation −20-40%: valley mist veiling whole towns, bloom below the sky's brightness, lifted blacks) — retuned: bloom 0.1 above 1.15, mist 0.0012 max 0.22 in the lowest 4% of the land, no lift, saturation ×1.12, contrast ×1.1, sky light 0.3; after ≥ before on saturation in the field and valley views. High: GTAO blend 0.35 (0.55 left woods near black), god rays faint by design (`RAYS`). Phone Low: 139-159 draw calls, ~400k triangles (decor and trees grouped bigger, one look per species, shrubs merged, understory 30%).
Check: `tests/ui/env-shots.mjs [--quality] [--tag] [--extra envoff] [--only views] [--pitch -0.5]`, `tests/ui/ambient-shots.mjs` (smoke, building base, under a tree; chimney count) — six fixed views + brightness / spread / saturation /
clipped numbers per picture (a washed-out picture has a high mean, low spread, low saturation).
Not done from the guide, on purpose: §8 spending (needs the owner's OK), ez-tree (big-leaf rule 74; tufts instead),
three-csm (see above), KTX2 texture compression (see the round's notes), @takram atmosphere (our painted sky + matched fog).

## Towns on the House Kit's planner (2026-11-30 — owner: "yes to updating oathwild")

The towns are planned by the House Kit's own town planner now (its round 4; owner's complaint that started it: "cramped
alleyways with no front yards, houses right up next to the road, signs … don't reach out from the house very far … not
a good indicator between houses and marketplaces"). `js/world/town.js` keeps the things only the game knows — its
curved streets, hills, river, fields, landmarks, people's spots, quest things — and asks the kit to lay out every
street (`housekit/js/layout.js planStreet` with the knobs added for it: `pts` for a curved street, `fit()` to refuse a
plot, `cells` per street, `coreAt`, `lane: false`), the market square (`planMarket` with `fit()` and `centreAt`) and
the town wall (`housekit/js/castle.js describeCastle`).

| Town | What it got |
|---|---|
| Larkford | Every home behind a front yard (picket fence / hedge / low wall, an open garden gate, a flagstone path to the door, flower beds and benches), a fenced back yard, terraces in the middle with cart-wide alleys, detached houses toward the edge. **Market square** on the old square pad: flagstone paving with a kerb, the fountain where it always stood, 9 striped stalls kept off the four roads that cross it, lamps, crates and sacks, 4 shops facing in (shop fronts with counters and awnings). The Shopkeeper, the Weaver and the Locksmith stand behind stalls nearest their old spots (towns.json `market.traders`; npcs.json kept in step). The high street east and west of the square (`lark_road`, `lark_west`) is a **market street**: shops right behind a paved apron. **No wall:** the west fields reach the houses and the tower terrace stands at a field's corner, so any wall line runs through a field (tried palisade and stone, every seed and slack). 35 buildings (was 47 — every home now has its yards). |
| Thornwatch | Front and back yards (smaller: front 2-2.6 m, back 2-4 m, it is a small hill town). A **stone town wall** (kit style `town`, 370 m, 20 towers, 5 gatehouses: the East Road both ways, the Grove Trail north and south, the South Wilds track); the road junction east of the town is taken inside the wall so the East Road and the South Wilds each leave by their own gate. No keep: the kit's keep went to the highest free ground 90 m west and dragged the wall with it. 10 buildings (was 15). |
| Crossbrook, Fernstead | Front and back yards (front 2.2-3 m, back 3-4 m). **No wall:** a palisade would cross the monsters' roam zones next to them (the riverbank raccoons; the eastern glades, whose circle reaches the houses) — a wall is left off when it would. 9 and 8 houses (were 12 and 10). |
| Ashfield Crossing | Front and back yards from the same planner. No wall (tried: the line crosses its fold track away from a gate or a roam zone). |

How a wall is checked (`planWalls`, towns.json `walls`: `style`, `seed`, `outline`, `junction`, `junctionReach`,
`gate`, `keep`): the wall goes round every house with its yards, the market, the people's spots, placed things and the
road junctions just outside; every road and farm track that crosses it gets a gatehouse whose passage is the widest road
+ 0.8 m (walkers and travellers pass between the jambs). It is **left off** (`P.why['walls:<town>']` says why) if any
piece or step would stand in water, a field, on a road away from its gates, on a bridge, in a house or yard, on a placed
thing or a person's spot, at the arena, across a camp or roam zone, or with a camp inside it. Its boxes join the town's
colliders (server = browser, `townWall` = the part); scattered and town trees keep off it (`edits.js sceneryWithEdits`).

Tests: `tests/world/town-r4.test.mjs` (every home: a front yard 2 m+, its gate on its street, a gate drawn, the house
2 m+ from every street, the path to the door clear; back yards; alleys a cart wide; Larkford's square: fountain in
place, stalls off every road and out of houses and solid, shops facing in, traders behind a stall, outside every
collider, npcs.json in step; the market street; walls: every road near a walled town walked every 0.5 m on its middle
and both edges never meets the wall, nothing in water or a field, every house inside; same data = same plan), and the
older town / town-kit / ground tests unchanged but for Larkford's count (38+ → 34+: roomier on purpose) and "every door
opens onto a street" reading the garden gate. Villagers walk street → gate → door. Pictures: `tests/ui/town-shots.mjs
--gpu` (the PC's GPU on Windows), `tools/town-preview.mjs --pad 45` (the wall from above).

Cost (Node count of the town meshes, 48 m chunks = draw calls, whole Vale): 36 → 37 chunks (the Thornwatch wall's east
side), 10.6k → 13.8k kit parts (front fences, paths, the square, the wall); in the browser (Medium, GPU, every town and farm of the Vale)
the town meshes are 37 draw calls and 293k triangles (`town-shots.mjs` townStats; one material, one mesh a 48 m chunk).

## Towns (town round, 2026-11-25 — owner: "the town is still very empty … just tiny houses plopped onto a flat area")

Streets first, then the houses that line them (lessons rule 76). Larkford went from nine 6 m houses on a 120 m disc of
flattened dirt to 57 terraced houses along a high street, a ring lane, West Street up the hill and two alleys, with
back yards, a market square, terraces and townsfolk; Thornwatch got 13 log cabins along two lanes.

| Part | What it does |
|---|---|
| `data/map.json` | The towns' own streets are real roads (`town`, `surface` cobble / dirt, a short `shoulder`), so grading, paving, tree clearing and walking read them. A town keeps `relief` of its hill (Larkford 60%); `pads` are level terraces (the square, the shrine yard, the tower terrace); `front: true` = houses face that square. |
| `data/towns.json` | Per town: the street rules (house widths / depths / storeys in 3 m kit cells, shop fronts), work `spots` for townspeople (where they stand, which way they look, their routine), stalls, props, villager `stops`; `idles` = the work routines (shopkeeper, smith, innkeeper, minstrel, priest, guard, trainer, mage, groom, crafter, watcher, elder). |
| `js/world/town.js` | The planner, pure, run by the server (colliders) and the browser (drawing): terraced houses on every frontage (an alley gap every 3-6 houses, the town's edge spaced out), each tested along its whole footprint against every street, square, placed thing, person and other house; floors above the ground under them (stone plinths on the slope); fenced / hedged / stone-walled back yards with clutter and vegetable beds; lamps; terrace walls where a pad stands over the ground; a few big trees in open ground whose crowns clear every roof; the street network and each villager's walking loop. |
| `js/world/townsfolk.js` | (2026-12-04, K5) The villagers' days on the Schedule Kit (`shared/schedule.js`): each town's plan → a kit town (doors + garden gates, the market's stalls and fountain, street benches and wells, `towns.json` stops; routes on the street graph, kept right), residents only (the named townspeople stay server units). The world clock → a 07:00-21:00 day (no night yet) at 0.25 game minutes a second; everyone is home when it turns. `js/client/play/villagers.js` draws them (Crowd Kit near the hero, hidden inside; heavy rain / storm from the weather view sends them in); road travellers keep their loops. Same clock = same place for every player; the server sends nothing. Tests: `tests/world/townsfolk.test.mjs`. |
| `js/client/render/town-draw.js` | Draws it: Kenney Fantasy Town Kit wall pieces storey by storey (windows, shutters, doors, half-timber bracing by style: timber / stone / plaster / wood), roofs made here from the wall rectangle (they cannot disagree with the walls), plinths, doorsteps, smoking chimneys, shop awnings and banners, fences, hedges, stalls, the fountain, lamps, Survival Kit clutter. Each house's plaster / roof / timber colour comes from swatches painted into the kit palette's empty top row (texture coordinates moved per house) — one material; one merged mesh per 48 m chunk (Larkford: 20 draw calls). |
| `js/client/play/villagers.js` | Nameless townsfolk ("Villager") walking their loops on the wall clock (every player sees them in about the same place, nothing sent by the server); they linger at stalls, the fountain, doors; never units, talk targets, tap targets or name tags; step aside for a hero (drawn only). 4 / 10 / 14 by quality; they give bodies up first when bodies run short. |
| `js/client/screens/play.js` | Townspeople play their routine at their spot, turn to a hero within 4.5 m, talk while their window is open. |
| `js/game/ground.js` | Houses, stalls and terrace walls are solid boxes (a step into one is refused; someone inside one from an old save walks out); town trees and the fountain are solid circles. |

**House Kit buildings, cultures, farms (2026-11-29, owner: Larkford's landmarks → the kit's; a kit culture per town; #179
#182 #183).** Every town building is a House Kit building now: a `placements.json` building with `kit` (`{ kind:
'inn' }`, `{ type: 'cottage', cells, style }`, …; written by `tools/place-world.mjs`, which nudges each one as a BOX
clear of roads, water and other things) is made a kit house at its spot and turn by `js/world/town.js kitBuildings`,
solid by the kit's own `houseBoxes`, drawn with the towns; the premade inn / smithy / watchtower / cottage / lookout
models are no longer placed anywhere in a town (their `art.json` rows stay for the kit-props gallery). Larkford: the
Fiddler's Rest (kit inn, nudged 3.5 m south off the inn yard and the alley), the smithy (its bay closed by a stone
counter — Ulla works at the anvil in front), the stable, Lark Tower, the Elder's house, a new **Brightwater Chapel**
behind the shrine yard, and **Larkford Mill** with its wheel on the river bank; Thornwatch's lodge (a long house),
cabins (cottages), stores and lookout (a wooden kit tower); Ashfield's inn, chapel, gravedigger's hut and candle shop;
the shepherd's hut and Watch Knoll tower. Each town names a kit `culture` in `data/towns.json` (Larkford **vale-town** =
exactly its old look, Crossbrook timber-village, Thornwatch stone-town, Fernstead forest-hold; Ashfield stone-town, the
arena court market-town): its styles, fences, yard clutter and colours, unless the town gives its own. About a third
of houses are a kit one-storey type (cottage / workshop / long house; every one-storey house has one). Farms
(`planFarms` → kit `planFarm`): kit fence all round each field, an open gate where it comes nearest a road, a worn track
to that road (`P.tracks`, painted by `render/ground-plan.js`), a kit hay store outside the fence by the gate; roadside
scenes never land in a field. #178: the terrain keeps the ground 15 cm under every bridge deck, using the kit's
`bridgeGroundClear` rule (`tests/world/bridges.test.mjs`, every map). Tests: `tests/world/town-kit.test.mjs` (walk at every wall of every kit building; work
spots outside, at the door, not in it; cultures; one-storey share), `tests/world/ground.test.mjs` (farms).

Checks: `node --test tests/world/town.test.mjs` (crowded, nothing on a street / square / water / another house every
0.5 m, every door on a street, floors span the hill, walls stop a walker, villagers never walk through a house or the
fountain and their loops close, spots clear and kept in step with npcs.json, trees clear of roofs, spawn and shrines in
the open, same data = same town); `node tools/town-preview.mjs [--town thornwatch]` (the plan from above, pure Node);
`tests/ui/town-shots.mjs [--house N] [--only aerial,square]` (street level + aerial pictures, the town's cost).
Art: `playground/assets/kenney/` (CC0, credits in `shared/credits.json`).

**Ideas for fuller towns (the brainstorm, 2026-11-25).** Done this round: streets drawn first with houses lining them
as terraces; alleys between terraces into the back yards; the hill kept (plinths, steps, terraces with retaining
walls); back yards with fences, hedges, walls, woodpiles, crates, vegetable beds; 1-3 storeys with gables both ways,
smoking chimneys; shop fronts with awnings and banners and goods at the door; a market square with stalls, a fountain
and benches; lamps along every street; big trees in the open ground; villagers walking and townspeople working.
Next (not built yet): walk-in interiors for the inn and shops; a palisade with a gatehouse at the bridge; a mill race
through town with footbridges; market day (more stalls and a crowd at set hours) and evening (lamps lit, villagers
go home); animals (chickens in yards, a dog, horses at the stable); hanging trade signs, window boxes, ivy; jettied
upper storeys and balconies, an alley that passes under a house; worn steps, puddles, cart ruts, moss on old roofs;
smithy hammering and market chatter in the town's sound; a tall landmark (a temple spire) that shows from afar.

## Tests and tools

- `node --test prototypes/oathwild/tests/rules/*.test.mjs` — 145 tests: purity, drift guard (pins every borrowed
  number), class trees, level 1→10 for every round-1 class and several mixes, plate rules, ranks, tooltips (no NaN,
  no long decimals), individual loot, auras, use-skills, world state, combat bots (every class wins a level-matched
  fight), co-op camp clear, death/revive, forms, summons, taunt, sneak, leash, horse, same seed = same fight.
- `node --test prototypes/oathwild/tests/world/*.test.mjs` — 35 tests: the map, placements, the quest engine and a
  campaign bot that plays all 23 quests from level 1 to 10 alone (warrior, cleric) and as a group of three.
- `node --test prototypes/oathwild/tests/net/*.test.mjs` — the server: join, move, water stops you, sprint, fights, individual loot, spells, quest sharing, a whole quest with per-player rewards, level-up, gear, save/load, reconnect, protocol; and a 3-player co-op test through the real server process.
- `tests/rules/casters.test.mjs` (30) and `tests/net/casters.test.mjs` (3): every wand / tome / staff style, the
  sceptre and each off-hand rider hit what their card says; the attack's events, the bolt's look and a lob's
  crosshair point go through the real server. `tests/ui/caster-shots.mjs` photographs every style firing
  (test-results/oathwild-casters/, dev-only `devGear` holds a styled weapon).
- Browser (one at a time, needs oathwild-dev): `node prototypes/oathwild/tests/ui/smoke.mjs [--phone]` (title → hero → world → walk), `tests/ui/controls.mjs` (keys, mouse, mocked controller change the game), `node tools/walk-screens.mjs oathwild` (every screen, desktop + phone, `tests/walk.mjs`).
- `node prototypes/oathwild/tools/map-preview.mjs [--text]` — draws `docs/map-overview.png`; `tools/place-world.mjs
  --write` rebuilds `data/placements.json` from its layout.
- `node prototypes/oathwild/tools/sim-levels.mjs [--fight] [--class paladin | --plan warrior,cleric,… | --all]` —
  every number per level for tuning.
- `node prototypes/oathwild/tools/pin-drift.mjs` — re-pin the borrowed numbers after reviewing a change in
  Farhold / Emberveil / Thousandvale.
- `node prototypes/oathwild/tools/classes-md.mjs --write` — regenerate the trees in `docs/CLASSES.md`.

## History

- 2026-12-28 (found by Far Wilds C4's long-session check) — `js/client/render/free-body.js`: when an actor goes, a monster's / mount's / form's body frees what its clone owns on the GPU (its skeletons' bone textures, tinted material copies, hand weapons) — they were never freed (~30 bone textures a dungeon in Far Wilds); a body that finishes loading after its actor went is freed at once; stand-ins share their capsule and head shapes per height (two new shapes an actor before). Nothing changes on screen.
- 2026-11-30 — towns on the House Kit's town planner: front yards with gates and paths, back yards, cart-wide alleys,
  detached edges, Larkford's market square (traders behind stalls) and market street, Thornwatch's stone town wall with
  five gatehouses; walls left off where they would cut fields or monster grounds. See "Towns on the House Kit's planner".

- 2026-11-29 — loot round (D6/D7): own weapon affixes, weapon kinds, uniques and sets, every printed affix wired (about
  40 `cond_*` / `initiative` / `cooldownReduction` rows did nothing; Farhold's strike-time ones also ran off a stale
  effect cache after any gear change), the damage-per-second compare. See "Loot".
- 2026-11-26 — textured trees only, no Use button, one monster at a time (owner: "Where did these low poly mvp trees
  come from? Unacceptable … They sit too low and block view of enemies", "Why is there a use button", "every enemy I
  have seen has been in a pack of 5 or more … I can barely fight 1v1"). Trees: Low / Medium used to draw the trees
  they thinned out as the flat vertex-coloured kit pine / oak (#132's invisible-collider fix); every tree now goes
  through the storybook renderer at every setting (`render/world.js`; hand-placed tree props too), and the kit
  instancer refuses a tree id. Spruce / fir skirts start higher and willow curtains are half as long (lowest leaves
  ≥ 5 m as drawn); tufts within 7 m of the camera dissolve (`tufts.js` NEAR_FADE). Low at the Blighted Grove: 217 → 230
  draw calls, 608k → 812k triangles (perf-kit). New rule: lessons rule 77 "No untextured models" — checked by
  `tests/world/textured.test.mjs` (art.json rows textured or grandfathered; kit-props may not grow). Phone: the
  on-screen prompt is the use button (tap = use, hold = revive); Dodge is a round button against Attack. Monsters:
  camps laid out as small groups 28 m apart with a 12 m notice (`tools/place-world.mjs` CAMP_GROUPS writes
  regions.json), roam spots spaced by notice + wander, roam notice ≤ 16 m, fighters' packs roll 1 / 2 / 3 at
  65 / 27 / 8% (combat.json `packOdds`, `encounters.js packSize`). Encounters (`tools/pack-sizes.mjs`): before 13% one
  monster, 19% five or more (the barrow 18); after 83% one, 17% two, 0.5% three, none bigger. Check:
  `tests/world/packs.test.mjs` (sizes, boss guards, kill quests finishable).

- 2026-11-25 — wildlife round (owner: "Rings should be easier to equip … When everything is looted, automatically close
  the popup. Include group/aoe looting like thousand vale. There is too few enemies in the world, except for large packs
  of goblins I cannot kill. Where are all the wild life? … Keep filling out the world"). Jewellery never asks a level
  (`proficiency.js levelGate`). Area looting: one window for every body of yours within 10 m (`server/world.js
  lootGroup`), Take all / Take gold sweep them, emptied bodies cleared, the window closes itself (`win-loot.js`;
  `tests/net/world.test.mjs` area looting). Wildlife: Quaternius CC0 animated animals (`playground/assets/quaternius/
  animals`, `data/critters.json`, `js/client/render/critters.js`) as red deer, wild horses, raccoons, sheep, hens, cows,
  a field bull, barn rats, cave bats (`data/monsters.json`, `temper` skittish / defensive / hostile); every creature with
  nobody to fight wanders and grazes round its home (`combat.js wanderStep`, combat.json monsters.wander*); 23 new roam
  zones (40 in all). Camps of 5+ split into pairs on a ring with the boss in the middle and a shorter notice
  (combat.json `campGroups`; replaced 2026-11-26 by hand groups of one or two); the Goblin Warren laid out by hand (pickets, shamans, warchief). Hamlets Crossbrook and
  Fernstead (map.json places + towns.json, the town planner); travellers on the long roads (`town.js planTravellers`).
  Checks: `tests/ui/wildlife-shots.mjs`.

- 2026-11-25 — town round (owner: shops buy on a tap on phones; names → jobs; "the town is still very empty"; enchanting
  as the player's trade skill; motionless town; shopkeepers' spots + idles; "brainstorm … detailed terrain, realistic
  paths and alley ways"). See "Towns" above. Shops and repairs: tap = look (the one item card) + a separate Buy / Sell /
  Repair button (`win-shop.js`, `win-services.js`, test `tests/ui/shop-buy.mjs`). Trade skills: `win-trade.js` (K, ☰,
  HUD), works anywhere but mid-fight (`tests/net/trade.test.mjs`). People: only the main story's five keep names
  (`tests/world/npc-names.test.mjs`). Phone fix reported mid-round ("can no longer press my first action ability"):
  the drag-to-look layer covered the lone centred slot; the bottom bar now sits above the touch layer
  (`tests/ui/phone-slots.mjs`, real touch taps, warrior + mage; lessons rule 15 sharpened).
  Then (owner, phone bag: "This tooltip is about 5% of what it needs to be … Reduce level requirements, gear should
  mostly be based on stats requirements and feat requirements"): the bag panel draws the whole item card inline
  (`win-bag.js`, `tip.js itemCardHtml`); requirements are data (`data/proficiency.json attrNeeds`: an attribute — or
  either of two, so hybrids wear their kind of gear — per armour tier / weapon type / shield, + 1 per 4 item levels;
  training as before; a level only on rare and better, item level − 3/4) read by `proficiency.js itemNeeds / canWear`
  (one rule for the server, the bag and the card); the card lists each requirement against what you have.
  `tests/rules/gear.test.mjs` checks every base class can meet its own gear's needs at level 10.

- 2026-11-24 — tap the world + creator pages + trees (owner: "I cannot click to interact with npcs or loot corpses on
  mobile … cannot click to revive at the shrine … class selection after customization on its own screen … view the
  skill tree … background and attribute pages separate … trees look bad compared to Thousandvale"). Tapping (phone) or
  clicking with a free mouse on a person, remains, chest, object or shrine uses it, walking over first when out of reach
  (`play.js` `interactables` / `pickAtScreen` / `reach`); the prompt is a button (phones: above the action buttons); the
  fallen panel sits above the touch look area (it covered Wake at the shrine) and is built once. Creator: Look → Class
  (the class's whole tree, `win-classes.js` `treeHtml` preview mode, real numbers from a draft hero) → Background →
  Attributes (starting numbers). Trees: two causes — the story trees were built ~12 m and SCALED to 18-50 m, so their
  leaf cards became house-sized single leaves; and one detail level for all distances meant Low (every phone) drew the
  far two-card clumps beside the hero. Leaves are now fluffy tufts (`tufts.js`). Low costs ~12% more triangles than the
  old flat cards (ground-probe, phone, Low). Phone HUD: Tap hints from the start, an Attack button, no empty slots.
  Checks: `tests/ui/tap-interact.mjs [--desktop]` (NPC, prompt, far chest walk-to, wolf remains, Wake at the
  shrine — real touch taps), `tests/ui/creator-shots.mjs [--phone]`; dev-only `devDown` / `devDummy hp`.

- 2026-11-24 — Thousandvale's magic-weapon itemization (owner: "wands and tomes having special attacks"): 13 wand
  styles, 4 tome forms, staff styles and element spells, sceptres that swing their element, off-hand riders (Echo,
  Burst, Ward, Siphon), named casters, a `magic` loot kind and two shops; each style drawn with the Spell Kit; cards
  from the same plan the sim fights. Also fixed: a scheduled job's ground point overwrote its due time, so the
  landing hit of every ground-targeted spell was silently dropped (a lingering zone it leaves still worked).
- 2026-11-23 — round 1, rules core: 27 classes consolidated from Farhold / Thousandvale / Emberveil (8 base, 13
  advanced, 6 specialty), mastery trees with ranks and modifiers, attributes, talents, non-combat skills, plate and
  other training, auras, the world sim, individual loot, tooltips, world state; 145 tests.
- 2026-11-23 — round 1, world content: a hand-shaped map of Brightwater Vale and Thornmere Wilds (rivers, marsh,
  roads, four crossings, level bands), Larkford and Thornwatch, 11 camps, 17 roam zones, 7 shrines, 10 chests, 34
  people with trainers for every round-1 class, the main thread (8 quests, a boss in each region, a hook north) and
  15 side quests; 35 world tests including a level 1-10 campaign bot.
