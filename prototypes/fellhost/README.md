**Status:** M1 playable slice built 2026-12-05 (owner asleep — not yet played by a person): title, new company (6 Oathwild classes, 3D Tabard captain), a painted overworld with towns and roaming bands, hiring + the troop tree, field battles of hundreds a side with your hero, abilities and orders, results, saves (device + account). M0 army tech, M1b online server and the M2 dragon sim are the lead helper's (see their sections).
**Play:** LAN dev http://localhost:8401/prototypes/fellhost/ (a ~600-soldier test battle: `?battle=600`, other bands `&band=goblins|orcs|dead|wolves`) · army tech page `tech.html` · stable 8400 once published · public: not yet.
**Next:** owner plays M1 and tunes it (`?tune` / the backquote key); hook the online client (js/net/client.js) into the title (Find / Host); M2 dragon battles in the burnt north; equip spoils on the hero.
**Parked:** equipping spoils on the hero (they sell in towns for now), sieges / castles (M3), fog of war, story campaign.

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

**Checked / Not checked / Guessed:** see the M1 hand-back card below.

## Files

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

## Tests

- `node --test prototypes/fellhost/tests/` — battle sim: rank slots, determinism (same seed + orders → same battle),
  armies fight to a result, nobody overlaps, chain lightning forks with falling damage, fire cones, counters, orders,
  snapshot size, cost of 2,000 soldiers a step.
- `node prototypes/fellhost/tools/measure-army.mjs --shots` — the frame-time table in docs/ARMY-TECH.md.
