# Wyrmroad — plan

Side-scrolling 3D beat 'em up with Tabard heroes (Chibi 2.6 until Round 3 — owner 2026-12-16: "get rid of old chibi
system and optimize our use of tabard instead"), melee + magic (Thousandvale-style classes), an evolving story with
twists, new weapons and armour along the way, and co-op for 1–4 players on one screen or online.

Owner's ask (2026-11-20): "Build a side scroller beat em up with multiplayer local or online using chibi 2.6 models
with melee and magic like thousand vale with an evolving story and a few twists that you get new weapons and armor
you design everything"

## §0 Owner rulings and Claude's decisions

Owner: "you design everything" — so every choice below is Claude's and is listed on the round card's **Guessed** line.

| Question (genre sheet "choices that shape the pitch") | Decision |
|---|---|
| Players | 1–4: local co-op on one screen (keyboard halves + controllers) AND online co-op (room server, one player per device). Solo has an optional bot partner. |
| Stakes | Three lives per chapter; a lost life puts you back in on the spot after 3 s. In co-op a downed hero can be revived by a partner first. Out of lives → retry from the last fight (never the whole chapter). |
| Growth | Levels (health, power; the one class spell grows at levels 4 / 8 / 13 / 17; Defend upgrades at 3 / 7 / 13) + gear (weapons and armour, shown on the body) + weapons picked up from the ground for a few swings (genre staple). Round 3 (owner 2026-12-16): no mana, one spell per class. |
| View | 3D street at a fixed side angle (`follow2d`: side view with a strip of depth to walk up and down). |
| Feel | Heavy-ish arcade: punchy 3-hit combos whose last hit knocks the enemy back, lane-align so a swing never misses by a hair. Round 3 (owner 2026-12-16: "too long spent waiting for enemies to get up"): four buttons, far fewer knock-downs — one floor per blow, short time on the floor, no floor chains. |
| Genre lead | Beat 'em up leads crowds, combos and stop-and-go; the RPG half leads levels and gear; the brawling stays simple. |

### Round 3 rulings (owner 2026-12-16 — the whole request is quoted in `agent/wyrmroad-r3-checklist.md`)

