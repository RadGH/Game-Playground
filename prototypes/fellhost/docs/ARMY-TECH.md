# Fellhost army tech — how hundreds of Tabard soldiers are drawn, and what it costs

The question (owner 2026-12-04): "how can we use Tabard models with huge armies?" Answer: one Tabard look per troop
type, drawn three ways by distance, with the expensive way (a full Tabard character) kept for the few dozen soldiers
nearest the camera.

## The three tiers

| Tier | Built from | Per soldier | Draw calls |
|---|---|---|---|
| **Near** | `createTabard` + the extras clips (+ Fauna Kit horse for riders): real skeleton, mixer, cloth cape | ~20k triangles, ~23 draws | ~23 per character |
| **Mid** | the same character BAKED at load (`js/render/vat-bake.js`): each clip sampled at 15 frames a second into two half-float textures (position + normal per vertex per frame), every mesh simplified (meshoptimizer) to a share of ~1.5–2.2k triangles, every texture packed into one 1024² atlas | ~2.2k triangles (riders ~3.5k with the horse) | **1 per troop type** |
| **Far** | the mid soldier rendered at load into an atlas of cards: 8 directions × 18 frames (idle 1, walk 6, run 6, attack 4, dead 1) + a livery mask atlas | 2 triangles | **1 per troop type** |

- **Clips baked per troop type:** idle, walk, run, attack (thrust for spears, bow draw for bows, slash for blades), hit,
  die. Riders: the horse's Fauna Kit gait at stand / walk / gallop with the Tabard rider seated by `attachRider`, and a
  fall for death. Frames are read AFTER the character's own `update()`, so Tabard's calm pose, pole grips, cloth and hair
  are in the bake: what the near tier shows is what was baked.
- **Per copy (instance):** position + facing, which clip, when it started (so every soldier is at its own moment), the
  side's livery colour (painted only on the cape / tabard / shield vertices, marked at bake time), burning (flicker +
  char) or charred, and a fade.
- **Texture sharing:** Tabard already shares one painted body texture between identical outfits (TEXTURE_SHARING); the
  bake goes further — body, face, hair, armour props and weapon of a troop type end up in ONE atlas, so a whole troop
  type is one material.
- **Hand-over without pops:** every tier discards pixels by the same screen-space hash; the tier coming in keeps
  `hash < fade`, the one going out keeps the rest. During a hand-over the two together cover each pixel exactly once.
  Near ↔ mid fades over 0.35 s when a pooled character is given to / taken from a soldier (hysteresis 20 %); mid ↔ far
  fades across a 7–9 m band. Near characters start their clip where the baked one already is.
- **Shader warm-up:** every tier's material is drawn once (`shared/shader-warm.js`) before the battle shows.
- **Sim side:** `js/sim/battle.js` — groups (formations) with orders, rank slots, each soldier re-picks a target every
  4th step (a quarter of the army per 20 Hz step), Crowd Kit's spatial hash + overlap solver for spacing. Chain lightning
  forks soldier to soldier; a dragon's cone burns everyone inside it (both sides) and the rest near it scatter. Hits,
  deaths and burns are events; the renderer reads `act` / `actT` / `burn` per soldier.

## Measured (2026-12-05, `tools/measure-army.mjs`)

### Battle view — the player's usual look: behind his own line at 7 m, looking over the clash

