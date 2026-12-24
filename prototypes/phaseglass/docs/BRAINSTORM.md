# Phaseglass — research and brainstorm (2026-12-23)

The owner's brief: "something more abstract. More of an experience, with visual effects and puzzles … mobile iphone
first. Single player. Crazy / trippy visuals ideal." Other games are named in this file only; nothing here goes into
player text.

## 1. Research

### 1.1 What makes abstract puzzle "experiences" land

Read: developer post-mortems on wordless teaching (Terrachanics, Puzzledorf on gamedeveloper.com), a study of Good
Sudoku / Zachtronics as "the game design is the instructional design", a University of Ottawa thesis on audio puzzles,
plus what the well-known pieces of this kind do (Monument Valley, Prune, Gorogoa, Hue, Lumines, Rez, Manifold Garden,
GNOG, Hidden Folks' audio, Everything).

| Finding | What it means for us |
|---|---|
| The first puzzles cannot be failed; the layout itself teaches. One new idea per level, then a twist on it. | Level 1 has one moving light and one target. Each later level adds exactly one idea. |
| Feedback is the tutorial: when the picture and the sound answer every touch, nobody needs a rule sheet. | Every drag changes the whole picture and the chord at once. At most one short line of text per new idea. |
| "Experience" games make the state itself beautiful: the play field IS the artwork, not a board with decoration around it. | The puzzle state is the picture: the waves you see are the waves the rules measure. |
| Sound and picture are one thing (synesthesia). Progress should be audible. | Each target is a note; the chord fills in as the picture resolves; wrong = rough, right = consonant. |
| Audio-only puzzles shut people out (musicians solve them faster, others get stuck). | Sound mirrors the picture; nothing is solvable by ear only, and the game is whole with sound off. |
| A solved state should be a reward to look at; let the player stay in it. | Solving sets off a slow bloom; "Next" waits for a tap. |
| No fail states, timers or scores in the calm ones; stuck players leave. | No timers, no move limits. A hint is always in the menu. One level may be skipped. |
| Trippy visuals wear people out and can be unsafe when they flash. | Three strengths of effects, a reduced-motion mode, no fast full-screen flashing at any strength, a note on first visit. |

Trippy mechanics surveyed: light / colour mixing (beams and prisms: well covered already), perspective illusions
(impossible buildings: needs authored 3D art), sound-reactive (needs the microphone on iOS: permission prompt, no),
flow fields (pretty, shallow rules), fractals (great to look at, hard to give a verb), kaleidoscope symmetry (great
visual; a rule comes for free from mirrors), time loops (strong, heavy to teach), moiré (rare and striking, cheap),
wave interference (real physics with crisp rules, the picture is the puzzle, cheap to draw).

Closest existing thing found: an iOS app about wave interference with emitters, mirrors and receivers (Fractilume: Wave
Lab), and a PICO-8 jam game (PlusWave). The idea is physics, not anyone's property, but it lowers our originality
score. We differ by design: the full-screen moving field is the artwork, targets are notes of a chord, mirrors become a
true kaleidoscope, colours are separate wave families, and none of their words, levels or look are used.

### 1.2 What runs well on an iPhone in mobile Safari

| Topic | Finding | Decision |
|---|---|---|
| WebGL2 | In every iPhone browser since iOS 15 (all use WebKit, on Metal). | WebGL2 through three.js r186 (already vendored). |
| WebGPU | Shipped in Safari 26 (iOS 26, autumn 2025). Early bugs reported (WebKit 301627, fixed by 26.4), and a throttle after every command buffer on iOS (WebKit 311598, 2026-04). Not in older iPhones' browsers. | Not for R0. WebGL2 reaches every phone; nothing in this game needs compute. Look again in R4. |
| Pixel cost | A full-screen fragment shader pays per pixel. iPhones have 3× screens (1170 × 2532 = 3 M pixels). WebKit bug 230973: using the full device pixel ratio halved a frame rate. | Never draw at 3×. High = 2×, Medium = 1.5×, Low = 1×; the field is smooth so it scales up well. |
| Shader cost | sin / cos / length are cheap on Apple GPUs; loops with a fixed bound compile fine; texture reads into big blurs are the costly part. | One field pass with at most 16 wave sources per pixel; bloom only on High and Medium at half size. |
| Heat | After a few minutes of full load iOS lowers GPU speed; Low Power Mode holds the page at 30 frames a second. | Frame-rate limit setting (60 / 30), automatic step down when frames run slow, 30 when the page is hidden behind a menu. |
| Float targets | Half-float render targets need EXT_color_buffer_half_float; fine on iOS 15+, but not needed here. | 8-bit targets only (the trail effect is tolerant). |
| Precision | `mediump` on iOS is really 16-bit: wave phases over a big field band visibly. | `highp` in the field shader. |
| Touch | iOS can skip `pointerup`; long press selects text; double tap zooms; Safari ignores `user-scalable=no`. | `shared/touch-guard.js`, `stopPageZoom()`, pointer capture, stuck pointers cleared on the next `pointerdown`. |
| Haptics | `navigator.vibrate` does not exist on iOS. A hidden switch-checkbox trick fires the Taptic Engine on iOS 17.4-18, reported patched in 26.5 and proposed to need a user gesture (WebKit 285120). | Vibration only where `navigator.vibrate` exists (Android). No iOS trick: it is unofficial and going away. Picture and sound carry the feedback. |
| Audio unlock | An AudioContext starts suspended until a tap; the ring / silent switch mutes Web Audio unless `navigator.audioSession.type = 'playback'` (Safari 16.4+); the context is "interrupted" after a call or tab switch. | Start audio in the first tap's handler, set the audio session type when the API exists, resume on the next tap after an interruption. |
| Safari module rule | An import map must come before any module script (lessons rule 105). | Import map first in `index.html`. |

### 1.3 Online tools and libraries: use or not

| Tool | Licence | Verdict |
|---|---|---|
| **three.js r186** (renderer, render targets, `EffectComposer`, `UnrealBloomPass`, `ShaderPass`) | MIT | **Use** (already in `vendor/three`). Gives the WebGL2 renderer, the pass chain and a tested bloom, and plugs into the shared lag recorder and shader warm-up. |
| **Tone.js 15.1.22** | MIT (bundles standardized-audio-context, MIT; tslib, 0BSD) | **Use, new in `vendor/tone`** (345 kB, loaded after the first tap). Synth voices, a generated reverb, delay, a transport for the generative plucks: days of Web Audio plumbing we don't write. |
| three.js TSL / WebGPU renderer | MIT | No for R0: TSL's main win is WebGPU; our shader is one hand-written GLSL file. |
| pmndrs `postprocessing` | Zlib | No: its gain is merging many effects into one pass; we have two effects, and three's own passes are already vendored. |
| LYGIA shader library | Prosperity (non-commercial) + Patron dual licence | **No**: not a free-for-any-use licence. We write our own noise, palette and distance functions. |
| Shadertoy-style techniques | Each shader has its own licence (default CC BY-NC-SA) | Techniques only, own code: cosine palettes (a + b·cos(2π(c·t + d)), described by Inigo Quilez), signed distance shapes, frame feedback. No code copied. |
| tweakpane | MIT | No: the playground has its own tuning panel (`shared/tune.js`) wired to `tools/apply-tune.mjs` and the feel log. |
| Physics / particle libraries (Rapier, cannon-es, Jolt in `vendor/`) | MIT / Apache-2.0 | No: the rules are closed-form wave sums; bursts are drawn in the shader. |
| Web Audio API directly | browser | Under Tone.js only. |
| UI Kit, What's new, Credits, dialog, touch guard, lag recorder (`shared/`, `uikit/`) | ours | Use all of them. |

## 2. Brainstorm

Scores are 1-5: **T** trippiness, **P** puzzle depth, **F** iPhone fit (cost + thumb control), **O** originality.

### Round 1 — diverge (15 concepts)

| # | Hook | Verb | Visual signature | Phone fit | T | P | F | O | Sum |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **Ripple chords**: lights send out rings; where rings meet they add or cancel. Wake the buds, keep the hollows quiet. | drag a light, flip it | full-screen moving interference fringes | one cheap pass; a thumb drags a dot | 5 | 5 | 5 | 3 | 18 |
| 2 | **Fold garden**: place mirror lines so a small shape repeats into a target mandala. | place / turn a mirror | kaleidoscope | cheap; angles are fiddly by thumb | 5 | 3 | 4 | 3 | 15 |
| 3 | **Moiré lock**: slide and turn two line sheets until a hidden sign appears in the shimmer. | slide, twist | moiré shimmer | very cheap; two-finger twist is natural | 5 | 2 | 5 | 4 | 16 |
| 4 | **Stream weaver**: bend rivers of particles with pull and push points into wells. | place attractors | glowing flow lines | 20-50 k particles need care | 4 | 3 | 3 | 2 | 12 |
| 5 | **Prism path**: split and mix beams to feed coloured gems. | turn prisms | laser lines + glow | cheap; well-worn genre | 2 | 4 | 5 | 1 | 12 |
| 6 | **Echo self**: your drag is recorded and replays; work with your own echoes to hold switches. | draw a path, loop | ghost trails | cheap; hard to teach without words | 3 | 5 | 4 | 4 | 16 |
| 7 | **Anamorph**: turn a cloud of shards until they line up into a shape. | rotate | 3D shards, depth glow | cheap; solved by wiggling | 3 | 2 | 5 | 2 | 12 |
| 8 | **Warp walk**: steer a spark through a maze while you switch the space between folds (z², 1/z). | steer, switch map | conformal warps | cheap; disorienting to control | 5 | 3 | 3 | 5 | 16 |
| 9 | **Firefly sync**: nudge blinking lights until they all pulse together. | tap in time | pulsing swarm | cheap; pulsing lights are a photosensitivity risk | 3 | 3 | 5 | 4 | 15 |
| 10 | **Pattern breeder**: paint feed and kill zones so a growing spot pattern reaches goals. | paint | reaction-diffusion skin | float buffers + many steps a frame: hot | 5 | 3 | 2 | 4 | 14 |
| 11 | **Ring lock**: turn nested rings so their arcs join into one unbroken line. | turn a ring | concentric neon | cheap; familiar | 3 | 3 | 5 | 2 | 13 |
| 12 | **Tile groups**: choose a symmetry rule so a motif tiles into the target wallpaper. | pick, turn | endless tiling | cheap; more quiz than play | 4 | 2 | 5 | 4 | 15 |
| 13 | **Fractal dive**: steer a zoom into a fractal to find the room that matches a key. | pan, zoom | endless zoom | deep zoom needs precision tricks; heat | 5 | 2 | 2 | 3 | 12 |
| 14 | **Colour weather**: three coloured fogs drift; place fans so the right mix settles on each stone. | place fans | soft additive fog | fluid sim is hot on phones | 4 | 3 | 2 | 3 | 12 |
| 15 | **Shadow sum**: stacked see-through shapes; slide them so the overlaps form a figure. | slide layers | XOR glass layers | cheap; shallow | 3 | 3 | 5 | 3 | 14 |

### Round 2 — combine and mutate the best

| # | From | Hook | T | P | F | O | Sum |
|---|---|---|---|---|---|---|---|
| A | 1 + 2 | **Mirrors make more lights.** A mirror in a wave field is exactly a second, reflected light. Two mirrors at an angle make a ring of them: the ripple puzzle turns into a true kaleidoscope, with no new rule to learn. | 5 | 5 | 5 | 4 | 19 |
| B | 1 + 5 | **Colours are separate wave families.** Red ripples only meet red ripples. A bud wants one colour; a white bud wants all of them at once. | 5 | 5 | 4 | 4 | 18 |
| C | 1 + 9 + audio | **Every target is a note.** Bright buds sing, noisy hollows grate; the solved picture is a chord. Progress is heard before it is seen. | 5 | 4 | 5 | 4 | 18 |
| D | 1 + 6 | **Lights that move by themselves** on loops; you choose where the loop sits or when it starts, so the fringes sweep over buds in turn. | 5 | 5 | 3 | 4 | 17 |
| E | 3 + 1 | **Moiré as the reward**: two wave families with nearly the same wavelength beat into slow huge fringes; late levels use the beat pattern itself. | 5 | 4 | 4 | 5 | 18 |
| F | 8 + 2 | Warp walk inside a kaleidoscope. | 5 | 3 | 3 | 5 | 16 |

### Round 3 — pick

**Chosen: concept 1 grown with A, B and C — "Phaseglass".** Drag lights; their ripples add where crests meet and
cancel where a crest meets a trough. Buds need bright water, hollows need still water. Later: flip a light, slide it
on a rail, mirrors (a kaleidoscope), colours, moving lights.

Why this one:

1. **The picture is the rule.** What the shader draws is the same sum the rules measure, so players solve by looking,
   and "drawn = measured" (lessons rule 22) holds by construction.
2. **It is trippy without adding anything**: two lights already make moving hyperbola fringes over the whole screen;
   mirrors make mandalas; a second colour makes moiré.
3. **Deep with tiny verbs**: drag and tap. Difficulty grows from counts (lights, buds, hollows), from limits (rails,
   fixed lights), and from new pieces (flip, mirror, colour, motion) that reuse the same sum.
4. **Cheapest possible on a phone**: a handful of `length` + `cos` per pixel, one pass. Room left for trails and bloom.
5. **Testable in node**: closed-form maths, so levels are proven solvable by a bot and unsolved at the start.
6. Its weakness is originality of the core physics (one similar app exists). The kaleidoscope, colour and chord
   layers, and the look, are our own.

Runners-up, kept for later rounds or other games:

- **E, moiré beats** (18): lands in chapter 3 as the two-colour twist, not as its own game.
- **6, Echo self** (16): the best pure puzzle idea; needs words to teach. A good next abstract game.
- **3, Moiré lock** (16): the strongest visual for the least code, but two sliders deep.
- **8, Warp walk** (16): most original; control on a phone is the risk.
- **D, moving lights** (17): chapter 4.

## 3. Name

**Phaseglass** — invented; "phase" for the waves, "glass" for mirrors and the kaleidoscope. Searched 2026-12-23: no
game by that name found. Not in `docs/banned-names.md`, no clash with a playground folder. Rejected: Stillbloom (too
close to Railbloom), Antinode (jargon), Lumatide and Hushwave (sound like existing apps).

## Sources

- https://web.dev/blog/webgpu-supported-major-browsers · https://github.com/gpuweb/gpuweb/wiki/Implementation-Status
- https://bugs.webkit.org/show_bug.cgi?id=301627 · https://bugs.webkit.org/show_bug.cgi?id=311598 · https://bugs.webkit.org/show_bug.cgi?id=230973 · https://bugs.webkit.org/show_bug.cgi?id=285120
- https://developer.mozilla.org/docs/Web/API/WebGL_API/WebGL_best_practices · https://webglfundamentals.org/webgl/webgl-precision-lowp-mediump-highp.html
- https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate · https://npmjs.com/package/ios-haptics (the switch trick and its end)
- https://www.gamedeveloper.com/game-platforms/tutorial-design-in-puzzledorf-reflections · https://www.gamedeveloper.com/game-platforms/reflections-on-puzzle-design-in-puzzledorf · https://www.mdpi.com/2414-4088/5/12/72 · https://ruor.uottawa.ca/bitstreams/09d870e4-f830-47a8-b914-c28002f40137/download
- https://apps.apple.com/app/id6793516715 (the similar app) · https://maximilian.itch.io/pluswave
- https://npmjs.com/package/lygia (licence) · https://github.com/Tonejs/Tone.js (MIT)
