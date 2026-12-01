# Quaternius animals (CC0)

Animated low-poly animals by Quaternius (quaternius.com), CC0 1.0 (public domain: free for any use; credit appreciated,
shared/credits.json has the row). Downloaded 2026-11-25 from their Poly Pizza pages (poly.pizza/u/Quaternius) for
Oathwild's wildlife round.

| File | Animal | Clips |
|---|---|---|
| stag.glb | Stag | Idle, Idle_2, Idle_Headlow, Eating, Walk, Gallop, Gallop_Jump, Attack_Headbutt, Attack_Kick, Idle_HitReact_*, Death |
| cow.glb, bull.glb | Cow, Bull | same set as the stag |
| sheep.glb, horse.glb, raccoon.glb | Sheep, Horse, Raccoon | Idle, Idle_Eating, Walk, Run, Headbutt, Jump_*, Death |
| chicken.glb | Chicken | Idle, Idle_Peck, Run, Attack, Death |
| rat.glb | Rat | Rat_Idle, Rat_Walk, Rat_Run, Rat_Attack, Rat_Jump, Rat_Death |
| bat.glb | Bat | Bat_Flying, Bat_Attack, Bat_Attack2, Bat_Hit, Bat_Death |

Clip names carry their armature as a prefix ("AnimalArmature|Walk"); match on the part after the last "|".
Sizes are not real metres — scale each to its height (Oathwild `data/critters.json`).

## Added 2026-11-30 (Fauna Kit: "CC0 for now" for the scenery animals)

Downloaded from the Quaternius models on Poly Pizza (each page says "Public Domain (CC0)"; the file is the page's
`static.poly.pizza/<id>.glb`). Ultimate Animated Animals unless noted — same AnimalArmature and clips as the stag.

| File | Animal | Poly Pizza page | Triangles |
|---|---|---|---|
| fox.glb | Fox | https://poly.pizza/m/Bc97C66HKi | 1,848 |
| doe.glb | Deer (doe) | https://poly.pizza/m/T6Cs7tmMHJ | 2,096 |
| wild-horse.glb | Horse | https://poly.pizza/m/qvTrSG9pZF | 2,182 |
| donkey.glb | Donkey | https://poly.pizza/m/qmX6nhnvp7 | 2,000 |
| alpaca.glb | Alpaca | https://poly.pizza/m/bCVFD48i2l | 2,060 |
| pig.glb | Pig (older farm pack, like sheep.glb: one bone per leg, a picture atlas) | https://poly.pizza/m/u35l6uP5vj | 2,816 |

The Fauna Kit (`faunakit/js/models.js` `cc0Treatment`) smooths them (welded points, averaged normals) and paints them
(top light, darker belly, its brush-stroke fur picture) so they don't read as blocky; `faunakit/data/rigs.json` maps
their bones for the four-leg gait (`quaternius_animal`, `quaternius_farm`). Their hooves hang on IK bones outside the
leg — the rig map lists them (`hoofs`) so they follow the legs.