| Ruling | What it means in the game |
|---|---|
| Four buttons | **Light, Heavy, Spell / Action, Defend** (+ the menu). Jump, dash, grab, Breaker and the second spell are gone. Spell / Action is the class spell, or the thing in reach (pick up, talk, use). Defend = block with a shield off hand, else a dodge roll. |
| One spell per class | Ground Slam, Shadow Step, Fireball, Holy Light; no mana — the spell charges by itself and faster as hits land; it grows at levels 4 / 8 / 13 / 17. Trinkets (charms) replace it (8) or change it (6). |
| Four gear slots | Armour (one whole set), weapon, off hand (decides block or dodge), trinket (the spell). Old saves fold their seven slots into four. |
| Far fewer knock-downs | One floor per blow, a short time on the floor, no floor chains (`tools/kd.mjs` budget: ≤ 12 % of an enemy's life unhittable, ≤ 8 knock-downs a minute). |
| Fights of ~12 | Squads with a named officer marching in as formations; every kind runs a fixed pattern; one wind-up per hero per beat; volleys together. Game-standards §13.4 ("never packs of five") does not apply to beat 'em ups (D9). |
| Choices with a price | Twelve choices, each option a gain AND a cost in numbers (`data/choices.json`); spare-or-finish bosses change later scenes. |
| Tabard only | No Chibi anywhere; heroes and story people are Tabard, enemies fal / Model Library bodies, giants built from the kits. |
| **No dragons, no wings on the wyrm** (owner: "Dragons would not go well") | **Ossmara is a wingless stone serpent** — the land itself, a spine of mossy boulders and rock shards that rises from the earth behind the street; her "sky fire" is fire bursting up through cracks in the road. The Brood Mother is the **Imp Queen** with ash imps; the fal drake became the Ashback Boar and the wyrmling the Spine Stoneling. No dragon body, no wing on the wyrm and no dragon word in player text (hd-models test refuses the drake). |

**Lead calls on the owner decisions (2026-12-16; the owner can overrule):**

| | Decision |
|---|---|
| D1 Revive | Automatic: stand beside a downed partner (a button would steal the spell at the worst moment). |
| D2 Mana | Gone; the one spell charges from time and from landing hits. |
| D3 Model Library troops | Yes — the free Meshy troops are fodder (bandits, cultists, zombies, skeletons, lizardfolk bog folk), holding painted fal / Tabard props. |
| D4 Ossmara + Brood Mother | Owner: "Dragons would not go well" → the stone serpent and the Imp Queen above (no paid models). |
| D5 Street look | The toon shading is dropped; streets are the kits' painted look (House, Tree, Biome, Water, Fauna Kits). |
| D6 Controller | A Light, X Heavy, Y Spell / Action (RB too), B Defend (LB, LT, RT too), Start the menu. |
| D7 New screens | Yes: "Just watch" seats online, My games (stats), an insights log. |
| D8 How much new story | Two Act I chapters (Fenmere Crossing, The High Pass), one more on each Act II road (Glowroot Hollow, Gallows Moor), four side paths (Tide Caves, Bone Fields, Petrified Wood, Frostwood). |
| D9 Game-standards §13.4 | Overridden for this beat 'em up (12-enemy fights); the standards say "beat 'em ups excepted". |

**Look (art direction, guessed):**
- **Mood:** a storybook kingdom gone rough — warm lantern light against cold blue dusk.
- **Camera and scale:** perspective camera from the side, slightly high (≈12°), heroes ~1/5 of screen height on desktop.
- **Shapes:** painted low-poly Tabard heroes; angular, spiky enemies of the Lantern Order; the kits' painted streets.
- **Values:** heroes and enemies brightest; backdrop layers fade toward the sky colour with distance.
- **Palette:** heroes warm (gold, red, teal accents), threats in sickly lantern-green and black iron, ground earthy
  brown/grey, accent amber. Shadows cool blue, lights warm.
- **Detail:** on characters, weapons and breakable crates; kept out of the far backdrop.
- **Rules:** painted materials everywhere (Round 3, D5: the toon street look was dropped), soft outline on characters only (High / Medium).
- **Signature:** the Wyrm's spine — a stone ridge that runs along the horizon in every chapter and gets closer (and
  starts to move) as the story goes on: Ossmara, a wingless serpent of stone, moss and roots.

## Story — Act I (8 chapters since R7, 3 twists). Acts II and III: docs/STORY.md

Kingdom of Halvenmark. The old road east, the **Wyrmroad**, runs along the spine of a stone wyrm that fell asleep
before anyone remembers. Each village along it keeps a **bell-stone** in its square.

1. **Millbrook** — the Rook Gang raids your village at dawn and steals its bell-stone. Brother **Aldric** of the
   Lantern Order (the kindly old priest who taught you to fight) sends you after them. Boss: **Grell the Hook**,
   Rook Gang lieutenant. He escapes with the stone, shouting that you "don't know who you're working for".
2. **Thornwood** — you chase the gang into the forest; wolves and gang scouts. The gang's pay chests carry the Lantern
   Order's seal. Boss: **Maud of the Briars**, a hedge witch who fights with thorns and fire and warns you the stones
   are "the only thing holding it down".
2½. **Fenmere Crossing** (R7, 2026-12-17) — the gang moves the stones by water at night: a causeway over the fen,
   smugglers and bog folk, Hobb's ferry (pay his toll or fight his crew). Boss: **Hobb the Ferryman** (pole sweeps, a
   boat hook that pulls you in). He names who pays: Captain Vessa, at Saltmere.
3. **Saltmere Docks** — **Twist 1:** the Rook Gang aren't thieves for profit. Grell has been hiding the bell-stones
   from the Order. Order soldiers raid the docks to take them. Boss: **Captain Vessa** of the Lantern Guard. Grell
   joins you (an ally who fights beside you in chapters 4–5 if you are alone).
