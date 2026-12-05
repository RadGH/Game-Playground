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

## Measured

(filled by `tools/measure-army.mjs`, see below)

## Reading the numbers

- "Desktop" = 1366×860 page on this PC (i7-7700K, RTX 3080 Ti), frame cap lifted so the frame time is the real work.
- "Phone" = 402×780 page at 3× pixels with the phone tier settings and the processor slowed 4× (Chrome's CPU
  throttling). The graphics card is NOT slowed — a real phone's GPU is 10–20× weaker than the RTX, so read the phone
  GPU column as "how much work", not "how fast". Real-phone numbers need a person with a phone (not checked).
