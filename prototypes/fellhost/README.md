**Status:** M0 (army-render tech, measured) in progress 2026-12-04 — tech page + battle sim; the game itself (M1) is next.
**Play:** army tech page: LAN dev http://localhost:8401/prototypes/fellhost/tech.html (`?n=200|600|1200|2000&q=phone|desktop`) · stable 8400 once published · public: not yet (goes live with M1).
**Next:** M1 playable slice — overworld map, recruiting + troop tree, field battle with the hero and orders, results, wrapper (docs/PLAN.md).
**Parked:** online play (M1b — designed for from the start, server not built yet), dragon boss (M2), sieges / castles (M3).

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
