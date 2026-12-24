# Deepmark — feel log

What the game is like to play, found by playing it — not by reading its code. Each round that plays the game through
adds a section: how it was played, what a player trips on (ranked), what was fixed, what was left and why.

## D15 — the list's leftovers, and a second look (2026-12-24)

**What it was.** D14's unfixed rows (#10 passive icons, #11 the small hero, #12 the 9-tap talk, #13 the masher's death) and
the reeds, then a short second fresh-eyes pass from act 1's end into act 2 with real clicks
(`tests/d14-eyes.mjs --part act2 --out d15/eyes`: a level-11 hero walks into Stonecross and does only what the screen says).

| D14 # | What | Before → after |
|---|---|---|
| 12 | The first task's talk | 10 presses (counted by `app.talkTaps`, pressed the quickest old way) → **3** with Skip all: the three lines on one card, "I will clear the cellar.", "Leave". A press on the words themselves works like the button. |
| 13 | The masher in the first cellar | `tests/masher-sim.mjs`, 12 cellars a class, every room of both floors, no rolls, no points: **11 of 96** cleared without a fall (76 of the 85 falls on floor 2, where a level-3 elite and his two wait for a level-2 hero) → **80 of 96**. Warrior 3 → 12, mage 3 → 12, cleric 1 → 12, druid 3 → 12, shaman 1 → 12, bard 0 → 7, rogue 0 → 7, ranger 0 → 6. The boss is as he was. Spending points at once instead: 81 of 96 — at level 2-3 the points were never what killed him. |
| 13 | Unspent points | The star glows; "You have 1 skill point — tap ★" once on the guide line; the older point goes into the starter at the level-up (the level card says so). |
| 11 | The hero on a portrait phone | Same camera. A gold outline (2 px) and a ring with a dark band and a solid gold line, 2.56 m across on a phone (was a 1.7 m soft glow that vanished on sunlit cobbles). `shots/d15/phone-05-hero-town.png` against `shots/d14/eyes/phone-town-*.png`. |
| — | The Reedwater's reeds | Cover plants at 62 % height, bent away within 2.6 m of the hero; reed clumps none within 5 m of the causeway, hip high to 16 m, chest high at most beyond. `shots/d15/desktop-07-reedwater-hero.png` against `shots/d14/eyes/desktop-later-05-reedwater-fight.png`. |
| 10 | Passive icons | 31 of 48 were the same stone → 48 of 48 their own glyph + colour, from glyphs the Icon Kit already has. `shots/d15/passive-icons-before.png` → `passive-icons.png`. |

### The second pass: what tripped, worst first

