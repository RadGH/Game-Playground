# Ability icons: painted pictures, no UI chrome

Two owner notes set these rules:

- 2026-12-04, first: *"a lot of icons are too detailed for how small they are."*
- 2026-12-04, second (lessons E1): *"I don't like the code drawn icons and was expecting them to be generated with
  design. I already mentioned before I don't like icons with UI interfaces in them, and all of them look like that."*

The code-drawn vector library (K7, commits c65dad48 / 756ce63c: outlines, flat bands, class stone and hairline ring
behind them) was **rejected** and removed. Every ability icon is now a **painted picture made by an image
generator**, and the game shows it **as is**.

## The rules

1. **Painted, not drawn in code.** An image model (or Codex) paints each picture. Hand-painted fantasy look,
   soft brushwork, the same style across the set. Never vector shapes, never programmer art.
2. **NO UI chrome.** The picture has no ring, circle frame, border, bevel, stone plate, medallion, coin, badge,
   button shape or hairline outline. That covers both the painting and what the game draws around it. A game may round the
   corners and nothing else. Cooldown sweeps, keybind numbers, charge counts and a slot highlight are game UI on
   top of or beside the picture. They are never part of it.
3. **One bold subject** in the centre, filling about 80% of the square: a fireball, a shield, a skull. Add a second
   thing only when it is the point of the ability, such as a skull *rising out of* a grave.
4. **Thick, chunky shapes and strong contrast**: a bright subject on a darker backdrop. If a detail would be under 3 px
   at 32 px, leave it out. Thin subjects (a spear, a single lightning line) read worst, so give them a glow or make them thicker.
5. **Few colours.** Use the element family's colours below, not a rainbow.
6. **A simple painted backdrop that fills the square edge to edge**: a soft colour field in the family colour with
   a gentle darker vignette. No scenery. Keep it full-bleed, with no cut-out and no transparent background.
7. **Every ability on one bar has a different subject**, not just a different colour. The tests check that no two
   abilities share a picture. Your eye checks that the shapes differ.
8. **Check it small.** Generate at 1024, then look at the 64 / 48 / 32 px contact sheets. Regenerate anything that
   turns to mush or shows a frame.

## Colours per element family

The colour names the element or school, so a bar reads as a family at a glance. These are the `families` in
`data/ability-prompts.json`. The prompt uses them word for word.

| Family | Colours | Backdrop |
|---|---|---|
| Physical | polished steel, warm wood and leather brown, bright white highlights | warm dusty brown-grey |
| Fire | yellow-white hot core, bright orange and deep red flames | deep ember red fading to near black |
| Frost | white, pale ice blue, deep sapphire | deep cold midnight blue |
| Arcane | glowing lilac, bright violet, magenta light | deep indigo purple |
| Holy | radiant white and warm golden light | warm amber gold fading to dark bronze |
| Shadow | glowing violet light against black shadow | near-black deep violet |
| Nature | lush leaf green, lime highlights, bark brown | deep forest green |
| Lightning | blinding white-yellow lightning, electric blue | dark stormy navy |
| Poison | toxic lime and sickly yellow-green | murky dark olive |
| Bone and death | pale ivory bone, ghostly green glow | dark grave green-grey |
| Blood and rage | crimson, dark blood red, steel | deep dark red |
| Song | bright mint and teal glow, warm gold | deep teal |
| Time | polished brass, bronze, warm gold light | dark warm umber |
| Star | brilliant white starlight, pale sky blue | deep starry night blue |
| Clockwork | polished brass, copper, dark iron | dark smoky brown |

## The prompt template

The template is one style block plus the subject, the family colours and the family backdrop. It is stored in
`data/ability-prompts.json` (`style`, `families`, `icons`), and `tools/paint-abilities.mjs` fills it in:

> A hand-painted fantasy spell picture, painterly brushwork like a classic 2000s fantasy MMORPG ability painting.
> Close-up: **{Subject}**. The subject is huge, bold and centred, filling about 80 percent of the picture, drawn with
> thick chunky shapes and a clear silhouette, bright glowing light on it against a darker background, strong light
> and dark contrast, only a few colours and very little small detail, so it still reads when shrunk to a tiny size.
> Colours: **{family colours}**. Background: **{family backdrop}**, a soft smooth painted colour field with a gentle
> darker vignette, filling the whole picture right to the edges. Full-bleed close-up painting, cropped edge to edge,
> nothing around it.