| Page | Soldiers | Frames a second | Frame (95 % under) | Processor: all / sim / near / tiers | Graphics card | Draws | Triangles | Near / mid / far (out of view) |
|---|---|---|---|---|---|---|---|---|
| Desktop | 200 | 257 | 3.9 ms (5.3) | 3.7 / 0.0 / 0.7 / 0.0 ms | 1.0 ms | 115 | 159k | 5 / 25 / 60 (110) |
| Desktop | 600 | 290 | 3.4 ms (4.2) | 3.3 / 0.1 / 0.5 / 0.1 ms | 1.2 ms | 116 | 306k | 5 / 85 / 188 (323) |
| Desktop | 1,200 | 280 | 3.6 ms (4.8) | 3.4 / 0.1 / 0.8 / 0.1 ms | 0.9 ms | 116 | 334k | 5 / 103 / 240 (852) |
| Desktop | 2,000 | 273 | 3.7 ms (5.8) | 3.5 / 0.2 / 0.6 / 0.2 ms | 1.2 ms | 117 | 517k | 5 / 176 / 409 (1,410) |
| Desktop | 2,000 + lightning + fire | 263 | 3.8 ms (6.0) | | | | | |
| Phone | 200 | 171 | 5.8 ms (7.2) | 4.8 / 0.1 / 0.0 / 0.2 ms | 0.2 ms | 8 | 29k | 0 / 19 / 25 (156) |
| Phone | **600 (the owner's target: ~300 a side)** | **114** | **8.8 ms (13.4)** | 7.6 / 0.6 / 0.0 / 0.3 ms | 0.4 ms | 8 | 75k | 0 / 49 / 71 (481) |
| Phone | 1,200 | 110 | 9.1 ms (14.6) | 8.0 / 1.1 / 1.0 / 0.4 ms | 0.5 ms | 29 | 69k | 1 / 31 / 96 (1,072) |
| Phone | 2,000 | 79 | 12.7 ms (28.1) | 11.6 / 2.8 / 1.3 / 0.5 ms | 0.7 ms | 51 | 163k | 2 / 79 / 137 (1,782) |
| Phone | 2,000 + lightning + fire | 77 | 13.0 ms (28.4) | | | | | |

Before the near-tier change (every Tabard character animating every frame, 20 of them on phones) the same phone page
ran 600 soldiers at 61 fps with 15 ms of processor time and 33.7 ms frames at the 95th percentile: **the near tier's
processor cost (about 1 ms per full Tabard character per frame on this desktop, ~4 ms on the slowed phone) was the
real limit, not the graphics card.** Now: the nearest (6 m phone / 9 m desktop) animate every frame, the rest every
other frame with the time saved up, and phones keep a pool of 10 (desktop 30).

### Whole field in view (high over the field — the worst case for the far tier)

| Page | Soldiers | Frames a second | Frame (95 % under) | Processor: all / sim / tiers | Graphics card | Draws | Triangles | Near / mid / far (out of view) |
|---|---|---|---|---|---|---|---|---|
| Desktop | 200 | 490 | 2.0 ms (2.3) | 1.9 / 0.0 / 0.0 ms | 0.6 ms | 13 | 84k | 0 / 37 / 163 (0) |
| Desktop | 600 | 466 | 2.1 ms (2.7) | 2.0 / 0.1 / 0.2 ms | 0.4 ms | 13 | 211k | 0 / 93 / 508 (0) |
| Desktop | 1,200 | 447 | 2.2 ms (3.3) | 2.1 / 0.1 / 0.3 ms | 0.5 ms | 14 | 389k | 0 / 172 / 825 (203) |
| Desktop | 2,000 | 420 | 2.4 ms (4.0) | 2.2 / 0.2 / 0.5 ms | 0.6 ms | 14 | 619k | 0 / 274 / 1,363 (363) |
| Phone | 600 | 166 | 6.0 ms (9.1) | 5.1 / 0.4 / 0.5 ms | 0.2 ms | 11 | 600 | 0 / 0 / 251 (350) |
| Phone | 2,000 | 129 | 7.7 ms (17.3) | 6.7 / 1.8 / 0.7 ms | 0.2 ms | 11 | 1.2k | 0 / 0 / 564 (1,436) |

Page ready (bake every troop type + impostors + near pool + warm shaders): **7–10 s desktop, ~17 s on the slowed
phone page** for 6 troop types. Baking one troop type: 150–340 ms on the desktop processor (riders cost most).
Shrinking: a dressed soldier of 16–23k triangles becomes 2.2k (riders with the horse 3.5k).

## The real limits (plain words)

- **Not the graphics card.** Mid soldiers are one draw call per troop type and the far cards cost two triangles; even
  2,000 soldiers with the whole field in view is 14 draw calls and ~0.6 M triangles. On a real phone the worst case is
  everybody inside the mid band at once (~600 × 2.2k = 1.3 M triangles); the battle camera rarely sees more than
  150–300 mid soldiers (0.3–0.7 M triangles). Fine for a recent phone; the first thing to check on an older one.
- **The processor, through the near tier.** A full Tabard character (65 bones, cloth cape, hair, calm-pose fix) costs
  about 1 ms of desktop processor time per frame. 20 of them on a 4×-slower phone took the whole frame. Fixed by a
  smaller pool (10 on phones) and half-rate animation beyond 6–9 m: 600 soldiers on the phone page went from
  **61 fps / 33.7 ms worst frames to 114 fps / 13.4 ms**. The near pool size is the dial for phones.
- **The simulation** costs ~0.15 ms per 100 soldiers per step on the desktop (time-sliced thinking): 2,000 soldiers ≈
  2.8 ms a step, 1.8–2.8 ms a frame on the slowed phone. It is the next limit after the near tier for battles over
  ~1,500.
- **Memory:** each troop type holds two vertex-animation textures (~1.7k vertices × ~130 frames × 8 bytes ≈ 1.8 MB
  each), a 1024² atlas (~5 MB with mipmaps) and two card atlases (1008×768, ~6 MB): **~15 MB a troop type**. Six on the
  field ≈ 90 MB of graphics memory — keep a battle to about 8–10 troop types on phones.
- **Load time** on phones (bakes at load) is the weakest spot: ~17 s on the slowed page for the first battle. Bakes and
  near pools are now kept for the whole visit (per renderer; the card atlases are copied off the graphics card so a
  finished battle can't lose them): a second battle with the same troop types prepares in **0.75 s instead of 7 s**
  on the desktop (`tools/cache-check.mjs`). Still to do: keep bakes in the browser's storage (IndexedDB) so a new
  visit doesn't bake again, or bake offline to files.
- **Side colours:** Tabard paints faction colours on capes, tabards and shields in its shader at draw time, which a bake
  can't keep; baked soldiers get the side's colour laid back on from the cloth's brightness (vertices marked at bake
  time), so mid and far soldiers show their side.
- **Verdict for the owner's target** (~300 a side on phones at 60 fps): met on this page with headroom (114 fps in the
  battle view, 166 fps whole field, processor slowed 4×). Not yet checked on a real phone.

## Reading the numbers

- "Desktop" = 1366×860 page on this PC (i7-7700K, RTX 3080 Ti), frame cap lifted so the frame time is the real work.
- "Phone" = 402×780 page at 3× pixels with the phone tier settings and the processor slowed 4× (Chrome's CPU
  throttling). The graphics card is NOT slowed — a real phone's GPU is 10–20× weaker than the RTX, so read the phone
  GPU column as "how much work", not "how fast". Real-phone numbers need a person with a phone (not checked).
