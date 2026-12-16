# Tool stage (`tool-stage.js` + `tool-stage.css`)

One good-looking 3D stage for the 3D pages on the Tools page (games.radgh.com/tools). Tools overhaul T3, 2026-12-15
(owner: "End goal is better graphics and appearances, more consistent interface, more shared interactions"). Plan and
history: `D:\playground\agent\tools-overhaul-checklist.md`. Goes with the shared header (`tool-header.md`).

A page keeps its own renderer, scene, camera, orbit controls, lights and render loop. `adoptStage()` dresses them, so a
kit's content code does not change and a page can opt out of any part.

## What a page gets

| Part | What it does | Option (default) |
|---|---|---|
| Colour + shadows | sRGB output; ACES tone mapping when the page had none; **`PCFShadowMap`** (lessons rule 95: never PCFSoft) | `tone: true`, `exposure: 1` |
| Environment light | a soft studio room (made in code, like three's RoomEnvironment) through PMREM as `scene.environment`, at a low strength: a soft fill and real reflections on standard materials; the page's own sun + sky light stay | `env: 0.35` (0 = off) |
| Sky dome | a gradient from the page's own sky colour (`scene.background`, a little deeper at the top) down to its fog colour at the horizon; follows the page's moods (weather, dusk…) every frame; the ground fades into it | `sky: true` |
| Ground | a soft-edged disc (studio pages: Tabard) | `ground: false` or `{ radius, color, y, map }` |
| Contact shadow | `stage.contactShadow(object)`: a soft dark blot under a subject's footprint (grounds it where the sun's shadow falls away) | call it |
| Reset view | a header button (☰ row on a phone): the camera eases back to its home. Home = the camera at adopt time, or `setHome(pos, target)` / `homeHere()` after the page places its camera for a view | `reset: true` |
| Fit to screen | `stage.fit(object, { dir, pad })`: frames it for this view's shape (an upright phone stands further back) and makes that home | call it |
| Stats pill | the page's own stats box (`stats: '#hud'`) folded into one small pill: "60 fps · 26 draws · 16 k triangles"; tap to open the full list | `stats` (an element / selector; `false` = none) |
| Quality | ☰ → Quality Low / Medium / High: pixel ratio 1 / 1.5 / 2 (never above the screen's), shadows off on Low; kept per device (`localStorage tools.quality`); default High on a desktop, Medium on a phone. `onQuality(level, q)` for page extras | `quality: true` |
| Full screen | ☰ → Full screen (the whole page, header included; hidden where the browser can't, e.g. iPhone) | `fullscreen: true` |

```js
import { adoptStage, createScaleFigure } from '../shared/tool-stage.js';
const stage = adoptStage({ THREE, renderer, scene, camera, controls, el: $('stage').parentElement, stats: '#hud' });
stage.homeHere();                    // after placing the camera for a view
stage.contactShadow(model);          // under a vehicle / character
```

Full-screen game-like pages (Planet, Realm, Drive) keep their own renderer and only take the header rows:
`adoptStage({ THREE, renderer, scene, camera, sky: false, env: 0, tone: false, stats: false, reset: false })`.

## Scale figure

`createScaleFigure({ THREE, renderer, camera })` → `{ make(), ready, loaded }`: a **Tabard traveller** (Planet Kit's
`createHero`: the look made in the Tabard dressing room on this site, else a Trailwarden explorer) standing 1.8 m tall
as the scale person, in place of the old bare mannequins. The body is posed once (idle) and **baked into still meshes**
(`bakePose`: positions + normals through the skeleton), its parts merged per material (`mergeByMaterial`: about 13
materials), and with `scene` given every copy is drawn by ONE instanced mesh per material — Tree Kit's Species gallery
has 52 travellers for the same draws as one (125 draw calls for the whole gallery). `make()` returns a group at once: a painted capsule until the traveller is in,
then the traveller (swapped in place). Feet at y = 0, facing +z. Used by Tree, Biome, Fauna (birds' true-size line-up)
and Vehicle Kit.

## Pure helpers (unit tested: `node --test tests/tool-stage.test.js`)

`fitDistance(radius, fovDeg, aspect, pad)`, `fitView({ center, radius, dir, fov, aspect, pad })`, `qualityOf`,
`pixelRatioFor(level, dpr)`, `readQuality` / `saveQuality` (storage that throws → the default), `statLine`. The same test
fails on `PCFSoftShadowMap` anywhere in the tool kits (rule 95) and checks which pages adopted the stage.

## Pages on the stage (T3)

Tree, Biome, Fauna, Vehicle, Water (its own sky kept), House (no tone mapping: its painted atlas was tuned without),
Tabard (studio: no tone mapping — its painted textures carry their own shading — soft-edged floor, stats pill on the left
beside Pause), Spell Lab (no shadows). Net Kit keeps its own 3D views (it already looked right; rule 95 fixed there).
`?stage=0` on any adopted page shows it without the stage (before / after pictures, frame times). Header rows only: Planet, Realm, Drive. Before / after
pictures and frame times: `shots/tools-overhaul/t3/`.