| # | What happened | Fixed? |
|---|---|---|
| 1 | **One tap on the gold arrow walked the hero 150 m down the causeway, through four packs, to his death** — a walk order never stops, and the hero does not fight back while walking. | ✅ a walk ordered by the arrow ends at the first blow; the hero turns on who struck; "You are under attack — the walk stops here." |
| 2 | **A tap on the arrow walked to the marshal and then stood beside him** (and at the road's end, and at a door): the player had to find the use key or tap the name. A tap on a name tag already walked AND talked. | ✅ the arrow does the same: talks to the person, takes the road, opens the door. |
| 3 | **"The cellar will be dug anew"** on the fallen panel, out on the fens. | ✅ by place: the packs will be back / the place / the depth. |
| 4 | My own new line: "You have 11 skill points" took the guide's pointer away while it showed. | ✅ the pointer stays on the quest under the tip; a hero who has spent a point by hand never sees the tip. |
| 5 | Waking at Stonecross's chapel puts the hero beside the WEST gate (back to act 1); the task is east. The guide points east, so it holds. | ⚠️ left. |
| 6 | The ranger, rogue and bard still fall in about half of first cellars with no rolls at all. | ⚠️ left: a fall costs the walk back, and they come back a level up. Watch reports. |

## D14 — fresh eyes (2026-12-23)

**How it was played.** As a brand-new player, with real input only: mouse clicks and keys on a desktop (1366 × 860), taps
on a phone (390 × 844). `tests/d14-eyes.mjs` walks it and takes a picture at every step (`shots/d14/eyes/`, about 120
pictures, each one looked at): the title → a new hero (a warrior on desktop, a mage on the phone) → the first minute in
Millbridge with no input at all → every window a new player opens (sheet, skills, bag, world map, quests, the map) →
finding the reeve from what the screen says → his task → across town to the cellar door → the first rooms of the cellar
(fights, loot, the first level, a death) → the bag, a piece's card, the skills window after it. Later play was sampled
through `?go=` links once the opening had been played honestly: Stonecross, the Reedwater Fens, Highmere, Rimewood, a
depth of the Endless Deep, a crowned depth; co-op through `tests/coop-flow.mjs`.

### What a new player trips on, worst first

| # | What happened | Where | Fixed? |
|---|---|---|---|
| 1 | **Nothing says what to do, or where.** One toast for four seconds — "Reeve Aldous by the well has work for you" — then nothing: no line on the screen, no arrow. The hero wakes beside a well; the reeve stands at ANOTHER well, 33 m away and off the screen. The only hint left was a 14 px pin on the corner map. After his task was taken the same again: "the cellar is past the mill", 84 m away, nothing pointing. | Millbridge, first minute | ✅ **The guide**: a line under the hero's frame with the next step ("Reeve Aldous has work for you · 33 m"), a gold arrow at the screen's edge towards it with the metres, standing over the spot once it is in view. A tap on the arrow walks there; a tap on the line opens the quest log at that quest. It follows every quest of the three acts (take → goal → hand in), names the road's end when the step is in another place, and when no quest is in hand says where the road goes on. In a dungeon it says "Fight down to the master of …" with no arrow (finding the way is the game), then points at the way out. |
| 2 | **A click on a pile of gold's name broke the game's step and lost the gold.** Gold is picked up by walking over it, but its label is a button like an item's; clicking it threw an error (`questItem` of nothing) after the pile had already been taken off the floor. A player who clicks loot — everyone on a desktop — loses that gold. | any fight, desktop and phone | ✅ a click or tap on gold walks to it; the gold is gained. |
| 3 | **Toasts nag.** "Cleave is not ready (1s)." on every early press; a hero low on health hammering the draught got a new toast each second: "Healing Draught is not ready (26s)", "(25s)", "(24s)" … five rows of them in the death picture. | fights | ✅ a wait of a second or two says nothing (the button's own sweep shows it); the same button speaks once in 3 s. |
| 4 | **The reeve tells a mage "You have the look of someone who can swing a blade."** | first talk | ✅ his greeting names the hero's own craft (`talk.json _craft`: call fire, bend a bow, make steel sing …). |
| 5 | **A rat's tail has a Wear button**, and its card says "More Speech gets a better price" and "Weight 0.1 kg" — Deepmark has no Speech, weighs nothing. Every weapon and armour card says "Durability 100 / 100": nothing wears out here and nobody repairs. | bag | ✅ no Wear on goods; those three rows and lines are gone from Deepmark's cards. Looking into durability found that a party member rising after a fall DID lose 10 durability a piece on the room's copy of the hero (Oathwild's respawn rule), with no way to repair — now a fall wears nothing. |
| 6 | **On a 390 px phone the skill bar ran edge to edge**: the draught + six slots came to exactly 390 px, the draught's count hung off the left edge. | phone HUD | ✅ 44 px slots on narrow phones: a margin either side. |
| 7 | **"You have fallen" had the floor's labels over its words** ("2 gold", "Rat Tail" across "You wake in Millbridge in 3"). | death | ✅ loot labels, names and the guide step back behind the panel. |
| 8 | **A toast covered the boss's target frame** when a crowned depth woke (the D13 picture). | crowned depth | ✅ toasts stack under the boss bar AND the target's frame (and under a plain target frame too). |
| 9 | **The cleric in the deep**: slowest against every crowned guardian and losing most (2–3 of 6, 2–3 minutes). | depths 25+ | ✅ see "The cleric" below. |
| 10 | **Every passive skill has the same grey stone icon** — in a tree of 9–10 skills, 4–6 circles look identical; a new player cannot tell them apart without tapping each. | skills window | ⚠️ not fixed: they need painted icons (the owner's rule: designed icons only, no generated UI chrome) — about 40 pictures across 8 classes. Listed under Next. |
| 11 | **The hero is small on a portrait phone** (about 25 px tall) — hard to find among name tags in town. | phone | ⚠️ left: the camera's width on a portrait phone is an owner ruling (2026-12-06: "killed by something off screen"). The gold floor ring helps in dungeons; in a sunlit town it is faint. |
| 12 | **The first task's talk is 9 taps**: each of four lines types itself out; the first tap finishes the line (Skip), the second goes on. | first talk | ⚠️ left: it is the house talk window, the same in every talk; a slower reader is served by it. Noted. |
| 13 | **A button-masher dies in the first cellar**: the desktop walk (a warrior who never rolled, never spent his two skill points, drank both draughts) fell at level 2 after 15 kills to a level-3 Road Thug and two more. The phone's mage, fighting from range, did not. | first dungeon | ⚠️ left: `tests/first-play.mjs` and the pack sim hold the first dungeon's numbers for a hero who spends points; a fall costs nothing but the walk back. Watch real reports. |
| 14 | The character sheet's first line reads "Strength 12 · +1 other" for a new mage: "other" is not a word a player knows. | sheet | ⚠️ left (small). |
| 15 | The title screen is a dark card on a dark page: no picture of the game before a hero is made. | title | ⚠️ left (a look, not a trip). |

### Later play and co-op, sampled

- **Stonecross, Highmere** (act 2 and 3 towns): the same square, people and board as Millbridge in their own style; the
  guide names the marshal / the warden. The first build of the guide said "The road goes on: Millbridge" in Highmere for a
  hero whose first cellar was never cleared — it looked back down the whole road. It looks forward from where you stand now.
- **The Reedwater Fens, Rimewood** (zones): the camp's quest giver is the first line; packs come in threes and fours.
  In the Reedwater the hero and the foes **sink into the reeds** — the plants are as tall as they are and as dark; the
  floor ring and the red rims carry it, just. Left as it is (a look for the owner to judge on a real screen).
  With a foe in the target's frame the guide's pointer steps back (it sat under the frame at the top of the screen).
- **The Endless Deep** (depth 3, then crowned depth 25): its own bar is its guide (kills to the guardian, the time, the
  depth's twists) — the guide line stays out. The crowned wake's words and the guardian's shout stack under the bar and
  the target's frame.
- **Co-op** (`tests/coop-flow.mjs`, a desktop leader and a phone guest): the guide line first went to the bottom of the
  screen in a party and lay across the phone's sticks and the experience bar; it sits under the mates' frames now.

### The cleric (item 9)

`tests/deep-sim.mjs 6 --crowned` before: 2, 3, 2, 2, 2 of 6 at depths 25 / 30 / 35 / 40 / 45, wins taking 181 / 156 / 156 /
123 / 180 s, every win ending at full health (he heals), losses split between deaths and the sim's 5-minute bell.
Looked at like the mage and the bard:

- **Damage** (`tests/class-dps.mjs` at level 30): 4570 a second, the least of the eight (warrior 15 200, ranger 19 000,
  mage 5 900, bard 5 800); three quarters of it plain mace swings — his holy spells are a few big casts like the mage's,
  and rare gear's lines pay per hit, not per cast.
- **Armour** at depth 25: 230–350, a rogue's, while standing in a guardian's reach (warrior 500–600, bard 360–560).
- **Fix, Deepmark-side** (`data/ranks.json`, Oathwild untouched): his holy spells get the mage's level-power step, but
  from level 25 (`levelPower.fromLevelBy`), reaching the same ×3 at 30 and +0.25 an item level past the cap; and a class
  trait like the mage's ward and the bard's Road-hardened — **Consecrated arms**, from level 26: +10 % armour, +4 %
  health, +16 % melee damage, +3 % haste a level (+50 / +20 / +80 / +15 at 30). Nothing before level 25 changes, so
  every boss of acts 1 and 2 and act 3's first three keep their numbers and their order.
- **After**: 6, 6, 6, 5, 4 of 6 at 91 / 103 / 134 / 118 / 172 s — beside the druid (6, 6, 6, 5, 3 at 107–164 s) and the
  bard (5 each at 127–181 s). All classes together: 40, 40, 38, 39, 35 of 48 → 44, 43, 42, 42, 37.

### Looked at and found sound

The creator (a class's words, the hero turning, "Starts with Cleave and one skill point"); 15–19 s from Descend to
standing in town; the windows (sheet, skills, bag, world map, quest log) on both sizes — designed, readable, nothing off
the screen; a piece's card with "Against what you wear"; the level dots on the corner buttons; the corner map and Tab's
big map; the cellar's light and the hero's floor ring; drops with their labels; the boss bar and phases on a crowned
depth.
