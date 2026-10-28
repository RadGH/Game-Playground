# Kestrel — the next character system (trial)

**Codename Kestrel** (started 2026-10-27). The owner's brief: a modular character like Chibi 2.5, but with realistic
proportions (~7 heads tall) and more detail, still low-poly enough for phones, and easy to swap into the old games.
The owner's design is `ref/source/owner-mockup.png`: male and female base bodies in charcoal underwear, six
expressions, nine poses, close-ups of the eye, ear, nose, mouth, hands and feet.

It is run as a set of **attempts**, each building the same thing in a different way, all held to one
[contract](CONTRACT.md) and shown side by side on one review page:

| Attempt | How | Folder |
|---|---|---|
| `opus` | hand-coded procedural Three.js (the Chibi 2.5 technique) by Claude Opus 5.5 | `opus/` |
| `fable` | the same brief, independently, by Claude Fable 5.1 | `fable/` |
| later | AI 3D services (Tripo, Meshy, Rodin, Hunyuan3D, TRELLIS) fed the same pictures, put through the same runtime | `<service>/` |

## Files

| File | What |
|---|---|
| `CONTRACT.md` | the API every attempt implements (same actor as `createChibi2Character`, + `setExpression`, `setLod`), clips, look fields (`body.form: 'masc' \| 'fem'`), budgets (≤ 12k triangles, ≤ 2 draw calls, ≤ 70 bones), deliverables |
| `BRIEF.md` | the brief the hand-coding agents were given |
| `index.html` + `js/compare.js` + `kestrel.css` | **the review page**: Codex reference + every attempt in columns; body, view (front/left/back/right/3/4/face/free), clip, expression, outfit, turntable, wireframe, far version; numbers table, 30-character crowd test, a 1–5 score sheet saved in the browser with "Copy scores" |
| `data/attempts.json` | which attempts the page and the contract test load, and the score rows |
| `js/looks.js` | the two test looks (male, female) + the proof-of-slots outfit (shirt, trousers, boots) |
| `js/swap.js` | **the switch an old game uses**: `kestrelFactory({ attempt, height })` returns a `createChibi2Character`-shaped factory; `kestrelFromUrl()` reads `?chars=kestrel` / `?chars=kestrel-fable`; `formFor()` guesses masc/fem for old looks (look.body.form → look.gender → hair) |
| `tests/contract.test.js` | builds every attempt headless and checks the contract (in `npm run test:unit`) |
| `ref/` | the Codex pictures — see `ref/README.md` |

## Trying it in an old game

Emberveil 2 takes `?chars=kestrel` (or `?chars=kestrel-fable`) and draws its people with Kestrel at 1.45 m, about Chibi 2's
height, so its camera and health bars still line up. Creatures stay as they are, and so does the game without the
flag. Any other game does the same thing in one place, wherever it calls `createChibi2Character`:

```js
import { kestrelFactory } from '<path>/avatar-3d/kestrel/js/swap.js';
const make = await kestrelFactory({ attempt: 'opus', height: 1.45 });
const actor = await make(look, opts);      // same actor as Chibi 2's
```

Old assets (Chibi 2 hats, weapons, armour, robes) are deliberately not supported in test 1. An unknown part id is
ignored, never an error.

## Results

See each attempt's own `README.md` and the review page. The verdict for test 1 is written up below once both are in.
