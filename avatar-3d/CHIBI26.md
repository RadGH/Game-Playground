# Chibi 2.6 work log

Branch: `chibi26` · no push. All work is confined to `avatar-3d/` and `tools/`; no files under `prototypes/` are part of this work.

## M0 — baseline and version switch

**Status: complete.** The Avatar 3D page now has 2.5, 2.6, and side-by-side controls. `?v=2.5`, `?v=2.6`, and `?compare=1` select the view; the selected version is also kept in localStorage. The initial 2.6 factory is an explicit stub delegating to 2.5. Side-by-side builds the same look and clip twice in the same scene and camera. The live status line reports measured triangles, vertices, mesh/draw-call count, bones, and the current build time.

### Chibi 2.5 baseline

Measured from all 30 class looks in the current Emberveil roster, each with `body.v = 2.5`, freshly built in Node with the repository's Three.js loader. Build time is cold-process and includes geometry assembly; it varies by machine and code-cache state.

| Measure | Chibi 2.5 result |
|---|---:|
| Triangles | 5,632–8,306 across 30 classes; max is 8,306 (warrior is 8,306) |
| Meshes / draw calls | 1–2; 28 class looks use 2, 2 have no second material mesh |
| Bones | 24–32 |
| Build time | 29.97–123.67 ms; first cold build was 123.67 ms |
| Default plain look | 5,560 triangles, 2 meshes, 24 bones, 1.73 m |

`stats().meshes` is the count of merged skinned meshes, used here as the draw-call count for the character. The page additionally measures rendered vertices from the actor's live geometries.

### Standing rig measurements

`js/chibi26-metrics.js` reads world-space rig landmarks in metres. On the default 1.73 m 2.5 look: hip height / standing hip point 0.600 m; eye-bone height 1.380 m; shoulder joint width 0.515 m; shoulder-to-grip reach 0.453 m; hip-to-foot-joint leg length 0.543 m. Grip points are at `(-0.257, 0.540, 0.055)` and `(0.257, 0.540, 0.055)` m. Sole contact points use the rig's y=0 ground plane.

These are standing-rig readings, not a passed real-world fit check: seated hip position, seated eye height, human hand grip, and adult ranges have not yet been validated against the metric fit scene. The eye value is the eye bone landmark, not the eyeball surface. The 2.5 skeleton does not have a seated pose-specific measurement API.

### Compatibility and evidence

- Added `tests/fixtures/chibi25-hashes.json` with 223 hashes for the existing 2.5 look sweep. `tools/chibi25-hashes.mjs --check` validates it. The existing 215-entry v2 fixture was not changed.
- `node --test avatar-3d/tests/chibi26.test.js` — passed (2 tests; all 223 look hashes plus stub parity and metric sanity).
- `node --test avatar-3d/tests/chibi25.test.js` — passed (11 tests; v2 hashes, builder, all face ids, clipping, and class budget).
- Screenshots: [front](shots/chibi26/m0/front.png), [side](shots/chibi26/m0/side.png), [three-quarter](shots/chibi26/m0/three-quarter.png), [face close-up](shots/chibi26/m0/face-close.png), [phone width](shots/chibi26/m0/phone.png).

### Remaining work

- Chibi 2.6 itself is still the 2.5 stub; the fit numbers above are a baseline only.
- The Armory version switch, metric human/car/chair/doorway scene, seated and driving poses, real adult range comparison, and clipping report remain for later milestones.
- M0 did not build a 2.6 mesh or change any game.
