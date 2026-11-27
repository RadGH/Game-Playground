# Icon Kit

**Status:** prototype (2026-11-27). The first painted layers are in (gold frames, stone plates, 8 glyphs, 2 glows); 15 more glyphs are drawn SVG stand-ins. No game uses the kit yet. Oathwild is the first candidate. **Play:** `iconkit/` on the playground (8401 dev / 8400 stable). **Next:** paint the glyphs the Glyph matrix lists (most-used first), then wire Oathwild's `spellIcon` to `iconFor` once the owner approves the look. **Parked:** a second frame style (iron / silver), animated cooldown in the canvas renderer.

Layered spell and ability icons, in the style of early-2000s RTS spell buttons, that any game can use. The owner asked for this on 2026-11-27: "spell icons like warcraft 3 style, but with customizable icon backgrounds … a subtle color and background change based on the class … a consistent border overlay, square or circular options, with glow, glyph, background layers", plus a tool to review every icon in the games.

## The layer model

Every layer is a square picture on the **same canvas with the same centre**, so stacking needs no offsets. From bottom to top:

| # | Layer | Art | Coloured by |
|---|---|---|---|
| 2 | **Plate** (background) | grey cracked slate, circle or square | the **class** (`themes.json` `classes[].tint`), with the `color` blend at `strength` |
| 4 | **Glow** (optional) | white soft light | the spell's **element** (`elements[].glow`) |
| 3 | **Glyph** | painted symbol; *tintable* glyphs are light grey | painted: none. Tintable: the element (`glyphTint`, `multiply` blend) |
| 1 | **Frame** | antique gold ring with 8 studs, or a square | none: the same on every icon |

The glow and glyph sit in one box **cut to the plate's shape**, so a big painted glyph never runs under the frame. Painted glyphs also carry a measured per-shape `fit` (a scale) that keeps their art inside about 78% of a circle's opening and 80% of a square's. Drawn stand-in glyphs shown in a painted frame shrink by `inner / placeholderInner`. A warrior's Fireball and a mage's Fireball share the glyph but differ in the stone's colour. A mage's Fireball and Frost Shard share the stone but differ in glow.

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
- `data/themes.json`: class and element colours, fallback glyphs, element name words, aliases.
- `data/glyphs.json`: glyph rows `{ id, name, file, small, placeholder, element, mechanic, tintable, tags, fit }` plus the element and mechanic lists.
- `data/layers.json`: frames (with the measured opening `inner`), plates, glows, element → glow, defaults.
- `layers/codex/*.webp`: painted layers, 256 px + 64 px (the 64 is used for icons up to 48 device px). `layers/placeholder/*.svg`: the drawn fallback set (`tools/make-placeholders.mjs`).

## Art pipeline

1. Write the prompt in `tools/prompts/NN-name.txt` (the first batch is `01-first-test-layers.txt`). Contract: 1024², transparent PNG (or a #FF00FF background), subject centred, frames and plates on the same canvas, plates and glows in neutral grey or white.
2. Codex paints them into a folder (art only: Codex is not used for code).
3. `python3 -I iconkit/tools/import-layers.py <folder>`: keys out magenta if needed, moves each picture's visible art to the exact centre (the first batch was 2–25 px off), scales frames to 96% and measures their opening, sizes plates to sit just under it, measures each glyph's `fit`, writes the WebPs and updates `glyphs.json` / `layers.json`.
4. Open the Builder and Class sheet, and check the centring hairlines at 24/40/64/128.
5. The **Glyph matrix** tab lists the element × kind pairs Oathwild uses that have no painted glyph, most-used first. That list is the next batch.

The swirl glow (painted) reads as a white smoke squiggle, so it is optional and off by default (owner's lead, 2026-11-27).

## Review page tabs

- **Builder**: shape, glyph, plate, theme or custom colours, tint strength, glow, size, state. Shows the 4 layers separately and then the final icon (as on the concept sheet), every size as HTML and as a canvas picture with centring hairlines, every state, and the spec.
- **Class sheet**: every glyph in each of the 27 Oathwild classes' colours.
- **In game: Oathwild**: every spell on every class tree, its current icon (`spellIcon` from Oathwild's own `icons.js`) beside the kit icon, with match counts, a class filter, search, and "only fallbacks". Read-only: it imports Oathwild's `rules/data.js`, `rules/spells.js` and `client/ui/icons.js`. Those files plus `data/spells.json` and `data/classes.json` are in Thousandvale's `ALLOW` list for the public copy.
- **Old library**: the 192-icon SVG spell catalogue (`icons/`), Oathwild's class motifs, the Codex button icons and the item pictures, searchable.
- **Glyph matrix**: elements × kinds, showing painted / tinted-only / missing, how many Oathwild spells need each pair, and the painting to-do list.

The "Painted / Drawn" switch in the top bar flips every tab between the Codex art and the SVG stand-ins.

## Checks

```sh
node --test iconkit/tests/*.test.js                                   # also in npm run test:unit
flock /tmp/oathwild-browser.lock node iconkit/tools/shots.mjs         # every tab, desktop + 360x740 phone → iconkit/shots/
```

The unit tests cover theme lookups and aliases, `mechanicOf`, the `iconFor` choices and fallbacks, stable spec keys (the key format is frozen), `normalize`, that every file named in the data exists, small/large/placeholder source picking, the matrix, and the HTML layer order. `shots.mjs` fails on a console error or a page wider than the phone.