4. **Greyspire Abbey** — **Twist 2:** Brother Aldric is the **Lamplord**, the head of the Order. He sent you out so
   you would fetch the stones for him. He takes every stone and the Abbey's lantern golem is set on you. Boss:
   **the Lantern Golem**.
4½. **The High Pass** (R7) — the stones go up to the Spine on the Order's mule carts: a snowy pass, caravan guards in
   shield walls, zealots. Boss: **Brother Halloran**, caravan master (shield wall, lantern beam). At the top: cut the
   caravan loose or take its strongbox.
5. **The Spine** — the stones are lit; the wyrm wakes and the road itself moves. Fight the Order's zealots along its
   back while the ground shakes. **Twist 3:** the wyrm isn't the danger — it was chained here, and the bell-stones are
   its chains. Aldric wants to bind it to his lantern. Boss: **High Zealot Corwen**.
6. **Crownhollow** — at the wyrm's head, Aldric, swollen with lantern fire, fights you. Beat him and choose to break
   the last chain; the wyrm rises and flies, and the road is just a road. Final boss: **the Lamplord** (two phases).

**Choices with a price (R7, owner 2026-12-16: "Choices could effect outcome or grant benefits for trade off"):** twelve
choices (data/choices.json, js/sim/choices.js, docs/STORY.md "Choices with a price") — spare a beaten boss or take
their gear, keep a purse or give it back, take a thorn-mark, pay a toll or fight, ring the Blood Bell — each shown on a
designed card with what you gain (green) and what it costs (red) in numbers.

Story is told in short scenes before/after chapters and mid-chapter **banter lines** (two-line speech boxes at the
top, never over the fight). Each scene is 3–8 lines, skippable, readable by controller.

## Heroes (4 classes, melee + magic)

**Four buttons** (round 3, owner 2026-12-16: "simplify controls to just four buttons"; checklist
`agent/wyrmroad-r3-checklist.md` R1):
- **Light** — a 3-hit combo; the last hit knocks the enemy back and staggers it (no knock-down).
- **Heavy** — slow and strong: breaks a raised shield (the guard is broken, a long stagger), knocks one enemy down.
  With a road weapon in hand it throws it.
- **Spell / Action** — what is in reach first (talk / use a spot — the choices of R7; a road weapon at your feet:
  pick it up), else the class's one spell. The spell charges (no mana); every Light or Heavy that lands takes 0.15 s off (R4: a crowd gives many more hits).
- **Defend** — from the off hand: a shield **blocks** (hold; a block in its first 0.15 s staggers the attacker); anything
  else **dodge-rolls** (tap; 3.2 m toward the stick, safe 0.28 s; a roll that starts just before a blow lands readies a
  **counter** — the next Light; Light at the end of a roll is the **roll attack**).
Revive is automatic: stand beside a fallen partner. Jump, dash, grab / throw, Breaker and the second spell are gone.

| Class | Weapon family | Defend | Spell (charge) and how it grows (levels 4 / 8 / 13 / 17) |
|---|---|---|---|
| **Vanguard** — heavy armour, big swings | greatsword / great-axe / maul (two-handed) | dodge | Ground Slam (6 s): wider · aftershock ring · cracks that slow · +30 % |
| **Duelist** — fast, light armour | twin blades (one-handed ×2) | dodge | Shadow Step (4 s): a second cut · longer · cuts burst · +30 % |
| **Arcanist** — robes, staff | staff (two-handed) | dodge (blink from 3) | Fireball (6 s since R3; flies and explodes): bigger blast · burning ground · splits in three · +30 % |
| **Warden** — mail, mace + shield | mace/sword (one-handed) + shield (off hand) | block | Holy Light (8 s since R9; heals partners and burns foes within 3 m): more healing · push ring · a shield of light · +30 % |

