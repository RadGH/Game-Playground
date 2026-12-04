# Ability icons that read at 32–48 px

The owner's note (2026-12-04): *"a lot of icons are too detailed for how small they are."* He's right. On a phone
action bar an icon is 32–48 pixels wide. A painted 1024 px picture full of texture, small sparks and soft lighting
turns into a brown smudge at that size: you can see something is there, but you can't tell Cleave from Ground Slam.

The answer is **lower detail on purpose, not lower quality**: fewer and bigger shapes, drawn so they still say what
they are after being shrunk 8×. This is the rule set for every ability icon in the kit's library
(`data/abilities.json`, `layers/abilities/`), and the brief to give anyone (Codex, a person, an image model) who
paints more.

## The rules

1. **One subject.** One bold central picture: a sword, a skull, a snowflake. A second thing only when it is the
   point of the ability (a bolt *on a* fist, a skull *in a* cloud), and then smaller.
2. **Big shapes.** The subject fills about 70% of the icon. Nothing smaller than about 1/12 of the width — if a
   detail would be under 3 px at 32 px, drop it.
3. **A thick dark outline around the whole silhouette** (about 1.5 px at 40 px). It separates the picture from any
   background — the class-coloured stone in Oathwild, or a plain tile elsewhere. Thin lines only *inside* the shape.
4. **Two or three main colours plus the element colour.** Steel + wood + fire, not a rainbow.
5. **Flat shading: one light band, one shadow band.** Light from the top left. No soft gradients, no texture, no
   noise, no glow halos (the kit adds the glow layer itself).
6. **Strong value contrast.** Light subject on a dark ground or the reverse. Squint: if the shape vanishes, it's wrong.
7. **No text, no numbers, no tiny particles.** Three big sparks, not thirty small ones.
8. **The kind of ability shows in the shape**, the element in the colour (below).
9. **Every ability on one bar has a different silhouette**, not just a different colour. The test checks the
   pictures are different; your eye checks the shapes are.
10. **Check it small.** Draw at 256 px (or larger), then look at the 32 px and 48 px contact sheets. Redo anything
    that turns to mush.

## One family per element

The colour says the element or school, so a bar reads as a family at a glance:

| Family | Colours | Typical shapes |
|---|---|---|
| Physical | steel, wood, leather | swords, shields, fists, boots, arrows |
| Fire | yellow core → orange → red | flames, fireballs, bombs, lava |
| Frost | white → ice blue → deep blue | snowflakes, shards, ice blocks |
| Arcane | lilac → violet | orbs, runes, rings, sparkles |
| Holy | white → gold | suns, crosses, wings, hammers of light |
| Shadow | violet → near-black | hoods, eclipses, crescents, voids |
| Nature | lime → leaf green, bark brown | leaves, roots, beasts, flowers |
| Lightning | white → yellow bolts, storm blue | bolts, clouds, sparks |
| Poison | lime → toxic green | drops, clouds, flasks |
| Bone and death | ivory bone, grave green | skulls, bones, ribs, tombstones |
| Blood and rage | pink → crimson | drops, claws, axes |
| Song | mint → teal | notes, drums, sound rings |
| Time | brass, bronze | clocks, hourglasses, locks |
| Star | white → pale blue | stars, comets |
| Clockwork | brass, iron | gears, bolts, turrets |

Each family also has a background (`families` in `data/abilities.json`: a two-colour disc and a ring colour) for a
game that shows icons without the kit's stone plate. Oathwild keeps its own look: the class-coloured stone, the
element glow and a hairline ring in the class colour, with the library picture on top.

## Shapes for kinds of ability

| Kind | Add to the subject |
|---|---|
| Strike / slash | a big crescent swoosh |
| Bolt / missile | a short tail behind it, pointing up-right |
| Nova / around you | a ring or a starburst around it |
| Ground area | an oval of ground under it |
| Rain / storm | a cloud above, several small copies falling |
| Dash / charge | three speed lines on the left |
| Leap | one curved arrow arcing up |
| Spin | two curved arrows around it |
| Heal | a green plus |
| Ward / shield | a dome, a hexagon, a shield shape |
| Summon | the creature's head (or paw / grave) |

## Before and after

`shots/abilities/before-after.png`: six class bars, before (the painted and generic glyphs) and after (the library),
at 48 and 32 px. Before, the Necromancer's nine spells show one bone picture; the painted ones are soft brown blobs at
32 px. After, each spell is its own shape and the bar reads at a glance.

![before and after](../shots/abilities/before-after.png)

## How the library is made (and how to add an icon)

The 215 icons are drawn **in code as vector shapes** (`tools/abilities/`), not painted. At 32–48 px that beat the
paintings: crisp edges, outlines that never blur, every icon in exactly the same style, and no cost. Painting is
still fine for big art (portraits, a talent-tree splash), and a painted icon can join the library if it passes the
32 px check.

1. Add a line to `tools/abilities/library.js`: `I('frost-lance', 'Frost Lance', 'frost', ['spear', 'line'], [...])`,
   built from the shapes in `motifs.js` (sword, flame, skull, snowflake…) and the effects (burst, ring, speed, arcUp,
   swoosh, spin…). The id is the **concept**, never a game's ability id.
2. `node iconkit/tools/make-abilities.mjs` writes `layers/abilities/<id>.svg` and `data/abilities.json`.
3. Map the game's ability to it in `data/ability-maps/<game>.json`.
4. `node iconkit/tools/ability-sheets.mjs` and look at `shots/abilities/library-32.png`. Redo what doesn't read.
5. `node --test iconkit/tests/abilities.test.js`.

## A prompt for painting one (Codex or an image model)

> Game ability icon, **{concept}**. One bold central {subject}, filling most of the square, centred. Flat cel shading:
> one light band top-left, one shadow band bottom-right, no texture, no gradients, no small details or particles.
> Thick dark brown-black outline around the whole silhouette. Colours: {2–3 colours} with a {element colour} accent.
> Transparent background, no frame, no text. Must stay readable when shrunk to 32 × 32 pixels.