**Negative prompt** (for a model that takes one; FLUX does not):

> frame, border, ring, circle frame, circular frame, medallion, coin, badge, button, bevel, stone plate, emblem,
> plaque, hairline outline, rounded square, vignette ring, UI, user interface, game HUD, text, letters, numbers,
> watermark, logo, signature, photo, photorealistic, 3D render, tiny details, clutter, many small particles, multiple
> separate objects

The template avoids the word *icon* on purpose. With FLUX, "icon" tends to pull in a rounded-square button or a coin
frame, while "painting, full-bleed, cropped edge to edge" does not. FLUX has no negative prompt, so the template never
names a frame, not even to say "no frame". Every finished picture goes through the edge check instead (below).

**Subjects** are one short visual sentence in `icons`: what to paint, not what the ability does. For example
`"a big grinning skull and bony arm bursting up out of a grave mound, green ghost light"`, not "raises a skeleton".

## Model and cost (2026-12-04)

| Model | Price (fal.ai, 1024², billed per megapixel) | Verdict |
|---|---|---|
| `fal-ai/flux/dev` | US$0.025 | **used**: bold subjects that fill the square, good painterly look |
| `fal-ai/flux/schnell` | US$0.003 | tried: subjects come out small and the look is flatter |

Every paid call is logged in `avatar-3d/fal/data/spend.json` (tag `iconkit-k7-paint`). The runner refuses to pass
its cap (US$10 by default, `--cap` lowers it). Use images only: never Patina, never a fal 3D model.

## How to make or redo a picture

1. Add or edit the subject in `data/ability-prompts.json` `icons` (the id is the **concept**, never a game's
   ability id). Add a row to `data/abilities.json` `icons` for a new concept (`id`, `name`, `family`, `tags`).
2. `node iconkit/tools/paint-abilities.mjs <id…> --model dev` writes `iconkit/_raw/abilities/<id>.png` (the 1024
   source, not committed) and its `.json` (prompt, seed, price). For a redo, add `--seed <n> --variant r1` and set
   `"picks": { "<id>": "r1" }` in `data/ability-prompts.json`.
3. `<blender python> -I iconkit/tools/finish-abilities.py` writes `layers/abilities/<id>.webp` (256 px). It also runs the
   edge check and stamps the result into `data/abilities.json`.
4. `<blender python> -I iconkit/tools/ability-sheets.py` writes the contact sheets to `shots/abilities-painted/`.
   Look at `library-32.png` and `library-48.png`. `--raw` also writes `raw-review.png` with each painting's edge score.
5. Map the game's ability in `data/ability-maps/<game>.json`, then run `node --test iconkit/tests/`.

## The edge check: no ring, frame or plate

`tools/finish-abilities.py` `edge_ring()` treats a frame as a band of **one colour running all the way round** the
picture, either square at the edge or a circle round the centre, with a **sharp step** to what lies inside it. A
painted backdrop changes slowly, and a subject covers only part of any ring, so both score low.

- Score = the strongest step ÷ (the spread of colour along that ring + 6). It is taken over every square band in the
  outer 20% (including a band starting at the very edge, like a plate or a bevel) and every circle with a radius of
  25–50% of the width.
- The limit is `ringLimit` 3.0. Synthetic tests run on every finish: a square frame scores 34, a circle ring 23, a
  stone plate 17 and a medallion 6.3, while a plain vignette painting scores 0.6. Real paintings score 0.2–2.1. The
  highest is Fire Nova, whose subject *is* a ring of fire, and it still passes.
- `tests/abilities.test.js` checks that every row's stamp is for the file on disk (sha1) and under the limit. A new
  picture therefore cannot skip the check.

## How a game shows it

`kit.iconFor(row, cls, { game })` returns `spec.kind: 'picture'` for a mapped ability, whatever frame or shape the
game asked for. `kit.iconHtml(spec)` draws the painted square with rounded corners only (`.ik-picture`,
`PICTURE_RADIUS` 12%): no plate, no frame, no glow. Cooldown, mana washes, cast bars and stacks still sit on top.
`kit.abilityPicture(game, id)` gives the picture's URL for a game that draws its own `<img>`.

In Oathwild, the action bar slot (`css/hud.css` `.hud-slot`) holds the picture as is. The class colour is a thin bar
along the slot's bottom edge (`css/ability-icons.css` `.ow-ab-cls`), never a plate behind the picture.