The other eight spells (Iron Gale, Iron Skin, Blade Fan, Hundred Cuts, Frost Ring, Meteor, Smite, Sanctuary) stay in
`classes.json spells` for the trinkets of the gear round (R3). Levels 1–20. Each level: +health, +power.
Defend upgrades by level (classes.json `kit.defend`, each with `on`: dodge | block): Vanguard Shoulder Roll (3, the roll
shoves foes aside), Brace (7, stand firm after a roll), Landslide Roll (13); Duelist Riposte (3, a bigger counter),
Slipstream (7, safe 0.4 s), Storm Riposte (13); Arcanist Rift Step (3, the dodge is a 4.5 m blink), Rift Burst (9),
Mana Ward / Glass Ward (with a ward focus, R3); Warden Shield Rush (3, Heavy while blocking), Shield Wall (7), Bell
Rush (13).

**Knock-downs** (owner: "too long spent waiting for enemies to get up"): enemies lie down 0.6 s (heroes 0.9 s), are
safe 0.25 s after; one floored in the last 4 s is only staggered; a hero's blow (a Heavy, a spell, a shot) floors one
enemy at most — the rest are pushed and staggered; spells floor only at their centre; a Heavy into a raised shield
breaks the guard instead. Enemy kicks, shield bashes, tail swipes and halberd sweeps stagger; charges, pounces, bell
swings, the bruiser's club, golem pounds and boss slams still floor. Measured by `tools/kd.mjs` (test
`tests/sim/knockdowns.test.mjs`).

## Gear (the new weapons and armour)

