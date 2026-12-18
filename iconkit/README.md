# Icon Kit

**Status:** **T5 (2026-12-15, tools overhaul):** opens on Ability pictures with a hotbar preview over Oathwild's region pictures. prototype, round 4b (2026-12-04): the **ability library** (below) — 215 **painted** pictures (FLUX dev on fal.ai, US$7.49), one per ability concept, shown as is with no frame, ring or plate; Oathwild maps every ability to its own (no repeats). The first, code-drawn vector version of the library (K7, c65dad48) was rejected by the owner and removed. Round 3 (2026-11-27); 2026-11-28: the old icon sets retrofitted; 2026-12-01: the **Coverage** tab (below) — per game, which icons are authored art, legacy glyphs or generic fallbacks, and which pictures repeat on a hotbar (Oathwild, Wyrmroad). Round 3: the one passive look (no frame, soft faded edge, like a buff), items (square silver frame tinted by rarity — rings and necklaces too, owner 2026-11-27, dark plate, item glyph, quality gem, states, stack count, `itemIconFor`, Items tab), and the round-3 batch importer. **Oathwild uses the kit** (hairline frame in the class colour; passives; bag / loot / shop items). Codex's round-3 art (matrix glyphs, one glyph per named spell, item pictures, item frames) is imported as batches land. **Play:** `iconkit/` on the playground (8401 dev / 8400 stable). **Wyrmroad (R5, 2026-12-16):** `data/ability-maps/wyrmroad.json` — its 12 spells, the Light / Heavy buttons, Block / Dodge, 13 Defend upgrades, the 6 spell changes and the 2 legendary trinket effects onto the ability library (37 pictures, none shared) + a `jewellery` table (a stat trinket's ring / amulet / signet / necklace → the painted item pictures); the Coverage adapter rewritten (`js/coverage/wyrmroad.js`): 225 things, all authored, 0 generic, no bar repeats (`tests/coverage.test.js`). **Next:** passives in the same small-size style; paint the Coverage tab's generic item list (Oathwild's 59 generic item bases); add a Larkfield adapter once that game has data files; re-run the import as the remaining r3 batches finish, look at each batch on the Items and Glyph matrix tabs. **Parked:** a second frame style (iron / silver), animated cooldown in the canvas renderer.

Layered spell and ability icons, in the style of early-2000s RTS spell buttons, that any game can use. The owner asked for this on 2026-11-27: "spell icons like [early-2000s RTS] style, but with customizable icon backgrounds … a subtle color and background change based on the class … a consistent border overlay, square or circular options, with glow, glyph, background layers", plus a tool to review every icon in the games.

## The old icon sets, in the kit's frames (2026-11-28)

Owner: *"Ideally we can keep the icons from the old icon kits and retro fit them with the new borders."* The Icon
Library (`icons/`, 192 class spells) and Game Icons (51 button icons, 280 item pictures) are deprecated as a LOOK, but
every picture is a kit glyph now:

- `node iconkit/tools/import-legacy.mjs` lifts each picture off its old backdrop (the spells' midnight disc), scales it
  to the kit's drawn-glyph size, gives it a dark outline + soft shadow (gold line-work melted into the warm stone
  without one), writes `layers/legacy/{spell,ui,item}-<id>.svg` and `data/legacy.json`. Safe to run again; re-run it
  after adding an icon to `icons/`.
- `loadKit()` reads `data/legacy.json` when it is there. `kit.legacyIcon(oldId, { set: 'spells' | 'ui' | 'items', cls,
  frame, shape, size, state… })` → a spec for `iconHtml` / `iconCanvas`: a spell gets its old class's stone and its
  element's glow (from its categories), any frame; items take the square item frame (rarity tint). Glyph ids:
  `old:<spell>`, `old-ui:<id>`, `item-old:<key>` — usable in any spec. The spell matcher (`iconFor`) never picks them.
- Review: the **Old library** tab shows each old icon beside its retrofit (Look: old + new / new / old; Border: any
  frame). Test: `tests/iconkit.test.js` "legacy". Shots: `shots/legacy-*.png`.

## Coverage: one game's icons, from its own data (2026-12-01)

Codex backlog: *"Extend the review page with game coverage for authored art, legacy glyphs, and generic fallbacks. A game
can identify missing art and repeated generic hotbar icons from its own data."* The **Coverage** tab: pick a game, and
every spell, passive, item, move and button it draws is listed with the picture the game really shows, sorted into:

| Source | Means |
|---|---|
| Authored art | made for this one thing in the game's look: a Codex painting picked for it (by name, or element + kind), an item picture drawn from the worn 3D model |
| Legacy glyph | made for it, but from an older or simpler set: the old icon library, a game's own line glyph, a drawn stand-in waiting for its painting (or a painting in the wrong colour, drawn tinted) |
| Generic fallback | a shared picture standing in because nothing was made for it: the kit's "some fire spell" glyph, a slot outline, an info mark |
| Missing | nothing drawn |

It also lists **repeats**: two things on the same hotbar (a class's action bar, a window-button row) showing the same
picture. A repeat with a generic picture in it is the one to fix first. Filters: game, hotbar, kind, source, search.
Read-only: the adapters import / fetch the games' files and write nothing.

- `js/coverage.js` — pure: `SOURCES`, `kitSpellSource` / `kitItemSource` (the rules above for a game that uses the kit),
  `coverage(entries)` (totals by source and kind, the authored share, repeats), `findRepeats`, `validateEntries`,
  `arrayLiteral(text, name)` (reads a simple button list like Oathwild's `const WINS = [...]` from source text without
  importing a DOM file), `collectGame(gameRow, env)`.
- `data/coverage-games.json` — the game list. `js/coverage/oathwild.js` (class-tree spells per class bar, passives /
  training / modifiers, Emberveil weapon + armour + potion bases, HUD window buttons and the draught) and
  `js/coverage/wyrmroad.js` (its own line icon set: spells, dash / block moves, touch-bar buttons; gear authored when
  the base has a `look` part, since the game draws it from the model).
- **Adding a game** (e.g. Larkfield): write `js/coverage/<game>.js` exporting `collect({ kit, root, readJson, readText,
  importModule })` → `{ entries, bars, notes, sources }` (copy `wyrmroad.js` for a game with its own icons, `oathwild.js`
  for one that uses the kit), one row in `coverage-games.json`. The test runs every listed adapter on its real data.
  Larkfield is listed with `adapter: null` (shown as "not built yet") until it has data files.
- **Armour-set pieces (2026-12-04, P2b):** Oathwild's 20 named set pieces (`data/armour-sets.json`) each have their own
  picture rendered from the worn Tabard model (`avatar-3d/tabard/tools/set-icons.mjs` → `layers/tabard/item-<base>-{256,64}.webp`,
  rows with `render: 'tabard'` in `data/items.json`); the Oathwild adapter lists them, and `coverage.test.js` checks every
  one is authored, none shares a picture, none shows a plain piece's picture. Contact sheet:
  `avatar-3d/tabard/shots/set-icons/contact.png`.
- First numbers (2026-12-01): Oathwild 796 things, 85% authored, 5% legacy, 9% generic (59 of 111 item bases are
  generic: no painting for that base), 1 generic repeat (Witch Hunter: Holy Arrow / Silver Slash) and 26 same-picture
  repeats (Necromancer: 9 spells on the bone glyph). Wyrmroad 318 things: every gear base drawn from its model, every
  spell, move and button has its own line glyph (legacy — no kit art), no repeats.

## Ability library: one painted picture per ability (round 4b, 2026-12-04)

Owner: *"a distinct icon for every ability … a lot of icons are too detailed for how small they are"*, then, about the
first (code-drawn) version: *"I don't like the code drawn icons and was expecting them to be generated with design. I
already mentioned before I don't like icons with UI interfaces in them."* The library is **215 painted pictures named
by concept** (`fire-bolt`, `frost-nova`, `bone-spear`, `shield-bash`…), not by any game's ids, so a future game reuses
them by writing a map.

- **Rules and prompt template:** [docs/icon-style.md](docs/icon-style.md) — painted by an image model, one bold
  subject filling ~80% of the square, few colours, strong contrast, a soft painted backdrop in the element family's
  colour edge to edge, and **no UI chrome** (no ring, frame, border, bevel, plate, medallion, badge). Negative prompt
  and per-family colours there.
- **Made with:** `tools/paint-abilities.mjs` (FLUX dev text-to-image on fal.ai, US$0.025 a 1024 picture; prompt =
  `data/ability-prompts.json` style + subject + family colours / backdrop; logs every call in
  `avatar-3d/fal/data/spend.json`, tag `iconkit-k7-paint`, refuses to pass US$10) → `_raw/abilities/` (1024 sources,
  not committed) → `tools/finish-abilities.py` (256 px WebP in `layers/abilities/<id>.webp`, 2.5 MB for all 215, plus
  the **edge check**: a uniform ring / frame / plate round the picture scores high; every row's `check` is stamped
  with the score and the file's sha1, limit 3.0) → `tools/ability-sheets.py` (contact sheets).
- **Cost (2026-12-04):** 305 pictures (6 FLUX schnell, 299 FLUX dev) for **US$7.49**: a model test (6 schnell at US$0.003 vs 6 dev — dev won),
  6 prompt tests, the 215, then 72 repaints after review (look-alikes, ring-shaped subjects, the nature backdrop that
  came out as a tree arch, one blocked by the safety filter). Picks per id in `ability-prompts.json` `picks`.
- **How the kit draws them:** `kit.iconFor(row, cls, { game })` returns `spec.kind: 'picture'` (square) for a mapped
  ability, whatever frame / shape the game asked for; `iconHtml` / `iconCanvas` draw the painting as is with rounded
  corners (`.ik-picture`, `PICTURE_RADIUS` 12%) — no plate, frame or glow; cooldown, washes, cast bars and stacks
  still sit on top. `kit.abilityPicture(game, id)` → the picture URL.
- **Per-game maps:** `data/ability-maps/<game>.json` `{ map: { <game ability id>: <library id> } }`, listed in
  `abilities.json` `maps`. `loadKit()` reads them. `kit.abilityFor(game, id)`, `kit.abilities` (rows).
- **Oathwild:** every ability on every class tree (215) has its own picture; the action bar, spellbook and class tree
  show it as is; the class colour is a thin bar along the bottom of the action-bar slot (Oathwild
  `css/ability-icons.css`). Coverage: every spell authored, zero repeats.
- **Contact sheets** (`<blender python> -I iconkit/tools/ability-sheets.py`, no browser) → `shots/abilities-painted/`:
  `library-128.jpg` (names), `library-64.png`, `library-48.png`, `library-32.png` (the check for mush),
  `oathwild-bars.png` (every class bar at 48 and 32 px); in-game shots `oathwild-*.png`.
- **Test:** `tests/abilities.test.js` — every row is a painted WebP with a prompt (no SVGs, the vector generator is
  gone), every edge-check stamp is for the file on disk and under the limit, the kit draws a picture with no plate /
  frame / glow, maps point at real pictures and never reuse one, every Oathwild class-tree ability has its own,
  Coverage all authored with no bar repeats.
- **Painted by Codex instead (2026-12-17, Crownmarch R5):** `tools/paint-abilities-codex.mjs <id…> [--again] [--jobs 2]`
  asks Codex's image tool for the SAME prompt (style + subject + family, the negative list) — free (usage-limited), no
  fal.ai — and writes the same raw files (`_raw/abilities/<id>.png` + `.json`, model `codex/image_gen`); the finisher and
  the edge check are unchanged, and the library test accepts `codex/` as a painter. First use: **21 pictures for
  Crownmarch** (`data/ability-maps/crownmarch.json`: `research.<line>` for its 16 research lines, `strength.<id>` for its 5
  empire strengths — whetstone blade, riveted breastplate, stone rampart, mending heart, stout heart, bullseye, wheat sheaf,
  cottage hearth, felling axe, mason's trowel, marching boot, banner spear, brass gear, wind wing, beacon tower, powder keg,
  sky balloon, iron wheel, plumed helm, castle gate, harvest basket).
  **Crownmarch R6 (2026-12-18):** 24 more by Codex — 6 abilities (trade flow, gold strike, coin swarm, mana shield, temple
  guardians, rally banner) and 18 **item pictures** (`item-rock`, `item-wood-log`, `item-herb`, `item-firestone`,
  `item-iron-ore`, `item-gem`, five potions `item-potion-{heal,mana,shadow,speed,life}`, `item-war-horn`,
  `item-healing-ward`, `item-scroll`, four orbs `item-gift-{strength,agility,intellect,power}`). The item pictures are
  library rows (`layers/abilities/item-<id>.webp`), not `data/items.json` glyphs: they are full-bleed paintings shown as
  is, while `items.json` glyphs are cut-out art drawn inside the silver item frame. The map gains `skill.<id>` (42 hero
  skills) and `temple.<id>` (6 temple powers); skills may reuse pictures other games map too, but none repeats inside
  Crownmarch.
  **Crownmarch R7 (2026-12-18):** 11 more by Codex — the quest items `item-quest-{map,medicine,potion}`, the quest types
  `quest-{slay,ambush,defend,wagon}` and the events `event-{obelisk,rats,cradle,rebel-camp}`; the map gains `quest.<type>` and
  `event.<kind>` (the plague reuses the library's `plague-cloud`).
- **Weak spots:** a few thin subjects still read small at 32 px (Bone Spear, Sun Lance, Storm Beam: FLUX would not
  draw a horizontal beam); some figure scenes (Lunge, Disarm, Flurry) are busier than the rest.

## The layer model

Every layer is a square picture on the **same canvas with the same centre**, so stacking needs no offsets. From bottom to top:

| # | Layer | Art | Coloured by |
|---|---|---|---|
| 2 | **Plate** (background) | grey cracked slate, circle or square | the **class** (`themes.json` `classes[].tint`), with the `color` blend at `strength` |
| 4 | **Glow** (optional) | white soft light | the spell's **element** (`elements[].glow`) |
| 3 | **Glyph** | painted symbol; *tintable* glyphs are light grey | painted: none. Tintable: the element (`glyphTint`, `multiply` blend) |
| 1 | **Frame** | antique gold ring with 8 studs, or a square | none: the same on every icon |

The glow and glyph sit in one box **cut to the plate's shape**, so a big painted glyph never runs under the frame. Painted glyphs also carry a measured per-shape `fit` (a scale) that keeps their art inside about 78% of a circle's opening and 80% of a square's. Drawn stand-in glyphs shown in a painted frame shrink by `inner / placeholderInner`. A warrior's Fireball and a mage's Fireball share the glyph but differ in the stone's colour. A mage's Fireball and Frost Shard share the stone but differ in glow.

## Frames (round 2)

`spec.frame` is one of: `'gold'` (studded, painted), `'thin'`, `'hairline'`, `'none'`, `'class'` (the class's themed frame, from `themes.json` `classes[].frame`, using `spec.cls`), or a themed frame id (`warrior`, `mage`, `rogue`, `cleric`, `ranger`, `druid`, `warlock`, `paladin`).

- Thin and hairline have a painted gold version once imported. The drawn line version takes any colour: `frameColor: '#hex'` or `'class'` (the class glow colour). With no colour set, the painted one is used.
- Each frame has a measured opening (`inner`). The plate is scaled to tuck just under it, so with a hairline frame or none the stone fills almost the whole button. The glyph grows with the opening: painted glyphs by `fit × inner / glyphRef`, drawn ones by `inner / 0.395`.
- Every themed frame falls back to the drawn gold frame until its painting is imported.
- The import script measures each painted thin / hairline ring (thin 2–5% of the width, hairline 0.6–2%) and skips one that is not what its name says. Round 2's paintings: the thin circle is a real thin (2.8%). Thin square (6.5%), hairline circle (9.1%, ornamental, four points) and hairline square (6.1%) were not. The two "hairline" paintings became the **Gold filigree** frame; thin square and both hairlines use the drawn line until repainted.

## States and modes (round 2)

| Spec | Look | HTML | Canvas |
|---|---|---|---|
| `state: 'passive'` | round 3 (owner 2026-11-27): NO frame, the plate fades out softly toward its edge (radial for circles, a soft rounded-square fade for squares), the glyph 0.86× smaller, no glow, `cursor: default` — reads like a buff, not a button. The old `passiveStyle` 'dim' / 'socket' are gone (read as this look) | yes (`.ik-fade` mask) | yes |
| `state: 'active'` | steady warm inner glow + gold edge, frame brighter | yes | yes |
| `state: 'channeling'` | the active glow pulsing + a light running round the frame metal (CSS `@property` angle; no motion with reduced motion) | animated | drawn as active |
| `state: 'nomana'` / `'norange'` | blue / red wash over the face | yes | yes |
| `state: 'disabled'` / `'selected'` | grey and dark / bright frame + halo | yes | yes |
| `dispel: 'magic'…'enrage'` | coloured inner ring (`themes.json` `dispel`) | yes | yes |
| `mode.cooldown` 0..1 + `mode.seconds` | dark clockwise sweep + big centred number (`timeText`: tenths under 3 s, minutes from 60) | yes | yes |
| `mode.cast` 0..1, `castStyle: 'bottom'` / `'face'` | a bar filling left to right along the bottom of the opening / a warm light sweeping across the face | yes | yes |
| `mode.stacks` + `mode.maxStacks` | number in a badge bottom right; gold and glowing when full | yes | yes |
| `mode.duration` (seconds or text) | time left under the icon (leave ~1.2em of room below) | yes | left out |

Animate by changing the spec and re-rendering (the Status tab redraws 16 icons ten times a second). Channeling animates by itself in CSS. For an action bar, compose the base picture once with `iconDataUrl` and draw the moving parts (cooldown, cast) as HTML over it, so the cache does not fill with every frame.

## Items (round 3)

Owner 2026-11-27: "support for items with their own generated glyph using their own generic item border … a square border for differentiation".

- `kit.itemIconFor(item, { equipped, broken, cannotWear, isNew })` reads an Emberveil / Oathwild item (`baseKey`, `subtype`, `slot`, `type`, `rarity`, `quality`, `setId`, `isUnique`, `quest`, `count`) and returns `{ spec, glyph, match: base|subtype|slot|generic, fallback, why }`.
- The spec is `kind: 'item'`: frame `item` (silver, `frame-item-square` for every item — rings and necklaces too, owner 2026-11-27: round reads as a spell; `frame-item-circle` stays for a spec that asks for `shape: circle`), multiplied by `themes.json` `rarity` (normal grey-white, magic #4a8cff, rare #e8c74a, legendary #ff9a2e, unique gold, set green, quest), plate `item` (dark, never class-tinted), the item glyph, `gem` (quality: high / elite / exotic → `themes.json quality`), `itemState` (equipped = green tick bottom left, broken = red wash + grey, cannotwear = red wash + X, new = a glint sweeping across + sparkle), `count` (bottom right).
- `data/items.json`: one row per item base (`item-<base>`, `_` → `-`), drawn stand-ins from `tools/make-item-placeholders.mjs` (the OLD item pictures: Oathwild's line glyphs and the icons/ item art), then Codex paintings via the importer. Fallbacks by subtype and slot. Item rows share the glyph id space (a spec's `glyph` may be an item id).

## Oathwild

`prototypes/oathwild/js/client/ui/icons.js`: `loadIconKit(rules)` (called from `main.js` at boot) loads the kit once; `spellIcon(id, size, { cls })` returns `iconHtml({ ...iconFor(row, cls, { frame: 'hairline', frameColor: 'class', shape: 'circle', game: 'oathwild' }).spec, size })` — a class-tree ability gets its painted library picture as is (kind `picture`, plus a thin class-colour bar `.ow-ab-cls` shown only in the action-bar slot); a spell without one keeps the hairline look, the old SVG medallion until the kit has loaded (stays synchronous; the HUD redraws on the `ow:icons` event). `passiveIcon` draws class-tree passives, trainings and modifiers in the passive look; `itemIcon` draws bag / loot / shop / worn items. Check: `flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/icons-shots.mjs` (measures every icon's centring, desktop + phone).

## How a game uses it

```js
import { loadKit } from '../../iconkit/js/iconkit.js';   // + <link rel="stylesheet" href="…/iconkit/css/iconkit.css">
const kit = await loadKit();

const { spec, match, fallback } = kit.iconFor(spellRow, 'mage');   // a Farhold / Thousandvale / Oathwild spell row
el.innerHTML = kit.iconHtml({ ...spec, size: 44, state: 'cooldown', cd: 0.4 }, { label: spellRow.name });
img.src = await kit.iconDataUrl({ ...spec, size: 44 }, { scale: devicePixelRatio });  // one picture per action-bar button
kit.themeFor('warrior');   // { tint, glow, glyph, strength, … }; aliases: ice→frost, fighter→warrior…
kit.specKey(spec);         // stable cache key
```

- **spec**: `{ shape: 'circle'|'square', glyph, plate, tint, strength, glow (id|null), glowColor, glyphTint, frame, size, state: 'ready'|'cooldown'|'disabled'|'selected', cd, art: 'best'|'placeholder' }`. `normalize()` repairs anything missing or unknown.
- **iconFor** scores every glyph against the spell's name words (`tags`), its element and its kind (`mechanicOf`: strike, bolt, nova, area, beam, leap, dash, buff, heal, ward, summon, dot, form). `match` says how sure the pick is: `named` (a tag word in the name), `exact` (element + kind), `mechanic` (a tintable generic glyph in the element colour), `element` (only the element), or `class` (the class emblem). The last three set `fallback: true`. A name word that only says the element ("Fire Storm") counts as `element`.
- **iconHtml** stacks the layers as `<span>`/`<img>` with CSS variables. Tinting is pure CSS: a colour layer masked by the picture, blended with `mix-blend-mode` (`color` on the plate, `multiply` on a tintable glyph). It works in Chrome, Firefox and iOS Safari 15.4+. The box is `flex: none` with a fixed width and height, so a row never squeezes it (lessons rule 85).
- **iconCanvas / iconDataUrl** compose the same layers on a canvas (same blends: `color`, `multiply`, `saturation` for disabled), cached by `specKey`. They look the same as the HTML version (checked side by side on the Builder tab).
- Everything except the three renderers is pure and runs under Node.

## Files

- `js/iconkit.js`: the kit. `css/iconkit.css`: the stacked icon (games import it). `js/review.js` + `css/review.css` + `index.html`: the review page.
- `data/themes.json`: class and element colours, fallback glyphs, the class's themed frame, dispel ring colours, element name words, aliases.
- `data/glyphs.json`: glyph rows `{ id, name, file, small, placeholder, element, mechanic, tintable, tags, fit }` plus the element and mechanic lists.
- `data/items.json`: item glyph rows + fallbacks (round 3). `tools/make-item-placeholders.mjs` writes the item frames, plates and stand-in glyphs.
- `data/layers.json`: frames (with the measured opening `inner`), plates, glows, element → glow, defaults.
- `layers/codex/*.webp`: painted layers, 256 px + 64 px (the 64 is used for icons up to 48 device px). `layers/placeholder/*.svg`: the drawn fallback set (`tools/make-placeholders.mjs`).

## Art pipeline

1. Write the prompt in `tools/prompts/NN-name.txt` (the first batch is `01-first-test-layers.txt`). Contract: 1024², transparent PNG (or a #FF00FF background), subject centred, frames and plates on the same canvas, plates and glows in neutral grey or white.
2. Codex paints them into a folder (art only: Codex is not used for code).
3. Round 3 batches: `python3 -I iconkit/tools/import-layers.py <r3 folder>` (a folder with `rows.json`, or a folder of such folders). Rows by id: `<element>-<mechanic>` → a matrix glyph; `spell-<slug>` → a glyph with `spells: [name]` that `iconFor` gives to that spell by name and to no other spell (nor the matrix); `item-<base>` → `data/items.json`; `frame-item-<shape>.png` → the item frames. Missing files are skipped and get no row; re-running skips pictures already imported (WebP newer than the PNG; `--force` redoes them). Older folders: `python3 -I iconkit/tools/import-layers.py <folder>` (frames are `frame-<shape>.png` for gold and `frame-<id>-<shape>.png` for every other frame in `layers.json`; glyphs are `glyph-<id>.png` for any row in `glyphs.json`): keys out magenta if needed, moves each picture's visible art to the exact centre (the first batch was 2–25 px off), scales frames to 96% and measures their opening, sizes plates to sit just under it, measures each glyph's `fit`, writes the WebPs and updates `glyphs.json` / `layers.json`.
4. Open the Builder and Class sheet, and check the centring hairlines at 24/40/64/128.
5. The **Glyph matrix** tab lists the element × kind pairs Oathwild uses that have no painted glyph, most-used first. That list is the next batch.

A painted generic glyph has a fixed colour (`artElement`, e.g. the nova is frost-blue). A spell of another element gets the drawn, tintable version instead (`glyphArt: 'drawn'`), so a fire nova never shows blue.

The swirl glow (painted) reads as a white smoke squiggle, so it is optional and off by default (owner's lead, 2026-11-27).

## Review page tabs

- **Builder**: class, element, shape, frame (with line colour), glyph, plate, custom colours, tint strength, glow, state, passive look, dispel ring, and sliders for cooldown, seconds, cast, stacks and duration. An Animate switch plays a cooldown / cast / stacks / duration loop. It shows the 4 layers and the final icon, every size as HTML and as a canvas picture with centring hairlines, every state, both passive looks, every dispel ring, every mode, and the spec.
- **Compare**: for each class (or one), the class's four most-used glyphs in Oathwild × seven frame rows (gold studded, thin gold, thin in class colour, hairline gold, hairline in class colour, none, class themed), at 40 or 64 px, circle or square. Tap an icon to open it in the Builder.
- **Items**: every Oathwild item base × six rarities, the item states / gems / count, and a mock 5-wide bag at phone width (a gold left edge = still the old picture).
- **Status**: a mock 8-slot action bar (ready, cooldown with seconds, casting with a cast bar, channeling, toggled on, no mana, out of range with stacks, passive) and a buff/debuff bar (dispel rings, stacks, time left), ticking live, sized to fit a 360 px phone.
- **Class sheet**: every glyph in each of the 27 Oathwild classes' colours.
- **In game: Oathwild**: every spell on every class tree, its current icon (`spellIcon` from Oathwild's own `icons.js`) beside the kit icon, with match counts, a class filter, search, and "only fallbacks". Read-only: it imports Oathwild's `rules/data.js`, `rules/spells.js` and `client/ui/icons.js`. Those files plus `data/spells.json` and `data/classes.json` are in Thousandvale's `ALLOW` list for the public copy.
- **Old library**: the 192-icon SVG spell catalogue (`icons/`), Oathwild's class motifs, the Codex button icons and the item pictures, searchable.
- **Coverage**: per game (Oathwild, Wyrmroad), every icon it draws: authored / legacy / generic / missing tiles that
  filter the list, a bar per kind, and the pictures repeated on one hotbar (section above).
- **Glyph matrix**: elements × kinds, showing painted / tinted-only / missing, how many Oathwild spells need each pair, and the painting to-do list.

The "Painted / Drawn" switch in the top bar (in ☰ on a phone; the shared tool header since 2026-12-15) flips every tab between the Codex art and the SVG stand-ins.

## Checks

```sh
node --test iconkit/tests/iconkit.test.js iconkit/tests/coverage.test.js iconkit/tests/abilities.test.js   # also in npm run test:unit (on Windows name the files; the folder form fails)
flock /tmp/oathwild-browser.lock node iconkit/tools/shots.mjs         # every tab, desktop + 360x740 phone → iconkit/shots/
```

`coverage.test.js` covers the counting, the hotbar repeats (one bar only, generic marked, missing never a repeat), entry checks, reading a button list from source text, the source rules, and every listed game's adapter on its real data. The other unit tests cover theme lookups and aliases, `mechanicOf`, the `iconFor` choices and fallbacks, stable spec keys (the key format is frozen), `normalize`, that every file named in the data exists, small/large/placeholder source picking, the matrix, and the HTML layer order. `shots.mjs` fails on a console error or a page wider than the phone.


## History

- **Tools overhaul T5 (2026-12-15)** — the page opens on **Ability pictures** (all 215 painted pictures by family, search by name or tag) with a **hotbar preview** over Oathwild's own region pictures (Vale, Caverns, Catacombs, Ash fields): tap a slot then pictures, slot sizes 40 / 52 / 64, a cooldown sweep on slot 3, repeats ringed red; kept per device. Pure half `js/hotbar.js` (`tests/hotbar.test.js`). The old Builder tab is now "Frame builder".