# Fauna Kit — who lives in every biome, and the animals themselves

**Status:** **F2 (2026-12-16, tools overhaul follow-up): animals keep to their ground** — In a biome, coast and river biomes get their water (the Biome Kit water scene: a sea shore for beach / tide shore / sea cliffs / mangrove / glacier, a river for riparian and the rainforests, a pond for swamp / fen / haunted marsh); `js/shore.js` samples it (depth, metres to the water) and the habitat rules place every group: water animals in water ≥ 0.3 m, shore animals within 5 m of it (seals on the beach, never on the cliff top), water-edge ones within 5 m, land animals only on dry ground; the large animals keep to it as they move (Crowd Kit `blocked(x, z, agent)`). **T6 (2026-12-16, tools overhaul):** the **seal** and the **monkey** are built in code (`js/wild.js`), the last two matrix animals with no model — every animal in the matrix is now drawn (see "Code-built large animals (T6)"). **T5 (2026-12-15, tools overhaul):** the bird line-up folds into rows on a phone. prototype, round 1 (2026-11-30). The matrix (60 animals × the Biome Kit's 46 biomes), 12 bird kinds with 57
looks built in code, 22 small-animal kinds with 86 looks, a four-leg gait for any rigged model (the fix for the fal
animals' front legs), the camel test (ours / fal.ai / free CC0) and the costed proposal for the large animals. Birds round 2: seamless necks, true sizes beside a person,
flight that flexes and banks, and a reusable flocking system (Birds → Flocking). Oathwild draws its hunted animals with it (fal set + the kit hen, rat and bat, 2026-12-01). Wyrmroad (R5, 2026-12-16) draws its Wingspawn and the boss Gloomwing as the kit bat (`makeBird('bat')`, wingspan 2 m / 4.4 m, the creature's own colours on the three paint slots; its `js/render/hd.js buildBat`).
**Herd + mount check (2026-12-01):** feet now stay planted on bends, turning on the spot and on slopes (they skated / hung in
the air before), a reusable rider-on-the-saddle (`js/rider.js`), herds go through narrow gates (Crowd Kit), a **Herd + rider** view.
**Larkfield round 3 (2026-12-02):** farm animals' days (`js/farm.js`: out on fair days, in at rain / dusk, herds through
pasture gates, the dog's dusk round), chicks, ducklings and bees, farm pose clips (`js/poses.js`), young ones by bone scale
(`js/young.js`), valley birds without the swarm (`js/valley.js`), the CC0 pet search + pet test + code-built pet kit
(`js/pets.js`), read sizes for a top-down camera, and a **Farm** tab that shows it all through Larkfield's own camera.
**Play:** http://localhost:8401/faunakit/ (dev; on a phone http://192.168.1.111:8401/faunakit/) — views Birds (line-up · living flocks · flocking) · Small
animals · Animals · Farm (farm day · poses · young · valley birds · pet test) · In a biome · Herd + rider · Who lives where · Camel test · Four-leg walking.
**Next:** Larkfield draws its farm with `createFarmAnimals` + the poses / young / valley birds (lead, L10); a polish pass on
the code-built pets before round 4 shows them; the owner looks at the geese V, the pet test and the young (calf, kid and foal now have their own
models: "Young farm animals"); Oathwild seats its rider with `attachRider`; the owner picks a camel.
**Parked:** see "Not done" at the bottom.

Owner, 2026-11-30: *"I noted in feedback on oathwild about animals having blocky look like [block-built game] characters and think
we need to locate existing or design our own animals matching all of the different biomes using another matrix. We
should have a few bird varieties with their own variations. I'm not sure where best to place creatures as our other
creature library was farhold-grade graphics and out dated."*
And later the same day: *"fal.ai may work but the animations for four legged animals is weird. They move both front legs
together at the same time and look like it's bending. Can we fix that too?"* — *"Let me see your version, fal.ai, and
one or more free cc0 models for a camel and we'll decide based on that."*

**Where creatures live from now on: this kit.** Birds, small animals, who-lives-where and four-legged walking are here;
the old procedural creatures page (`avatar-3d/creatures.html`, the "farhold-grade" one) stays archived. Monsters stay in
`avatar-3d/fal/` (paid models) — their four-legged ones now have a better walk here.

## Use it

One file is the door: **`js/kit.js`** (needs an import map with `three`). A server, world generator or test that has no
three.js imports the pure half, **`js/plan.js`**, directly.

```js
import { planBiome } from '../../biomekit/js/kit.js';
import { planFauna, makeFlock, makeCritter, update } from '../../faunakit/js/kit.js';

const plan = planBiome('riparian', { size: 140, seed: 4, groundAt });       // the Biome Kit's plan (or planRegion)
const fauna = planFauna(plan, { seed: 1, time: 'day', groundAt });          // plain data — same plan + seed → same list
for (const s of fauna.spawns) {
  if (s.drawn === 'bird') scene.add(makeFlock({ kind: s.kind, count: s.count, area: { x: s.x, z: s.z, r: s.radius }, perches: s.perches, groundAt, water: s.water ? { y: s.y } : null }).group);
  if (s.drawn === 'critter') scene.add(makeCritter(s.kind, { count: s.count, area: { x: s.x, z: s.z, r: s.radius }, groundAt, water: { y: s.y } }).group);
  // s.drawn === 'model': a large animal — see data/rigs.json + js/models.js (loadAnimal) for the ones we have
}
// every frame: update(dt, camera)     (skittish animals flee the camera)
```

| Call | What you get |
|---|---|
| `faunaList()` | every animal: `{ id, label, class, status, source, fantasy, drawn }` (`drawn`: bird / critter / model) |
| `faunaFor(biomeId, { time })` | what lives in a biome, most common first: level, group size, day / night, temper, habitat, how it moves, model status |
| `planFauna(plan, { seed, time, density, groundAt, avoid, water, roofs, classes, maxGroups })` | `{ spawns, counts }` — each spawn `{ kind, count, x, y, z, radius, habitat, move, active, temper, status, perches?, water?, seed }`. Placed from what the plan holds: birds near trees (perches = the trees' crowns), frogs / herons / fish by its reeds and pools, butterflies at its flowers, lizards on its rocks; fish never where there is no water |
| `perchesFromTrees(trees)` | Tree Kit items → perch points up in the crowns (add `roofs` for houses) |
| `makeBird(kind, { seed, look, quality })` | one bird; `.pose({ mode: perch \| flap \| glide \| soar \| takeoff, t, at, yaw })` |
| `makeFlock({ kind, count, area, perches, groundAt, water, wind, seed, quality, style, looks })` | a living flock: one instanced draw per look |
| `createFlock({ kind, count, preset, bounds \| path, heightAt, perches, obstacles, wind, seed, quality, … })` (`js/flocking.js`) | a flying flock by the flocking rules (swarm / V / soaring / loose / a hunting hawk) — see **Flocking** below |
| `createFlockingSim(opts)` (`js/flocking-sim.js`, pure) | the same flock without three.js (a server, a test) |
| `makeCritter(kind, { count, area, groundAt, water, seed, quality, looks })` | a living group of small animals |
| `update(dt, camera)` | moves every live flock and group |
| `bodiesFor(type, kind, opts)`, `hasBody(key)`, `handBody(need, mesh)` (`js/draw.js`) | bodies built elsewhere (a worker) and handed in, so a new kind's first group builds nothing on the main thread — see "Bodies built off the main thread" |
| `prepareKinds({ birds, critters })` (`js/draw.js`) | each kind's true-size fits (every look) and painted material made now, behind a loading screen |
| `createGait(group, rig, { hip, style, groundAt })` (`js/gait.js`) | four-legged walking for any rigged model; `g.update(dt, { speed })` after moving the group |
| `loadAnimal(id, { groundAt })` (`js/models.js`) | a row of `data/rigs.json` (fal wolf / bear / boar / lion / horse / camel, the CC0 camel, our camel, the Quaternius stag) loaded and walking |

**Quality:** High / Medium / Low pick the detail (Low ≈ half the triangles, same outline) and the count (100 % / 80 % /
50 %). Tiny insects always use Low. **Performance:** a flock of 140 songbirds is one draw call; the flock view (146 birds
of 12 kinds, 21 draws) and every line-up run at 60 fps on this PC; a whole biome with its grass and ~200 animals at 42-49.

## The matrix (`data/fauna.json`)

60 animals: 12 birds, 4 small mammals, 8 insects, 6 reptiles / frogs / fish / crabs, 21 large animals, 9 fantasy.
Every Biome Kit biome has a row (4-19 animals each; the test fails if a biome is missing or a name is wrong), each
animal marked **A**bundant / **C**ommon / **U**ncommon / **R**are. Per animal: size, group size, day / night / dusk,
temper (skittish, harmless, defensive, hostile, tame), habitat (open, trees, canopy, water edge, under water, rocks,
flowers, shore, sky…), how it moves, groups per hectare, where its model comes from, its variations and the animations
it needs. The "Who lives where" view shows it as a coloured table with each animal's model status.

| Status | Animals |
|---|---|
| **Ready, made here (34)** | birds: songbird, crow / raven, gull, hawk / eagle, owl, duck, goose / swan, heron / stork, parrot, hen / rooster, bat, spirit bird · small: rabbit, hare, squirrel, rat / mouse, frog / toad, fish shoal, butterfly, moth, fireflies, dragonfly, midge swarm, snake, lizard, crab, beetle, scorpion · fantasy: moon hare, spore toad, glow moth, ember salamander, crystal beetle, sky ray |
| **Ready, fal model (Round 3)** | every other large animal: deer, elk, moose, reindeer, fox (+ frost fox as a tint), wolf, boar, bear, polar bear, badger, raccoon, otter, goat, ibex, mountain goat, yak, musk ox, mammoth, antelope, zebra, lion, warthog, camel, horse, pony, donkey, llama, cow, bull, ox, pig, sheep, village dog and cat, fey deer, shadow hound (the wolf, tinted) — see Round 3 below |
| **Ready, rigged model made here (2, T6)** | seal (3 coats), monkey (3 coats) — `js/wild.js` |
| **Needs a model** | none (2026-12-16). This table said "14 need a paid model" until T6, but Round 3 had already bought 12 of them. |

## Birds (`js/birds.js`, `js/flock.js`)

Twelve kinds × their looks (57 in all), each bird a little different from its seed (size ±10 %, colour, a crest now and
then): **songbird** (sparrow, finch, robin, swallow, starling, bluebird, wren), **crow** (carrion crow, raven, hooded
crow, jackdaw, magpie), **gull** (herring gull, black-backed gull, tern, kittiwake), **hawk** (buzzard, red kite, golden
eagle, sea eagle, vulture, falcon), **owl** (tawny, barn, snowy, eagle owl, little owl), **duck** (mallard drake and hen,
teal, shelduck, white farm duck), **goose** (grey, dark, white farm goose, swan), **heron** (grey heron, egret, stork,
crane), **parrot** (scarlet, blue and gold, green, cockatoo, lorikeet), **hen** (brown, white, speckled, rooster, black),
**bat** (brown, fruit bat, pale) and the fantasy **spirit bird** (dawn, moon, fey, ember — glowing feather edges and long
streamers).

How they are made: a smooth egg-shaped body, a neck and head, a beak shaped for the kind (cone, thick, hooked, gull,
dagger, flat bill, parrot), eyes with a glint, wings of real overlapping feathers (a covert panel, secondaries, primaries
— fingered for crows and hawks, swept for gulls and falcons, a leather sheet with finger bones for bats), a tail of the
kind's shape (notched, forked, wedge, fan, streamers), legs with toes (webbed for swimmers). Painted in colour regions —
back, belly, accent, and fixed patterns (caps, hoods, masks, bibs, breasts, wing bars, speculums, combs) — over a painted
feather picture with the light baked in (rule 77: no untextured models). Everything moves on the graphics card: wings
fold onto the flanks, flap with the tips lagging, glide and soar raised; heads peck and look about; tails dip; legs tuck
in flight. Flock behaviours: murmuration (boids) with landing on crowns / ground to hop and peck; V formation; circling
and soaring with a few flaps to climb; perch-to-perch; swimming and dabbling; wading and striking; walking and pecking
(hens); flitting (bats); slow loops (spirit bird). Skittish birds take off when the camera walks up.

**Necks (round 2):** the chest, throat, neck and head are ONE lofted tube that starts on the body's last ring (the very
same points, normals welded across) and ends inside the head oval, so there is no seam, step or open end from any angle.
The head turns about the base of the neck and each ring of the neck takes a growing share of that turn (0 at the chest,
1 at the head), so a peck or a look round bends the neck instead of swinging a stiff tube out of the body.
`tests/birds.test.mjs` checks every kind and look in nine poses (perched, pecking, looking ±1.6 rad, banking): the
chest seam stays shut (< 1 µm), the neck's end stays inside the head, no ring is more than 1.6× its neighbour.

**True size (round 2):** `BIRDS[kind].real` = the real bird the kind is drawn as, its field-guide length (beak to tail
tip, stretched out), wingspan and standing height, plus each look's own length (`cm`). The builder fits itself to them:
length and wingspan within 6 % for every kind, each look at its own length (a swallow's streamers, a magpie's tail…).
Standing height is a posture and lands within 22 % (crows, hawks, owls, geese and hens stand a little low).

| Kind (drawn as) | Length | Wingspan | Standing height | Looks (real length) |
|---|---|---|---|---|
| Songbird (house sparrow) | 16 cm | 24 cm | 10 cm | finch 12, robin 14, swallow 18, starling 21, bluebird 17, wren 10 |
| Crow (carrion crow) | 47 cm | 98 cm | 27 cm | raven 64, hooded 47, jackdaw 34, magpie 45 |
| Gull (herring gull) | 60 cm | 1.40 m | 36 cm | black-backed 71, tern 33, kittiwake 40 |
| Hawk (common buzzard) | 54 cm | 1.20 m | 42 cm | red kite 63, golden eagle 85, sea eagle 86, vulture 100, falcon 42 |
| Owl (tawny owl) | 38 cm | 94 cm | 33 cm | barn 34, snowy 60, eagle owl 66, little owl 22 |
| Duck (mallard) | 58 cm | 90 cm | 30 cm | mallard hen 55, teal 36, shelduck 61, white farm duck 65 |
| Goose (greylag) | 82 cm | 1.60 m | 70 cm | dark goose 95, white farm goose 85, swan 150 |
| Heron (grey heron) | 95 cm | 1.75 m | 95 cm | egret 95, stork 105, crane 115 |
| Parrot (scarlet macaw) | 85 cm | 1.00 m | 40 cm | blue and gold 83, green 70, cockatoo 48, lorikeet 28 |
| Hen (farm hen) | 46 cm | 75 cm | 40 cm | white 46, speckled 44, rooster 55, black 44 |
| Bat (big brown bat) | 11 cm | 32 cm | — | fruit bat 24, pale bat 9 |
| Spirit bird (fantasy) | 1.10 m with streamers | 1.60 m | 60 cm | — |

The line-up's **True size** switch shows them like that, smallest to largest, beside a 1.8 m wooden figure and a post
banded every 10 cm (**All the same** draws them one size, as before). Legs now have a feathered thigh, the backward heel
joint and a bare shank; the heron's shank is about 1.6 cm across and its legs about half its height.

**Flight that never goes stiff (round 2, all in the material — still one instanced draw):** a longer, stronger
downstroke and a quicker upstroke; on the upstroke the hand folds back at the wrist and its tip bends; in a glide the
wings keep a slow breathing flex, the two sides set a little differently, the hand curls up at the tip and the
primaries part like fingers (most on hawks and crows); in a turn the body banks (tan bank = speed × turn rate / g), the
wings set differently, the tail fans and twists to steer and the head stays level and looks about; a glider puts in a
short burst of flaps every few seconds, a soaring bird a single slow beat; the neck reaches forward in flight (geese,
ducks) and the upright body of an owl, hawk or parrot levels out. Per bird the drawing reads one more vec4 (`iAnim3`:
flex clock, bank, tail fan) — with the instance matrix that is WebGL 2's full 16 attributes.

## Flocking (`js/flocking.js`, `js/flocking-sim.js`)

Owner, 2026-11-30: *"Can we add to the Birds tab a Flocking system where multiple birds of the same type fly in flocks,
with semi-realistic flocking behaviors. Some fly in swarms and others fly in v-formation. It should be reusable code so
games could add them as decoration, or maybe more."*

**Birds in your game as decoration, in 3 lines:**

```js
import { createFlock, update } from '<playground>/faunakit/js/kit.js';
scene.add(createFlock({ kind: 'songbird', count: 150, bounds: { x: 0, z: 0, r: 90 }, heightAt: terrainHeight }).group);
// every frame: update(dt, camera)   — or flock.update(dt, camera) with { autoUpdate: false }
```

| Preset | Kinds (by default) | What it does |
|---|---|---|
| `swarm` | songbird (starlings, sparrows), bat | each bird watches only its 7 nearest (a starling's real rule), so turns run through the flock in waves; keeps ~1–2 m from neighbours; the flock splits round two drifting centres and joins again; panic (a hawk, a scatter) packs it tighter and faster |
| `v` | goose, duck, heron | a V at ~35° either side of the line of flight, each bird in the wake slot behind the one ahead; the V turns as one piece; wing beats ripple back along each arm; every 22–34 s the leader drops to the end of the shorter arm and the next bird leads; `onHonk(e)` fires then (and now and then) |
| `soar` | hawk, gull, spirit bird | circle in rising air on still wings, climb to its top, glide out to the next one sinking; tips curled, tail spread; one slow beat now and then |
| `loose` | crow, parrot, owl, hen | a straggly group, wide spacing, flap-and-glide |
| `chase` | (a predator) | `createFlock({ kind: 'hawk', count: 1, preset: 'chase', prey: otherFlock })`: stoops at the nearest bird, misses, climbs away, comes again; give the prey `setThreats([...])` and it flees |

`createFlock(opts)` → `{ group, sim, birds, update(dt, camera), scatter(point, { radius }), land(), takeOff(),
setPreset(name), setThreats(list), debug(), stats(), dispose() }`. Options: `kind`, `count`, `preset` (`auto` = by kind),
`bounds` (`{ x, z, r }` circle or `{ min: [x, z], max: [x, z] }` box — a hard edge, soft push from 80 %), `path`
(`[[x, height, z], …]` — the flock goes round it), `heightAt(x, z)` (terrain: looked ahead 1–2 s, never flown below),
`band` ([low, high] m above the ground), `perches` (`[{ x, y, z }]` — `land()` puts each bird EXACTLY on its own point;
birds beyond the perches land on the ground at `heightAt`), `obstacles` (spheres `{ x, y, z, r }`, boxes `{ min, max }` —
never entered, except the tree a bird is landing in), `wind` (`{ x, z }` m/s drift), `fleeCamera` (m), `threats`,
`cycle` (lands and takes off by itself when it has perches), `seed`, `quality` (High / Medium / Low: model detail, how
many neighbours each bird watches, rules 30 / 30 / 20 times a second), `look`. The rules run at a fixed step, so the
same seed and the same frames give the same flight on every machine. Speed limits and a turn-rate limit per preset; a
V follower may slow to hold the inside of a turn.

**Cost:** one draw call per flock; 200 starlings cost ~0.5 ms a frame of rules on this PC (`createFlockingSim`), the
Flocking view runs at 60 fps with 160 birds + a hawk. `makeFlock` (above) stays the living-flock behaviour for a biome
(perch-hopping, swimming, wading, walking hens); `createFlock` is the one for birds in the sky.

**On the page:** Birds → **Flocking** — pick a kind, how many (3–400), the formation (by kind / swarm / V / soaring /
loose), **Scatter / Land / Take off**, **Show the rules** (green: who a bird watches; yellow: V wake slots; blue: rising
air; red: the swarm's centres), **A hawk hunts**, **Camera follows**; rolling hills and a wood whose crowns are perches.
URL: `?view=birds&mode=flocking&kind=goose&preset=v&count=20&rules=1&hawk=1`.

## Small animals (`js/critters.js`, `js/critter-sim.js`)

22 kinds, 86 looks: rabbit, hare, moon hare, squirrel, rat / mouse, frog / toad, spore toad, fish, butterfly (with eye
spots and swallowtails), moth, glow moth, firefly, dragonfly, midges, snake (grass snake, adder zig-zag, desert, coral
rings, python), lizard, ember salamander (glowing cracks and frill), crab, beetle (stag beetle, ladybird…), crystal
beetle, scorpion, sky ray. Moving: hopping with ear flicks, dash-and-freeze, shoals that scatter together, fluttering and
resting with wings up, drifting and blinking, a dancing swarm, slithering with the body wave matched to the speed,
crawling, sideways scuttling, rippling glides. Fireflies and glow moths are real insects whose tails / wings glow (rule
72: no glowing blobs standing in for a creature).

## Four-legged walking (`js/gait-core.js`, `js/gait.js`, `data/rigs.json`)

**The cause** (owner: "they move both front legs together at the same time and look like it's bending"): the fal
four-legged animals are moved by `avatar-3d/fal/js/beast.js`. Its **run** is a bound — hind feet at 0 and 0.1 of the
stride, front feet at 0.5 and 0.6 — with the spine flexed ±0.2 rad and the hips pitched: both front legs go together and
the back bends. Every leg is swung by a fixed angle on a clock, never to a spot on the ground, so feet slide at every
speed but one, and the walk can't change with speed. **Who shows it today:** Oathwild (`js/client/render/actors.js` →
`createFalCharacter`): the dire wolf (Vale / Thornmere wolves), bristleback boar, brown bear (and Old Scarback), mountain
lion and the riding horse — it plays `run` from 3.6 m/s, `sprint` falls back to `run`, and every lunge plays `run`.
Wyrmroad (`js/render/hd.js`): the dire wolf and the drake, same file. Neither game was changed (owner rule: report, don't
change).

**The fix:** every foot is **placed**. The gait clock picks the gait from the speed and the animal's size (Froude
number: walk → trot ≈ 0.45, → canter ≈ 1.9, → gallop ≈ 3.4): a four-beat **walk** (left hind, left fore, right hind,
right fore), a diagonal **trot**, a lateral **pace** for camels, a three-beat **canter**, a four-beat transverse
**gallop** where no two feet land together. A foot on the ground stays put while the body passes over it (the test
walks the body and checks every planted foot moves < 4 mm); a lifted foot arcs forward to its next spot with the toe
down. A two-bone reach sets each leg (front middle joint bending forward, hind hock back), the feet follow the ground
on slopes (`groundAt`), the body stays level with a small bob, roll (pacers), nod and sway; standing animals breathe,
look about and graze now and then. Any rigged four-legged model works with a row in `data/rigs.json` naming its hips,
spine, neck, head, tail and each leg's three bones — our free rig (`quad_rig`, every fal animal) and the Quaternius
animals are mapped; the "Four-leg walking" view shows the old motion and the new gait side by side on the same wolf.

## Camel test (owner: "we'll decide based on that")

Three camels, same light, same gait (walking, pacing — camels pace — galloping, grazing), stats under each. Pictures:
`faunakit/shots/desktop-camels.png` (line-up), `desktop-camel0.png` (ours, close), `desktop-camel-pace.png` (fal, pacing),
`desktop-gaits.png` (old vs new walk). (Shots are not committed: `node faunakit/tests/shots.mjs --jobs "camels~view=camels&mode=walk"`.)

| Camel | Triangles | Picture | Licence | Cost | Verdict |
|---|---|---|---|---|---|
| **fal.ai** (Tripo P1 + our free rig) | 4,000 | 2048 × 2048 painted | ours (paid) | **US$0.50** (one model, no rig fee, no retry) | **Best.** The hand-painted character look the owner wants: drawn face, shaggy hump, woven cloth with tassels; paces cleanly on the new gait. One fixed look (a second colour = a tint); tassels and halter stretch a little when the legs swing. |
| **Ours** (procedural, `js/camel.js`) | 9,252 (Low 2,512) | painted in code | ours | free | Second. Smooth, painted, a real hump, knobbly knees, two-toed pads, any colour or size, walks on the same gait. But simpler and softer up close: no drawn face detail, the cloth is a painted patch, the shoulders show where the legs join. Good enough far away or in herds; not hero quality. |
| **Free CC0** (OpenGameArt "Camel basemesh", noway 2013) | 8,968 after smoothing (727 as published) | none — painted here | CC0 1.0 | free | Third. A good outline, but no face, eyes, hair or picture and no rig (rigged here): a plain statue next to the other two. Not worth using. |

How the fal camel was made (one paid step): Codex drew the reference (free, `ref/camel.prompt.txt`), Tripo P1 made the
textured model (`camel-tripo`, US$0.50, recorded in `avatar-3d/fal/data/spend.json` — the account total is now
US$49.20 of the US$50 added, so about **US$0.80 is left**), then free Blender steps (turn to front, reduce to 4,000
triangles, `quad_rig.py --straighten`) → `avatar-3d/fal/models/final/camel.glb`. Blender on this PC is 2.93: the fal
Blender scripts ran unchanged through a small wrapper that drops two newer export options (WebP pictures).

**Recommendation:** fal.ai for the big hero animals (deer, fox, horse, farm animals…), our code for birds and every small
animal, the new gait for all four-legged models. Free CC0 / CC-BY packs are not better than what we have (survey below).

## Survey of sources (also in `data/fauna.json` "sources" and the "Who lives where" view)

| Source | Licence | Verdict |
|---|---|---|
| This kit's code | ours | **Use** for all birds and small animals |
| fal.ai models we have (wolf, bear, boar, lion, horse, camel) | ours (paid) | **Use** — the painted look; tints give polar / black bears, white / black wolves, shadow hounds |
| Quaternius animated animals (in `assets/quaternius/animals`, what Oathwild uses) | CC0 | **Replace** — the flat-shaded "blocky" look; hen, rat and bat are now made here |
| Quaternius's other packs (LowPoly Animated Animals, Farm Animals, Animal Pack Vol. 2) | CC0 | not downloaded — same flat style |
| Kenney animal / cube kits | CC0 | no — even blockier |
| Poly Pizza (Google Poly archive) — e.g. its six camels | mostly CC-BY 3.0 | no — unrigged, every model a different style (the camels found were CC-BY, not CC0) |
| OpenGameArt | CC0 / CC-BY | flat-shaded 3D or 2D sprites; one CC0 camel base mesh downloaded for the test (above) |
| Sketchfab CC0 / CC-BY stylised animals | per model | not downloaded — needs an account, every animal a different painter and rig |
| Paid packs (e.g. CGTrader stylised forest animals, ~US$10 a pack) | royalty-free, not CC0 | possible, but fal matches our other models and costs about the same per animal |

## Proposal: paid models for the large animals (NOT spent — owner to approve)

Per animal: **Tripo P1 US$0.50** (from `spend.json`: 51 Tripo jobs, US$25.50) — the drawing (Codex), the four-leg rig
(`quad_rig.py`) and the walking (this kit's gait) are free. **US$0.65** with the usual 30 % margin for a model that
comes back wrong (owner rule: no redos without asking). **Top up the fal account first** (about US$0.80 left).

| Priority | Models | Base | +30 % |
|---|---|---|---|
| **Must** (7) | red deer stag; doe (fawn = 55 % size); red fox (arctic, fennec and the fantasy frost fox are tints); wild horse without saddle (pony = 80 %); sheep; cow; goat (mountain goat = tint) | **US$3.50** | US$4.55 |
| **Should** (6) | pig; bull / ox; elk; antelope; ibex; fey deer | +US$3.00 → **US$6.50** | US$8.45 |
| **Nice** (8) | badger; raccoon; yak / musk ox; mammoth; otter; seal (risk: no legs — needs a simple body-bend rig, free code); monkey (risk: climbing); shadow hound's own model (the tinted wolf works now) | +US$4.00 → **US$10.50** | **US$13.65** |

The must list covers every village and the most-seen wild animals for US$3.50.

## How Oathwild switches over

**Hunted animals: done 2026-12-01 (Oathwild report #195, "block based like [a block-built game]").** `prototypes/oathwild/data/critters.json` names a `fal` model (sheep, cow, bull, deer, wild horse, raccoon → `fa-*.glb`, loaded by `avatar-3d/fal` `createFalAnimal` on the four-leg gait) or a `kit` body (hen and bat → `makeBird`, rat → `makeCritterOne`); the Quaternius file is only the fallback if those fail to load (`js/client/render/critters.js`). Ambient life (step 1) is still to do.

1. **Ambient life (client only, nothing on the server):** after the world's Biome Kit / World Build plan for an area is
   known, `planFauna(plan, { seed: areaSeed, time })` → `makeFlock` / `makeCritter` for every `bird` / `critter` spawn, and
   `update(dt, camera)` once a frame. Same seed on every client → everyone sees the same birds.
2. **Hunted animals** (`data/monsters.json`, `data/critters.json`): hen, barn rat and cave bat → the kit's hen / rat / bat
   (procedural, the Quaternius ones go); deer, wild horse, sheep, cow, bull stay on Quaternius until their fal models are
   bought, then point `art` at them.
3. **Four-legged walking:** in `avatar-3d/fal/js/fal.js` `createFalBeast`, drive walk / run / sprint with
   `createGait(group, RIGS.rigs.quad_rig, { hip })` (actors.js already knows each body's speed) and keep beast.js only for
   attack / hit / death. That one change fixes Oathwild's wolves, boars, bears, lions and horse, and Wyrmroad's wolf and drake.

## Herd + mount check (2026-12-01)

The backlog row "Fauna Kit and Crowd Kit" (codex-recommendations.md): *verify one herd and one mount in a game — speed-matched
gait on slopes, turns, rider alignment, trunks, and narrow gates.* Checked with node tests that measure (below) and the new
**Herd + rider** view (`?view=riding`): seven fal.ai sheep move between two pastures on a hill through a **1.7 m gate** in a
fence, past oak trunks (Biome Kit trunk sizes); the fal riding horse laps the hill (up, down, round bends) at a walk or a
trot with a Tabard rider. Pictures: `node faunakit/tests/ride-look.mjs` → `shots/ride-*.png`.

| Checked | Before | Now | Test |
|---|---|---|---|
| Feet match the ground speed, straight | planted feet crept up to 3.4 mm a frame (a leg could not reach a foot at the front / back of a long stride, so it hung) | 0.0 mm — the body crouches by what a leg can't reach, then rises gently | `tests/gait-bones.test.mjs` |
| On a bend | planted feet skated sideways: mean 3.8 mm a frame at a walk, 6.9 at a trot (feet were placed for straight travel only) | 0.1–0.3 mm: a planted foot is placed where the body's real path (speed + turn) leaves it, so it sweeps sideways under the turning body | same |
| Turning on the spot | the feet never stepped and spun round with the body (10.9 mm a frame of pure skating) | quick short steps (fast enough that the body turns at most 0.45 rad over one planted foot); 0 mm slide | same |
| Slopes | the body tipped about its hip bone, lifting the hind feet off an uphill slope: 0.15 m in the air at 25 %, 0.25 m at 40 % | the body tips about its middle and crouches by what a leg can't reach: 0 mm off the ground, 0 mm slide (±25 %, ±40 %, and a scaled body) | same |
| Rider on the saddle | nothing in the kit; Oathwild seats the rider at a fixed spot on the actor (`actors.js` `setMounted`: art.json seat × 0.98 / × 0.4), never following `spine_2` (its own art.json note says to) | `js/rider.js` `attachRider`: the rider's pelvis rides on the saddle bone (bob, crouch, tip on slopes), faces where the mount goes, takes 85 % of the back's pitch / roll. A seat fixed to the mount was 2–15 cm off the saddle in the same runs (most uphill) | `tests/rider.test.mjs` |
| Trunks | — | the herd never touched a trunk or the fence (0 frames over two trips, browser); the Crowd Kit's 40-boar wood test still passes | `crowdkit/tests/crowd.test.mjs` |
| Narrow gate | herd members whose place round the moving centre lay behind the fence pressed against it: in 4 of 5 gate cases not everyone got through in 90 s (the 5th took 66 s) | they walk the herd's trail through the gap: everyone through in 17–20 s (40 s for ten big bodies in a 1.4 m gap), nobody overlapping or in the fence; a gate off to one side works with `herd.follow(waypoints)` | same |

Browser look (desktop 1400 × 820 + phone 390 × 844, 60 frames a second, 0 console errors, no sideways scroll): the rider
sits between pommel and cantle at a walk and a trot, up and down the hill; the sheep queue through the gate one or two at
a time and spread out again on the far side; closest two sheep 1.17–1.9 × touching; 0 frames in the fence or a trunk.

**Use it (a game with a mount):**
```js
import { attachRider } from '<playground>/faunakit/js/rider.js';
const seat = attachRider(horse.group, rider.group, { saddle: RIGS.models.horse_fal.saddle });   // horse in its rest pose; rider playing its sitting clip
// every frame, after the horse's gait: seat.update()      (seat.detach() when they get off)
```
`saddle` = `{ bone, seat? }` (rows of mounts in `data/rigs.json` carry `{ bone: 'spine_2' }`; no `seat` = measured from the mesh
at load: the dip in the back's top line between the hips and the neck — for the riding horse that is between pommel and
cantle). The rider's `pelvis` / `hips` bone is found by name; `sit` (default 0.1 m) = how far that bone rides above the
saddle's surface; `follow` (default 0.85) = the share of the back's tilt the rider takes.

**Oathwild uses it (2026-12-03):** `actors.js` `setMounted` attaches the rider to the horse's `spine_2` with the seat measured
from the mesh (the rider is put in its sitting clip first so the sitting pelvis is measured); `a.seat.update()` runs after
the horse's update; the old fixed spot is only the fallback if attaching fails. Browser check `prototypes/oathwild/tests/ui/ride-look.mjs`
(desktop + phone, side views old vs new in `prototypes/oathwild/shots/ride/`). The note that led to it: in `js/client/render/actors.js` `setMounted`, replace the
fixed `rider.position.set(…)` with `a.seat = attachRider(a.mountBody.group, a.body.group, { saddle: { bone: 'spine_2' } })`
and call `a.seat.update()` after `a.mountBody.update(dt)` (`a.seat.detach()` on dismount). On this page, Oathwild's own
numbers (the rider's feet at seat y × 0.98, z × 0.4) put the sitting rider's pelvis ~0.7 m above the saddle (Rider →
"Fixed seat (old)"); Oathwild's horse is set up by fal.js, not loadAnimal, so check it there with one look before trusting
that number.

**Still not right:** the Tabard animation library has no riding clip — the rider plays the chair-sitting clip, so the legs
hang forward together instead of straddling the horse (needs a riding pose clip: Tabard / animation work). Sheep at the
gate sometimes queue two abreast and touch shoulders (closest 1.17 × touching, never overlapping).

## Farm animals (2026-12-01 — for the coming top-down pixel-art farming game)

Looked at in the Animals tab (Farm & village, fal.ai and free CC0) and Birds → Hen; pictures `shots/desktop-farm-fal.png`,
`desktop-farm-cc0.png`, `desktop-hen.png` (`node faunakit/tests/shots.mjs --devices desktop --jobs "farm-fal~view=animals&role=farm&source=fal;farm-cc0~view=animals&role=farm&source=cc0;hen~view=birds&kind=hen"`).

| Animal | What we have (model id) | Source | Rigged / animated | Verdict |
|---|---|---|---|---|
| Cow | `fa_cow`; bull `fa_bull`, ox `fa_ox`; fallback `cow_cc0`, `bull_cc0` | fal.ai (Tripo P1, US$0.50 each); CC0 Quaternius | our four-leg rig; walks / trots / grazes on the gait | **Good** — painted, patches and horns read at a distance; the CC0 ones are flat brown / black blocks |
| Sheep | `fa_sheep`, ram `fa_ram`; fallback `sheep_cc0` | fal.ai; CC0 | rigged, on the gait; herds through gates (Herd + rider) | **Good** — woolly, reads at small size, curled horns on the ram; the CC0 sheep is a cube (blocky look — don't use) |
| Goat | `fa_goat` (+ `fa_mountain_goat`) | fal.ai | rigged, on the gait | **Good**, small; no CC0 fallback |
| Pig | `fa_pig`; fallback `pig_cc0` | fal.ai; CC0 | rigged, on the gait | **Good** (smooth pink); the CC0 pig is a cube |
| Horse | riding horse saddled `horse_fal` / plain `horse_fal_plain`, `fa_pony`, `fa_wild_horse`, donkey `fa_donkey`, llama `fa_llama`; fallback `horse_cc0`, `donkey_cc0`, `alpaca_cc0` | fal.ai; CC0 | rigged, on the gait; the saddled horse carries a rider (`attachRider`); every horse-like row has a saddle bone | **Best of the set** — the saddled horse with a rider is ready; donkey and pony match |
| Chicken | hen + rooster (`makeBird('hen')`: brown, white, speckled, black hen, rooster) | our code (`js/birds.js`) | not on the four-leg gait (two legs): walks and pecks, flaps; true size (46 cm) | **Good** — clear shapes, combs, rooster tail; no chicks |
| Dog | `fa_dog` (village dog) | fal.ai | rigged, on the gait | **OK** — reads as a dog at line-up size; no sit / lie / wag; not looked at up close today |
| Cat | `fa_cat` (village cat) | fal.ai | rigged, on the gait | **OK** — tiny (0.42 m) but reads; no sit / lie / groom; not looked at up close today |
| Also | duck, goose (`js/birds.js`) for a farm pond; rabbit (`js/critters.js`) | our code | bird / small-animal motion | good |

**Gaps for a top-down pixel-art farming game:** (1) everything here is 3D — the game needs **sprite sheets baked from these
models** (4 or 8 directions × walk / idle / graze / run frames on a fixed pixel grid; the City Kit already bakes three.js
models to 2D pictures and Biome Styles has a pixel-art look to borrow) — not built; (2) **babies** — calf, lamb, piglet,
kid, foal, chick, puppy, kitten: none (an adult scaled down reads wrong); (3) **farm actions** — lying down / sleeping,
eating from a trough, being milked or sheared (no sheared-sheep look), laying an egg, a dog that herds, a cat that sits and
grooms: none; (4) the rider's sitting clip (above). Seen from straight above, leg detail matters less and body shape and
colour matter more — the fal set's clear outlines suit that.

## Farm animals' days (`js/farm.js`, 2026-12-02 — Larkfield round 3, F1)

The behaviour door for a farming game (pure, on the Crowd Kit): every animal lives in a building; on a fair day with the
doors open it walks out — hens and rabbits round the yard in front of the coop, ducks and geese to the nearest pond (they
swim there: `y` = the pond's level), grazers through the pasture gate as one herd — and it walks back in by itself when
rain / storm / snow starts or at dusk (19:30). One animal leaves the door every 0.8 s, so nobody piles up in the doorway.
The young go out just after their mother and stay with her (in her herd on a pasture). A herd member that stops getting
anywhere (wedged on a gate post) walks the gate on its own — inside point, outside point, door — and rejoins the herd.
Grazers lie down now and then while the herd grazes (they stay still and get up the moment it moves). With a dog, the
kit walks it on the **dusk round**: while the herd is still in the pasture it waits outside the gate, off the lane, and the
herd hurries; once they are through it falls in behind them and walks them to the door.

```js
import { createFarmAnimals } from '<playground>/faunakit/js/farm.js';
const farm = createFarmAnimals({ buildings: [{ id, kind, at, r, door }], pastures: [{ building, rect: [x0, z0, x1, z1], gate: { at, side, width } }], ponds: [{ x, z, r, y }], obstacles, seed });
farm.sync(snap.animals);  farm.setDoors(b.id, b.out);                       // the sim's list and doors
farm.update(dt, { minute, weather, people: [[x, z]], dog: hasDog });        // once a frame
for (const a of farm.animals) if (!a.inside) draw(a.id, a.x, a.y ?? groundAt(a.x, a.z), a.z, a.heading, a.pose);   // pose: walk | idle | graze | peck | lie | swim
```
`FARM_KINDS` (where each kind goes, body radius, speed, herd or not, lies down or not), `FARM_DAY` (out from 06:00, dusk
19:30, the weather that sends them in), `pastureFence(rect, gate)` (Crowd Kit boxes with the gate gap — draw your fence
from the same rect), `gatePoints(rect, gate)`. Same seed → the same day.

Tests (`tests/farm.test.mjs`, 8): the herd-through-gate day for 6 cows / 2.4 m gate, 8 cows / 1.8 m, 4 cows / 2.0 m (all
out in the pasture, grazing inside the fence, all back in the barn at dusk; never in the fence, never overlapping);
rain sends everyone in and a fair spell lets them out again, shut doors keep them in; hens stay round the coop, ducks swim
on the pond; cows lie down and never slide while lying; calves out after and in with their mothers; the dog never stands
in the gate, is behind the herd once it is through, and they are in sooner than without it.

**Later the same day (with the Farm view):** box footprints for long barns, walkers routed round buildings by their
corners, the pasture **gate shuts** while the herd grazes and opens while anyone walks through (`farm.pastures[].open` —
draw the gate from it), grazers wander on their own inside the fence once through (the herd only gathers them for the
gate), the young keep to their mother and lie down only when she does, and at dusk a herd without a dog dawdles 10–22 s
before heading in (with the dog it sets off at once — the dog's round; rain sends everyone in at once).

**Read sizes for a top-down camera** (`FARM_LOOK`): Larkfield's camera (ortho, pitched 50°, ~18 m across the short side on
a 216-cell pixel grid) makes a true-size hen ~5 cells of brown back. Drawn sizes: hen 2×, chick 2.4×, duck 1.8×, duckling
2.2×, rabbit 1.9×, bee 5× (a 1–2 cell glint), dog 1.4×, cat 1.6×; cattle, sheep, goats, pigs and horses stay true. The
crowd bodies grow with them (`readable: true`). Valley birds: `VALLEY_LOOK` (songbird 2.2×, crow 1.6×, duck 1.8×…).

## Farm bodies and poses (2026-12-02 — Larkfield round 3, F2)

- **Chick and duckling** are their own bird kinds (`makeBird('chick' | 'duckling')`, 4 + 3 looks): a round downy body, a
  big head on a short neck, a stub of a tail, little wings, true size (12 / 15 cm). Chicks walk and peck with the hens
  (flock style `ground`), ducklings swim (`swim`).
- **Bee** (`makeCritter('bee', { home: hiveEntrance, flowers: [{ x, y, z }] })`, honey bee / bumblebee / dark bee): striped
  abdomen, clear wings flat over the back at rest; the **forage loop** — out of the hive to a flower, hover and sip 1.5–4.5 s,
  2–5 flowers, home and inside a few seconds (hidden), out again.
- **Pose clips** (`js/poses.js`, `createPoser(group, rig)`), layered after the gait in the animal's own frame so they work
  on our quad rig and the Quaternius rigs: loops **lie, sleep, eat (ground), eat_trough, drink, stand** (milking /
  brushing: weight shifts, tail swish, a look back), **lean** (into petting: head turned and tipped, tail wagging); one-shots
  **shake, startle, hop_up** (`poser.lift` = metres to add to y). Loops cross-fade; a one-shot eases in and out over a
  quarter of its length. **Hen sit** (laying / brooding): `makeBird('hen').pose({ mode: 'sit' })`.
- Tests: `tests/farm-bodies.test.mjs` (5) — baby proportions and true size, the bee loop (≥ 9 of 10 sip on a flower, ≥ 7 come
  home in 2 min), every clip moves the right bones (lie lowers the hips below 55 %, eat puts the head 0.4 m down…), no
  jump over 0.12 m in a frame through eat → lie → shake → startle, play(null) gives the gait back, hop-up lifts.
- Looked at: `shots/desktop-farm-poses*.png`, `farm-young*.png`, `young-close-*.png` (shots are not committed).

## Young farm animals (`js/young.js`, Larkfield round 3, F3)

`loadYoung('calf' | 'lamb' | 'piglet' | 'kid' | 'foal', { groundAt })` walks a young one on the same four-leg gait. Two ways:

- **Calf, kid and foal have their own models** (2026-12-03, the fal fix the owner approved): each adult's drawing redrawn
  as its young by a FLUX Kontext edit — calf without horns (and without the udder the first edit kept: a second edit),
  kid without horns and with long floppy ears, foal with a short fuzzy mane and slimmer legs — then Tripo P1 (4,000
  faces, textured) and our four-leg rig (`quad_rig.py --straighten`), exactly like the adults. Rows `fa_calf`, `fa_kid`,
  `fa_foal` in `data/rigs.json` (`young` = which young they are; `tools/set-tracking.mjs` skips them). Made with
  `node faunakit/tools/young-models.mjs edit|model|rig calf kid foal` (Blender steps one at a time through the
  machine-wide lock). Cost: **US$1.66** (4 edits × US$0.04 + 3 Tripo × US$0.50, ledger tag `faunakit-young`).
- **Lamb and piglet** (and the other three as the fallback) are the adult's own model with the body shrunk and the head
  and legs grown back by bone scale (`YOUNG[kind].scale`, PLAN: head × 1.3, legs × 1.15, body × 0.55; tuned per kind).
  `loadYoung(name, { bones: true })` (or a `scale` override) forces it; it is also used when a young model is missing or
  fails to load. `.how` on the result says which: `'model'` or `'bones'`.

Review: Farm tab → Young (`?view=farm&mode=young&cam=free&size=true`; add `&young=bones` for the old ones). Close-ups,
young beside adult: `shots/young-model-calf.png`, `-kid.png`, `-foal.png`, `-walking.png`; the bone-scaled calf for
comparison `shots/young-bones-calf.png`; the earlier bone-scale looks `shots/young-close-*.png`.

**Weak spots:** the kid keeps a small beard and the foal a little hair on its lower legs (the edit softened, did not
remove, them); the foal's legs are not much longer than the pony's for its size; the kid's rig had 112 points the heat
pass left without weight (filled from the nearest bones — fine standing and walking). Sizes are guesses (calf 0.95 m,
kid 0.62 m, foal 0.9 m to the top) — tune `height` / `hip` in rigs.json after a look in Larkfield.

## Valley birds (`js/valley.js`, `js/valley-draw.js`, Larkfield round 3, F4)

Owner ruling 12: *"include our bird behaviors although the flocking system looked more like bugs so maybe just their idle
animation to fly around and land in ponds and stuff without the bug-like flocking system."* So the valley uses a new
living-flock style, **`roam`**: each bird on its own — sits on a perch, pecks on the ground or swims, then flies ONE arc to
a new perch, a spot on the ground or a pond (a swimmer mostly stays on its pond, now and then flies to another) and lands
exactly on it; now and then a mate follows it to the same place. No neighbour rules, no swarm. Herons wade (`wade`), a
buzzard / kite circles (`circle`), bats flit at dusk.

```js
const roofs = perchesFromRoofs(hk.build(desc));                         // rays down onto every House Kit ridge
const fences = perchesFromFences([{ a: [x, z], b: [x, z] }], { groundAt });  // fence tops every 2 m
const plan = planValleyBirds({ area, ponds, roofs, fences, trees, season, time, seed, geeseV: false, lookNames: valleyLookNames() });
scene.add(makeValleyBirds(plan, { groundAt, readable: true }).group);   // every frame: update(dt, camera)
```
Cast by time and season: sparrows, finches, robins, starlings, wrens (and swallows in spring / summer) in groups of 3–6 on
roofs, fences and trees; crows, jackdaws, magpies; mallards and teal on the ponds; a grey heron; a buzzard or kite; swans in
winter; owls at night; bats at dusk. **The geese V** (`createFlock` preset `v`) is in the plan only with `geeseV: true` —
**off until the owner has looked** (Farm → Valley birds → "Geese V (owner to look)"). `planFauna({ roofs, fences })` takes
the same perch lists (roofs were accepted before but nothing made them; fences are new).

Tests: `tests/valley.test.mjs` (5) — no swarm / V style anywhere in the plan, ducks + heron at ponds, V only when on,
night and winter casts; roam songbirds land exactly on perches or the ground, ≥ 12 landings in 3 min, < 35 % of the time
in the air; ducks swim > 70 % of the time and fly between ponds; planFauna uses roof / fence perches.
Looked at: `shots/desktop-birds-*.png`, `birds-roofs-wide.png` (starlings on the farmhouse ridge).

## Pets: the CC0 search and the decision (Larkfield round 3, F5)

Owner ruling 14: *"No combat. Instead, add pet, browse many options. Add dog/cat models cc0."* Searched Quaternius,
Kenney, poly.pizza (CC0 only) and OpenGameArt (CC0 only). Downloaded (each in its own folder under `assets/pets-cc0/`,
licence checked on its page — "Public Domain (CC0)" — and written in `LICENCE.txt`; nothing in a download is run; rig
report by `tools/glb-report.mjs`, which reads the glTF header as data):

| Model (folder) | Rig | Clips | Triangles | Look | Verdict |
|---|---|---|---|---|---|
| Shiba Inu (`polypizza-quaternius-shiba`) | 46 bones (Quaternius animal rig: spine ×4, neck ×3, ears, tail ×3, IK feet) | Walk, Gallop, Idle ×3, Eating, Attack, Death, Jump… (12) | 1,950 | smooth low-poly, flat colour regions | **Use** — reads as a spitz-type dog; walks on our gait (rig tests pass) |
| Husky (`polypizza-quaternius-husky`) | 49 bones, same rig | same 12 | 1,920 | same | **Use** — the sled dog |
| Pug (`polypizza-quaternius-pug`) | 24 bones (own rig map `quaternius_pug`, feet on IK) | Idle, Jump only | 644 | flat low-poly | **Use** — the snub-nosed type; our gait walks it |
| Dog (`polypizza-quaternius-dog`) | 16 bones, one per leg | Walk, Run, Idle, Idle_Eating… (8) | 3,604 | **cube / voxel style** | **No** — the blocky look the owner rejected (Oathwild #195) |
| Cat (`polypizza-quaternius-cat`) | 16 bones, one per leg | same 8 | 2,448 | **cube / voxel style** | **No** — same |
| Not downloaded | Kenney Cube Pets (CC0, blocky), poly.pizza Quaternius German Shepherd (CC-BY — not CC0), every Google Poly dog / cat (CC-BY), OpenGameArt Jack Russell (.blend only, rig unclear), OGA cats (unrigged or test-grade) | | | | |

Side by side: **Farm → Pet test** (`?view=farm&mode=pets`, `shots/desktop-pets*.png`, `pets-cc0.png`, `pets-fal.png`,
`pets-code-*.png`): the CC0 finds, the fal.ai village dog and cat we already own, and the **code-built pet kit** (`js/pets.js`
+ `loadPet`: 17 dog and 7 cat types from PLAN §2.9, 9 dog / 7 cat coat patterns, true shoulder heights, our quad-rig bones
so the gait and the pose clips work).

**Decision (G6):** CC0 where a usable rigged CC0 model exists — **Shiba (spitz), Husky (sled dog), Pug (snub-nosed)**, coat
variety by recolouring their colour regions (Main / Main_Light / Black) and size by scale. **No usable rigged CC0 cat
exists** in the four sources (the only rigged CC0 cat is the cube one), and no CC0 model for the other 14 dog types — so those
come from the **code-built pet kit** (`js/pets.js`, the G6 fallback). **But it is not ready to show:** in the test the
code-built heads read wrong (cat faces are round blanks with odd ears, the retriever's head is crude) — it needs a polish
pass (skull / muzzle shapes, cat ears and eyes, tails) before round 4 puts pets in the game (C17 adoption browser, L11). Until
then the stand-ins are the fal village dog and cat (ours, painted, the best-looking of all, one look each). If the owner
would rather pay for variety than wait for the code kit, the fal set takes ~US$0.50 a type (owner's call, not spent).

## Bodies built off the main thread (Realm Kit S3c, 2026-12-11)

Realm Kit brings animals in while you walk and fly, so the first group of each kind must not stop the page. Measured
there: a new bird kind's first flock was 13–35 ms on the main thread (the kind's true-size fit: three test builds, one more
per look; its body: birdMesh), a small animal's 5–17 ms (its body, its painted material). Three reusable changes, all
optional (a game that never calls them is unchanged):

- `bodiesFor('bird' | 'critter', kind, { seed, looks, look, quality })` → the bodies `makeFlock` / `createFlock` (looks 1) /
  `makeCritter` will draw (`{ key, type, kind, spec, quality }`; tiny insects use the Low body, as makeCritter does). A worker
  builds them (`birdMesh` / `critterMesh` are pure) and `handBody(need, mesh)` hands each in; the group then builds none.
  Realm Kit's worker: `realmkit/js/fauna-worker.js`.
- `prepareKinds({ birds, critters })`: the true-size fits (every look) and painted materials, made now (~0.4 s for every
  wild kind, behind Realm Kit's loading screen).
- `loadAnimal` tidies a model's leg weights once per geometry (clones share it): the second, third… animal of a kind no
  longer redoes it.

Test: `tests/bodies.test.mjs` (2) — a duck flock, a gull flock, a rabbit group and a midge swarm made after handBody draw the
handed bodies (marked triangle counts through a structuredClone, as from a worker); prepareKinds runs without a page.

## Code-built large animals (T6, 2026-12-16)

The research round listed "14 matrix animals not drawn" from the table above, which was out of date: Round 3's fal.ai set had
already drawn 12 of them. The two left with nothing — **seal** and **monkey**, both called risky for the four-leg rig — are
built here, the free way, like the camel: `js/wild.js` (pure: plain arrays + bones) → `loadAnimal('seal_code' | 'monkey_code', { look })`.

| | Seal (`seal_code`) | Monkey (`monkey_code`) |
|---|---|---|
| Size | 1.7 m nose to hind flippers, 0.43 m high lying | 0.42 m at the shoulder, 0.45 m body + 0.6 m tail |
| Looks | spotted grey (harbour), dark grey (pale rings), white pup | brown (pink face), golden (dark face, pale ring), black and white (white face ring, mantle, tail tip) |
| Body | one seamless tube from the hind end to a flat nose pad (rings packed toward the face), whisker pads and pale whiskers, big wet eyes (iris, pupil and glint painted on one ball), ear holes, short fore flippers with five dark claws, two fanned hind flippers with digit ridges | round skull, a bare painted face (a heart shape round the eyes and muzzle), brow ridge, soft muzzle with nostrils and mouth, forward eyes, round ears, arms and legs on even-spaced paths, flat hands and feet with four fingers / toes and a thumb, the tail in a question mark |
| Moves | `js/wild-motion.js` `createSealMotion`: humps along (an inchworm arch down the back, the chest lifting and landing ahead, fore flippers pushing), rests its chin (`graze`), breathes, looks round, lifts head and flippers together now and then | the four-leg gait with primate knees: `poles` in its rigs.json row (elbows back, knees forward) |
| Triangles | 6,700 (Low 2,700) | 9,000 (Low 3,800) |

Both are skinned to our quad_rig bone names, so every tool that reads that rig works. **Checks** (`tests/wild.test.mjs`): every
look at High / Medium / Low builds, repeats, has the rig's bones, stands on the ground and passes Tabard's mesh rules (0 flat /
stacked / sliver / degenerate / broken / flipped / repeated faces); real sizes; the matrix rows point at them; the seal humps and
rests; the monkey's elbows bend back and knees forward on the gait. **Verdict:** they read clearly as a seal and a monkey from
every side and sit well beside the camel; up close they are simpler than the fal set (no drawn fur detail). A fal model can
still replace either (`set.longTerm` stays fal). **Known:** in the biome view seals are placed like any big animal (in a
cliff-top meadow's grass), not on the shore. Pictures: `shots/tools-overhaul/t6/fauna-*.png` (playground root).

## Files

| File | What it does |
|---|---|
| `js/farm.js` | pure: farm animals' days — buildings, yards, pasture gates, ponds, rain / dusk return, the young, the dog's round; `FARM_LOOK` read sizes |
| `js/poses.js` | three.js: farm pose clips layered over the gait (`createPoser`) |
| `js/young.js` | three.js: young farm animals by bone scale (`loadYoung`; `youngBones` / `reground` in `js/models.js`) |
| `js/valley.js` / `js/valley-draw.js` | pure valley-bird plan + fence perches / drawing + House Kit roof perches |
| `tests/bodies.test.mjs` | bodies handed in from a worker are the ones drawn (`bodiesFor` / `handBody`), `prepareKinds` |
| `js/wild.js`, `js/wild-motion.js` | T6: the code-built seal and monkey (pure) / the seal's own motion (three.js) |
| `js/pets.js` | pure: the code-built pet kit (`buildPet`; `loadPet` in `js/models.js`) |
| `js/views/farm.js` | the Farm tab: farm day, poses, young, valley birds, pet test; Larkfield camera |
| `assets/pets-cc0/<source>-<model>/` | the CC0 pet downloads, one folder each with `LICENCE.txt` |
| `tools/glb-report.mjs` | bones / clips / triangles of a downloaded GLB, read as data |
| `data/fauna.json` | the matrix: kinds, biomes, levels, sources, proposal |
| `data/rigs.json` | bone maps for the gait + the rigged models the kit shows |
| `js/kit.js` | the door |
| `js/plan.js` | pure: the matrix, `faunaFor`, `planFauna`, `perchesFromTrees` |
| `js/rng.js`, `js/geo.js` | pure: seeded numbers; the mesh builder (lofts, ovals, blades, sheets; paint, motion, fold, skin weights) |
| `js/birds.js`, `js/critters.js`, `js/camel.js` | pure: the models as plain arrays |
| `js/flock.js`, `js/critter-sim.js`, `js/gait-core.js` | pure: behaviour and footfalls |
| `js/flocking-sim.js` / `js/flocking.js` | the flocking system: pure rules / the instanced flock (three.js) |
| `js/rider.js` | three.js: a rider on a mount's saddle bone (`attachRider`, `measureSeat`) |
| `js/material.js`, `js/paint.js`, `js/draw.js`, `js/gait.js`, `js/models.js` | three.js: the one animal material (motion on the graphics card, packed to fit WebGL's 16 attributes), painted pictures, instanced groups, the gait on bones, rigged models |
| `js/page.js`, `js/views/*.js`, `index.html`, `css/faunakit.css` | the review page (`?view=birds\|critters\|animals\|biome\|riding\|matrix\|camels\|gaits`, `&seat=fixed`, `&pace=trot` on Herd + rider, `&kind=`, `&mode=flock\|groups\|walk\|pace…`, `&pose=perch\|flap\|glide\|soar\|takeoff`, `&biome=`, `&time=day\|dusk\|night`, `&focus=0\|1\|2` on the camel test) |
| `tests/*.test.mjs` | node tests (`node --test faunakit/tests/*.test.mjs`, in `npm run test:unit`) |
| `tests/quad-fixture.mjs` | a stick-figure four-legged body on our rig's bone names, for node tests of the gait and the rider (no model to load) |
| `tests/ride-look.mjs` | Herd + rider pictures over time (rider on the saddle / fixed seat, trot, gate, herd, phone) + the live numbers |
| `tests/shots.mjs`, `tests/look.mjs`, `tests/bird-look.mjs` | screenshots desktop + phone → `shots/` (not committed); close looks with a hand-placed camera (`bird-look.mjs` takes many in one browser, `PHONE=1` for the phone) |

## Not done (round 1)

- **Oathwild uses it for its hunted animals** (2026-12-01, report #195); ambient birds and small animals (step 1 above) are not in Oathwild yet.
- **Large animals without a good model:** none since T6 (2026-12-16) — Round 3's fal set drew 12 of the 14, the seal and the monkey
  are code-built. The code-built pair are simpler than the fal set up close (see T6).
- **The gait has no attack / hit / death** — those stay in beast.js until a game swaps over. (Turning on the spot and bends
  no longer slide the feet: fixed 2026-12-01, see "Herd + mount check".)
- **Our procedural camel** is the weakest part visually next to the fal one (see the verdict); not polished further
  because the owner is choosing a path.
- **Wind** only drifts flying birds (`makeFlock({ wind })`, `createFlock({ wind })`); birds don't yet lean into it or hang in it.
- **Birds' standing height** is within 22 % of the real bird, not exact (it comes from posture; crows, hawks, owls, geese
  and hens stand a little low). Length and wingspan are within 6 %.
- **Flocking landings** come in from above and drop onto the spot; there is no flare-and-grab animation on the perch yet,
  and a perched flock does not hop along its branch.
- **Birds on roofs:** done 2026-12-02 — `perchesFromRoofs(hk.build(…))` (js/valley-draw.js) feeds `planFauna({ roofs })` and `planValleyBirds`; see "Valley birds".
- The biome view frames one group at a time (pick a row in "Living here"); a free-walking camera would show more.

## Round 2 — four-legged animals (2026-11-30, owner feedback)

| Owner said | Done |
|---|---|
| "regenerate one that is just the animal … keep the saddled one … ideally the regular one looks the same so you can just swap" | **Plain camel**: the saddled camel's own drawing with the saddle, tassels and halter edited out (FLUX Kontext, US$0.04 — `avatar-3d/fal/ref/camel-plain-front.png`), made by Tripo P1 (US$0.50), turned, reduced and rigged exactly like the saddled one (`models/final/camel-plain.glb`, same 2.1 m, same bone names, same gait). Camel test: **Saddled / Plain (scenery)** switch, same spot, same stride. |
| "the same horse without a saddle as with the camel" | **Ready, not run**: `faunakit/tools/plain-variant.sh riding-horse` (edit prompt written, US$0.54). The fal ledger (`spend.json`) is at **US$49.74 of US$50 added — about US$0.26 left**, so it needs a top-up of at least US$0.30 first. |
| "the forwardmost tassel and the back one jump around … attached to the left bone" | Bone heat had tied the cloth's corners to the front-left leg and to the tail. `js/tidy.js` `tidyLegWeights`: a point weighted to a leg (or the tail) but far outside it (more than 2.2 × that limb's own thickness) and above its knee moves to the body bone. Runs at load on every model rigged with our four-leg rig (the kit and `avatar-3d/fal/js/fal.js`), so stirrups, straps and tassels behave everywhere. |
| "the riding horse is I think rigged backwards and is moonwalking" | It was: its rig had the head bone in the tail (the free rig guessed the wrong end), so it walked backwards — and in Oathwild the rider sat facing its tail. Re-rigged facing front (`models/final/riding-horse.glb`, free); its seat in `avatar-3d/fal/data/gear.json` flipped to match (−0.374 m), catalog rebuilt. `tests/rigs.test.mjs` now checks every model: head bone forward, mesh head at the same end, fore feet ahead of hind feet, left legs on the left. |
| "The deer's rear left leg wobbles too much" | The Quaternius animals' hooves hang on IK bones that are not children of the legs (`IKBackLeg.L` …): the legs moved, the hooves stayed behind and stretched. The rig map now lists them (`hoofs`) and the gait carries them to the bottom of each leg; the hind leg is driven from the stifle down so the flank no longer twists. Test: nothing at the bottom of a leg may be left unmoved (it fails if `hoofs` is removed), left and right legs match, the knee never flips or jumps over a stride. |
| "The animations still look unrealistic but it's better than what we had!" | Realism pass (`js/gait-core.js`, `js/gait.js`): the withers and hips ride up and down on the legs that carry them (highest at mid-stance, so the back rocks naturally), the head drops as each fore foot lands (the walk's nod), the body leans over the feet bearing its weight, the foot folds up and back early in the swing then reaches and lands heel-first, the hoof rolls over the toe as it leaves, the spine bends and the body banks into turns, the tail lags on a spring; gait changes blend over 0.35 s. Checked side-on in slow motion (`?slow=0.3&only=<model>` on the Four-leg walking view, `tests/strip.mjs`). |
| "CC0 for now and Fal.ai can be added in as more detailed monsters" | Scenery animals are now free CC0 Quaternius models (Poly Pizza, each page "Public Domain (CC0)"): **fox, doe, wild horse, donkey, alpaca, pig** downloaded (`assets/quaternius/animals/`, README + credits row), with the stag, cow, bull and sheep already there. `models.js` `cc0Treatment` smooths them (welded points, averaged normals) and paints them (top light, darker belly, our fur picture over their colours); the gait walks them through `quaternius_animal` / `quaternius_farm` (one bone per leg) maps. `fauna.json` marks each animal's source. Wolves, bears, boars, lions, shadow hounds and the drake stay fal (monsters). Four-leg walking view: **Free CC0 scenery animals** switch. |
| Switch the games | `avatar-3d/fal/js/fal.js` `createFalBeast`: idle / walk / run / sprint now run on the gait (speed measured from how the game moves the body; a walk clip on a body standing still walks on the spot), attack / hit / death stay on `beast.js`. That covers Oathwild's wolves, boars, bears, Old Scarback, mountain lions and the riding horse, and Wyrmroad's wolf and drake (the drake's wings rest while it walks). What's new entries added to both games. **Not published** — the lead goes live. |

## Round 3 — the fal.ai animal set (2026-11-30, owner: "get fal.ai creatures, and actually use them for regular creatures too")

**Spent US$19.04** this round (ledger `avatar-3d/fal/data/spend.json`: US$49.74 → US$68.78, tag `faunakit-set` /
`faunakit-plain`): the plain riding horse (edit US$0.04 + Tripo US$0.50) and **37 animals × Tripo P1 US$0.50**, one
generation each, no redos (three came back rigged back to front — dog, otter, mammoth, then musk ox — and were re-rigged
for free, `TURN=-90`). Owner's balance before the round: US$45.26 → about **US$26.22 left** (worked out from the ledger;
the fal account itself was not read).

**One family:** every animal is drawn by Codex from the same template (refs.json `set: "fauna"`: a real natural animal
with nothing on it, three-quarter view, the playground's painted-RPG style line, same light and grey background), made
by Tripo P1 at 4,000 triangles with a 2048 picture, rigged by our free four-leg rig, untied from loose bits
(`js/tidy.js`) and walked by the gait. Pictures to compare: `shots/refs-1.png`, `refs-2.png`, `rigs-1…5.png`.

| Group | Made (model id `fa_<name>`, file `avatar-3d/fal/models/final/fa-<name>.glb`) |
|---|---|
| Farm & village | cow, bull, ox, pig, sheep, ram, goat, donkey, pony, llama, village dog, village cat; **plain horse** (`riding-horse-plain.glb`, the riding horse with its tack edited out — swaps 1:1 with the saddled one) |
| Wild | red deer stag, doe, elk, moose, reindeer, red fox, grey wolf, wild boar, brown bear, polar bear, wild horse, antelope, ibex, mountain goat, yak, musk ox, mammoth, zebra, lion, lioness, warthog, badger, raccoon, otter |
| Fantasy | fey deer |

**Tracking** (`tools/set-tracking.mjs`, from `data/rigs.json`): every animal in `fauna.json` has `role` (scenery |
farm | monster) and `set` = { today, longTerm, fal: [models], cc0: [models], procedural: [files] }. fal.ai is now the
default for regular large animals (today: 32 kinds on fal, 34 drawn by our code, the free CC0 models kept as the
fallback); the monsters (dire wolf, bristleback, the bear and lion used as foes, shadow hound) keep their own fal models
(`role: monster`). "Who lives where" has a **Consistent set** table (today vs long term, every model per animal). Still
no model: seal and monkey (both risky for the four-leg rig). New matrix animals: donkey, dog, cat, llama, reindeer,
zebra, lion, warthog.

**Animals tab:** every large model walking / trotting / grazing / galloping on the gait; filter by maker (fal.ai /
free CC0 / our code) and kind (wild / farm & village / mounts / monsters); horse and camel plain or saddled.

Tools: `tools/draw-set.mjs` (Codex drawings, 4 at a time), `tools/make-set.mjs` (Tripo + the free Blender steps; resumes,
never pays twice; `FAL_CAP` = hard cap on the whole ledger), `tools/set-rows.mjs` (rigs.json rows), `tools/set-tracking.mjs`,
`tools/sheet.mjs` (contact sheets). `tests/rigs.test.mjs` now also catches a back-to-front rig from the mesh itself (the
head end has more points) — it would have caught the riding horse.

**Verdicts (looked at in the Animals tab, the rig shots and a slow-motion cow trot):** a consistent painted set — the farm
animals, deer, elk, moose, reindeer, fox, wolf, bear and the savanna animals read clearly and match the camel and horse.
Weak spots: the shaggiest ones (yak, musk ox, mammoth, polar bear) come back with spiky hair fringes Tripo cut into
flaps; the mammoth's trunk and the otter's long body move only with the head and tail bones; the cat and dog are small
enough that a 4,000-triangle budget is generous. None needed a redo.


## History

- **2026-12-16 (tools overhaul F2)** — `js/shore.js` (waterGrid, habitatFits, standsOn, keepOff; pure, `tests/shore.test.mjs` 3), `planFauna({ waterGrid })`, the biome view's water scenes (`WATER_FOR`), per-animal crowd blocking, water-side model animals always shown by the water, the camera on the land side for them. Owner: seals stood in cliff-top grass.

- **Tools overhaul T6 (2026-12-16)** — the seal and the monkey built in code (`js/wild.js`, `js/wild-motion.js`), three looks each, Tabard mesh rules clean at every quality (`tests/wild.test.mjs`); the Animals view shows every look and takes `?model=`; the biome view draws code-built models; the stale "needs a paid model" table corrected.
- **Tools overhaul T5 (2026-12-15)** — Birds line-up on an upright phone folds into 2-3 rows (smallest in front, the person at the front left), framed from in front and above: the birds are about three times larger on a phone.