**R3 (owner 2026-12-16: "Simplify the gear to just (complete set of) armor, weapon, off hand, equipment/trinket. Remove the
spell system and change it so each class gets one spell. Items could replace the spell or modify it").** Four slots,
each driving one thing (`tools/build-items.mjs` → `data/items.json`, 196 pieces; `js/sim/items.js` heroStats is the one
stat function):

| Slot | Drives | Pieces |
|---|---|---|
| **Armour** | health, defence and the whole look (helm, body, legs, boots) | one set per chapter tier per class (12 × 4); its numbers are the four old pieces added up; its bonus lines are twice the size (four pieces in one); a boss drops its chapter's set |
| **Weapon** | Light and Heavy | 54 (unchanged) + the legendaries |
| **Off hand** | Defend: **Block** (shield, buckler, strapped arm-shield, ward focus) or **Dodge** (second blade, bracers, focus, censer) | Warden shields 12 + censers (dodge, +10 % healing) at tiers 2 / 5 / 8 / 11; Duelist off blades 12 + parrying bucklers; Vanguard bracers 12 (Tabard `bracers_*`) + strapped arm-shields (the two-hander still held); Arcanist foci worn at the hip 12 (Tabard tomes / lanterns, Rift Step blink) + ward foci (orbs; block = Mana Ward from level 7, a shell of light) |
| **Trinket** | the spell | 12 stat charms (mana lines became spell power); 8 that **replace** the class spell (Vanguard Whirlwind Charm → Iron Gale, Ironbark Charm → Iron Skin; Duelist Fan of Knives → Blade Fan, Hundredfold Sash → Hundred Cuts; Arcanist Frost Lens → Frost Ring, Star Lens → Meteor; Warden Judgement Censer → Smite (it mends the Warden 10 %), Sanctuary Bell → Sanctuary); 6 that **change** any spell (Wide Bell +35 % size −15 % damage, Quickwick charges 30 % faster −20 % damage and healing, Cinder Bead burns 3 s, Frostbite Charm slows 40 % for 2 s, Echo Stone casts again 0.5 s later at 50 % without knock-downs, Mender's Ring heals 6 % per enemy hit up to 3); 2 legendaries. A charm drops from its tier on; its bonus lines grow with the place found |

Stats left: power, spell power, defence, health, crit, block, health back between fights (no mana). Rarity: Common,
Fine, Rare, Storied, Legendary (each a real power step; each rarity one more bonus line). Item cards: line 2 is the
job ("Defend: Block · buckler", "Spell becomes: Iron Gale", "Spell: +35% size, −15% damage", "Light and Heavy ·
Two-handed"). Drops pick the slot first (armour 3 : weapon 3 : off hand 2 : trinket 2). The spell charms were tuned with
`tools/spellsim.mjs` (every class with each charm it can wear, bots, every chapter; lessons rule 81): every chapter won
with every charm; the crowd-control picks (Frost Lens, Hundredfold Sash) are 15-20 % slower for a bot than the class's
own spell — they trade damage for control. Old saves: save version 3 (`js/save.js gearStep`, docs/ARCH.md "Save").

## Enemies (genre floor ≥ 3 truly different kinds; we have 12 + 6 bosses)

**R4 (2026-12-16, owner: "Dynasty Wars had fights with 12 enemies and they had specific attack patterns and behaviors …
less of generic ai movement … predictable"):** fights are squads (an officer + soldiers + fodder, 5–9 each, two or three a
fight, about four fights + the boss a chapter), 8–12 on screen alone, 12–16 in co-op (one more squad per extra hero).
Ranks: **fodder** (Rook Footpad, Lantern Acolyte, Hollow Shade, Silver Levy, Kiln Novice, Brood Whelp, Order Shade —
one move, one Light string or one Heavy; Model Library troops, owner D3), **soldiers** (the kinds below), **elites**
(bruiser, stoneskin, drowned ringer, ashback boar, Silver knight), **officers** (a named, 3× tougher copy of his kind:
bar, gold ring, +15 % squad damage while he stands, the fodder run when he falls). Every kind runs a fixed pattern
(`enemies.json pattern`, `js/sim/foes.js`); one enemy wind-up per hero per beat (0.9 s), the rest hold a ring place;
ranged strings fire together on every third beat (a volley, lanes lit on the ground); bosses one loop per phase.
Game-standards §13.4 ("never packs of five") is overridden here — beat 'em ups excepted (owner D9).

Rook thug (fists), Rook knifer (fast, low health), Rook bruiser (big, grabs you), wolf (low, lunges), Briar elemental
(caster, floats), Order guard (shield: hit from behind or break with Heavy), Order crossbow (keeps distance), lantern
priest (heals others — kill first), zealot (charges, explodes into fire on death), lantern hound, stone-skin golem
(armoured: knockdown-immune until broken), Spine stoneling (R2: no dragon bodies — owner D4). Bosses per chapter (above).

## Rounds

- **Round 1 (this one):** everything above — 6 chapters, 4 classes, 12 enemies + 6 bosses, story + twists, gear
  sets, levels, local co-op, online co-op server, all menus, What's new, credits, reports, tuning panel, tests,
  publish.
- **Round 2 (2026-11-21, owner play-test):** Acts II and III — two choices, four roads, 18 chapters, 19 bosses, four
  endings (docs/STORY.md); staged cinematics with the cast on screen; harder fights that scale with players; knockdown
  kinds; Breaker cooldown; regen only between fights; class dash/block moves; Iron Gale; thrown boss hook; turn
  mid-combo; real two-handed holds; mouse + keys default; co-op bag tabs + Give; 23 live reports fixed.
  Owner rulings this round: "add act 2 and 3 … entirely different paths, different bosses, different cinematics";
  masculine = flat, feminine = round, no chest option; keep the temporary ground weapons as they are (#102).
- **Round 3 (2026-12-16/17, owner request quoted in `agent/wyrmroad-r3-checklist.md`):** R1 four buttons, one spell,
  far fewer knock-downs · R2 Tabard only (Chibi removed), the stone serpent and the Imp Queen · R3 four gear slots and
  spell charms (save v3) · R4 squads with officers, fixed patterns, the beat and volleys · R5 painted spells, icons,
  bosses, props, music · R6 + R6b streets on the kits (House, Tree, Biome, Water, Fauna, Vehicle, Dungeon Kits) · R7
  choices with a price + Fenmere Crossing and The High Pass (save v4) · R8 Glowroot Hollow, Gallows Moor and four side
  paths · R9 every screen and setting (Effects / Music, High / Medium / Low, rebindable Controls, My games, Just watch,
  insights; protocol 8) · R10 the whole-game check, the phone frame, docs and the audit.
- **Later (genre sheet "grow it"):** enemy groups whose roles work together beyond lantern priests; bonus stages
  (a cart ride along the Spine); a New Game+ with harder gear; more heroes.
