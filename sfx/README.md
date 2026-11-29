# Sound Lab — `sfx/`

Sound effects for a game, with four interchangeable ways of making them and one loudness for
everything. Open `sfx/index.html` (served: `./serve.sh --bg`, then `http://<LAN-IP>:8400/sfx/`).

The shape is deliberately the same as `voice-lab/`: a catalog of things you can ask for, several
engines that can produce them, a licence badge and an honest pros/cons list on each, and a dropdown
to switch between them at runtime.

## Why this exists

Two problems, both from the same root.

1. **A game should ask for meaning, not for files.** `sfx.play('spell.fire.impact')` — not
   `play('assets/fx/fire_03.ogg')`. Once the game speaks in logical ids, the whole sound set can be
   swapped by changing one dropdown, and a missing sound is a data problem rather than a crash.
2. **Sounds from different places are wildly different volumes.** A recorded interface click arrives
   at −12 dBFS and a synthesized status effect at −43 dBFS. Mixed naively, half the game is
   deafening and the other half is inaudible. So every clip is measured when it is built and a fixed
   gain is baked in to put it on the target for its category.

## Quick start

```js
import { Sfx } from './sfx/js/sfx.js';

const sfx = await Sfx.create({ method: 'hybrid', volume: 0.8 });

sfx.play('melee.crit', { pan: 0.4 });        // pan follows the character's x position
sfx.play('spell.fire.impact');
sfx.play('ambience.cave');                   // a loop id starts a loop
sfx.ambience('ambience.town');               // ...and this cross-fades to a different bed
sfx.stopLoop('ambience.town');

sfx.setMethod('synth');                      // swap every sound in the game at once
sfx.setBusVolume('ui', 0.5);                 // three buses: sfx, ui, ambience
sfx.setMuted(true);
```

`Sfx.create()` fetches `data/catalog.json`. Nothing touches the speakers until the first `play()`,
because browsers want a user gesture before an AudioContext will start.

### API

| Call | What it does |
|---|---|
| `Sfx.create({ method, volume, catalog, base, context, muted })` | Build an instance; `catalog` lets a test pass one in instead of fetching |
| `play(id, { pan, pitch, gain, at, variant, loop })` | Play a sound. Returns `{ source, gain, done, levels, via, file, stop() }`, or `null` when muted/unknown |
| `cue(id, opts)` | Fire and forget — the same thing with no promise to handle |
| `setMethod(id)` / `method()` / `methods()` | Swap methods; `methods()` returns id, name, license, badge, pros, cons |
| `preload(ids, { variants })` | Build sounds ahead of time so the first play is not late |
| `load(id, variant)` | Build one take and return its buffer, gain and measured levels |
| `analyze(samples, sr)` / `normalize(samples, sr, opts)` | The loudness maths, re-exported from `js/loudness.js`. Both also take an `AudioBuffer` directly — `analyze(buffer)`, `normalize(buffer, -18)` |
| `levels(id, variant)` / `normalizationTable()` | Measured before/after levels, as rows |
| `setVolume` / `setBusVolume(bus, v)` / `setBusMuted` / `setMuted` | Mixing |
| `ambience(id)` / `stopLoop(id)` / `stopLoops()` / `loopingIds()` | Looping beds |
| `wake()` | Make sure sound is really playing. Called for you on every tap/key and on coming back to the page: a paused context (iOS pauses it on any interruption and only lets a tap resume it) is resumed; one whose resume did not take, or whose clock stopped while it says 'running', is rebuilt on the next tap with the cache kept and loops restarted (2026-10-30, Kindlewild going silent after a few levels on iPhone) |
| `entry(id)` / `ids()` / `byCategory()` / `sourceOf(id)` / `targetFor(id)` / `busFor(id)` | Catalog queries |

## Methods

Every method implements the same three functions (`meta`, `has(entry)`, `render(entry, opts)`), so
adding a fifth is a new file in `js/methods/` plus a line in `METHODS`.

| id | What it is | Licence | Coverage |
|---|---|---|---|
| `synth` | Our own procedural Web Audio synthesis, driven by the layer recipes in the catalog | ours | every id |
| `library` | Real recordings: CC0 freesound.org recordings (`assets/fs/`) + three Kenney CC0 packs | **CC0 1.0** | every id (since 2026-10-29) |
| `hybrid` | The recording, synth only if a file fails to load — **the default** | CC0 + ours | every id |
| `retro` | Chiptune: square, triangle and noise channels, stepped envelopes, semitone notes | ours | every id |

**synth** builds each sound from a stack of layers: filtered noise bursts, oscillator sweeps,
2-operator FM, Karplus-Strong plucks, grain scatters, stacked chords, and LFO-modulated drones for
loops. A seed jitters pitch and timing per play, so twenty fireballs do not sound like the same file
twenty times. The recipes live in the catalog, not in the code, so retuning a sound is a data edit.

**library** plays real recordings. Until 2026-10-29 it had only the Kenney packs (`sfx/assets/kenney/`,
about a quarter of the ids) and everything else was synthesized — the owner called the result "pretty
bad". Now every id has 1-3 recordings (see "Recordings" below). CC0 means public domain: commercial
use is fine and credit is optional, but every author is listed on the credits page anyway.

## Recordings (2026-10-29)

- `sfx/assets/fs/<id>-<n>.ogg` — CC0 recordings from freesound.org, mono 44.1 kHz Ogg, trimmed,
  faded, loops cross-faded. Each has `<file>.ogg.json` beside it: title, author, url, licence.
- `sfx/tools/freesound.py` — `search "query"` lists CC0 hits (id, author, length, downloads,
  rating) with no API key; `fetch <id> <out.ogg> [--start --len --fade --gain --loop]` downloads the
  high-quality preview, cuts it and writes the credit file.
- `sfx/data/recordings/A.json, B.json, C.json` — which files play for which id (A = spells, stings
  and the big set pieces; B = statuses, combat, loot, interface; C = world sounds and ambience
  beds). `BRIEF.md` there is the brief the pick followed (lengths, variants, what to avoid).
  `build-catalog.py` reads these and they win over the old Kenney table.
- `sfx/tools/build-credits.mjs` → `sfx/data/credits.json` (authors of every file the catalog uses).
  `shared/credits.js` shows it in a game's Credits window, `credits.html` shows the whole playground.
- Only ambience beds loop. The `spell.*.travel` sounds were loops until 2026-10-29 and a game that
  played one and never stopped it (Kindlewild's meteor, Bannerline's bolts) hung on forever; they
  are short one-shot whooshes now. `tests/recordings.test.js` keeps every rule above.

- A loop is never boosted by the normalizer, so a quietly recorded bed would stay quiet: four beds
  (forest, light rain, fire crackle, night) were raised 9-13 dB in the FILE (ffmpeg `volume` +
  `alimiter`), as were `lamp.post` and `fragment.crash.small`, whose peaks capped the boost.
  `node sfx/tools/measure.mjs hybrid` lists any id more than 2 dB off its target (none at 2026-10-29);
  `node sfx/tools/decode-all.mjs` decodes every file in a browser (405 OK).

- 2026-11-21 (Wyrmroad owner reports #100/#108): `death.beast` is now one animal per take (two cuts of a single dog
  growl + one beast snarl, high-passed at 110 Hz) — the old takes sounded like several creatures calling. New ids:
  `crate.break` (light wooden box smashes, high-passed at 150 Hz, peaks −3 dBFS — use it instead of `wood.chop` for
  breaking crates), `blade.whirl` (one sword swoosh per turn of a spinning attack) and `victory.horn` (a short low brass
  horn for a won level, instead of the cartoon `quest.complete` fanfare).

- 2026-11-28 (Oathwild owner report #171: the arena wave sound was "overly cartoony and silly ... I do not want them
  used in any more games"): `quest.complete` is now a single low bell toll (two different bells, 2.5 s) in every game
  that plays it. The two old fanfares (freesound 456966 "Success Fanfare Trumpets", 566203 "Fanfare - Rpg") are
  **banned**: `data/recordings/banned.json` lists them (freesound id, old file, reason, date) and
  `tests/recordings.test.js` fails if either is mapped to any id, kept on disk or fetched again under a new name.
  Add any recording the owner rejects that strongly to that file. The new bells are `quest.complete-3/-4.ogg` on
  purpose: the old names `-1/-2` are banned too, so a "fetch over the same name" can never bring them back. Its synth and retro stand-ins are a bell-like tone
  and a low held note now, not a rising major arpeggio. `crowd.cheer` is a big stadium crowd now (was two thin
  short cheers). New arena ids: `arena.horn` (deep war horn, a wave comes out), `arena.gate` (iron gate / chain winch
  rising), `crowd.roar` (stadium roar: boss out, victory), `crowd.groan` (disappointed "oh"/"aww", a defeat),
  `arena.drum` (one heavy drum hit: end of a breather) and the loop `ambience.arena` (a big crowd murmuring).

To change a sound: search, fetch over the old file (same name), `python3 sfx/tools/build-catalog.py`,
`node sfx/tools/build-credits.mjs`, `node --test sfx/tests/`.

**retro** knows nothing about fire or frostbite. It picks a pattern from the sound's category and
tunes it with a hash of the id, which is a useful proof that the catalog really is an interface.

## The catalog

`data/catalog.json` — 164 ids in 10 categories. **It is generated**: edit
`tools/build-catalog.py` and run `python3 sfx/tools/build-catalog.py`.

```json
{
  "id": "spell.fire.impact",
  "category": "impact",
  "label": "Fire impact",
  "loop": false,
  "trim": 0,
  "synth":   { "dur": 0.72, "jitter": 0.06, "layers": [ { "type": "noise", … } ] },
  "library": { "files": ["kenney/impact/impactPunch_medium_000.ogg", …], "pitch": [0.94, 1.06] },
  "retro":   { "pattern": "hit", "wave": "noise", "dur": 0.22, "loop": false }
}
```

`library` is optional — no block means that method cannot make this sound, and `hybrid` falls back
to `synth`. `trim` is a manual nudge in dB for one sound that still sits wrong after normalization.

What is in there:

| Group | Ids |
|---|---|
| Spells | `spell.<element>.launch` / `.travel` (loop) / `.impact` for all 11 elements in `spellfx.js` |
| Statuses | `status.<type>.apply` and `.tick` for all 23 statuses in `spellfx.js` |
| Casting | `cast.start`, `heal`, `revive` |
| Melee | `melee.swing`, `.hit`, `.crit`, `.miss`, `.block` |
| Deaths | `death.humanoid`, `death.beast`, `death.construct` |
| Stings | `levelup`, `quest.complete`, `night.ambush` |
| Loot | `loot.<rarity>` for common/normal/uncommon/magic/rare/epic/legendary, `coin`, `equip` |
| World | `travel.step`, `camp.fire` (loop) |
| Interface | `ui.click`, `.hover`, `.tab`, `.open`, `.close`, `.error` |
| Ambience | `ambience.forest` / `cave` / `town` / `marsh` / `mountain` / `void` / `fire` / `wind`, all loops |

A node test reads `avatar-3d/js/spellfx.js` directly and fails if an element or status is added there
without a matching sound here.

## Normalization — the actual answer to "some were too quiet, some were way too loud"

Every clip goes through `js/loudness.js` once, when it is first built:

1. **Measure.** A K-weighted loudness estimate: the two real BS.1770 pre-filters (a +4 dB shelf at
   1682 Hz and a 38 Hz high-pass), then mean square over 400 ms blocks with the absolute (−70) and
   relative (−10 LU) gates. A 200 ms sound effect is shorter than one block, so short clips get a
   single ungated block instead. It is an estimate, not a certified meter — but it lines 164 sounds
   up by ear far better than plain RMS does, because it weights the frequencies people actually hear.
2. **Aim.** The target is the sound's category target plus its `trim`. `js/loudness.js`
   (`CATEGORY_TARGETS`) owns this table; `data/catalog.json` carries the same numbers so the data
   reads on its own, and a node test fails if the two ever drift apart:

   | Category | Target | Bus |
   |---|---|---|
   | impacts | −16 LUFS | sfx |
   | melee, deaths | −17 | sfx |
   | stings | −18 | sfx |
   | spells, loot | −19 | sfx |
   | world | −21 | sfx |
   | statuses | −22 | sfx |
   | interface | −26 | ui |
   | ambience | −40 | ambience |

   Ambience sits far below everything else on purpose. A one-off impact is over in 200 ms; a bed
   plays for a whole act, and a level that is comfortable for two seconds is exhausting after ten
   minutes. It used to aim at −30 and drowned the game it was in.

   **Loops get two extra rules** (`optionsFor({ loop: true })`): a loop is never *boosted*
   (`LOOP_MAX_BOOST_DB = 0`) — multiplying a quiet bed up only raises its hiss, and the player hears
   that hiss for minutes at a time — but it may be cut a long way (`LOOP_MAX_CUT_DB = −44`) so a loud
   bed really does come down to the target.

3. **Apply, then bend the peaks.** Gain is clamped to ±24 dB (boosting a near-silent clip 40 dB only
   amplifies its noise floor). Peaks above −7 dBFS are bent along a `tanh` curve that asymptotes at
   the −1 dBFS ceiling. Without that soft ceiling one 2 ms transient would drag a whole punchy sound
   8 dB quieter just to stay legal; with it, an impact can be as loud as it is meant to be. The
   limiter is allowed at most 12 dB of work — past that the gain is backed off instead, because
   squashing a clip 20 dB stops being limiting and starts being distortion.
4. **Re-measure and make up.** Limiting takes loudness off as well as peaks, so one pass usually
   lands short; two or three make-up passes close the gap.

The result is baked into the AudioBuffer, so playback is a plain buffer source at gain 1.

Measured on the real catalog, before → after (hybrid method):

```
ui.click          -12.4 → -26.0   (-13.6 dB)
levelup           -10.6 → -18.0    (-7.4 dB)
melee.crit        -21.1 → -16.2    (+6.8 dB)
spell.holy.impact -27.7 → -16.7   (+12.1 dB)
status.burn.apply -42.8 → -22.1   (+20.8 dB)
ambience.forest   -20.6 → -40.0   (-19.4 dB)
```

A 32 dB spread going in, everything on its target coming out.

**At play time** there is still a mixer: `source → panner → category bus (sfx / ui / ambience) →
master → limiter → speakers`. The **ambience bus is capped** at 0.6 linear (`busCap('ambience')`),
whatever a volume slider asks for — the same reasoning as its loudness target, applied at the mixer
so it also holds for a game that sets the bus itself. The other buses are uncapped. The master limiter is a `DynamicsCompressorNode` at −3 dBFS with a
20:1 ratio. Nothing should reach it on its own; it is there for the moment six spells land in the
same frame.

## The gallery

`index.html` gives you: the method dropdown with its licence badge and pros/cons, the catalog grouped
by category with a play button and a level meter per sound (the tick on the meter is the target),
"play all", a filter, a pan slider, master and per-bus volume sliders, an A/B compare that builds one
id through all four methods and reports what each measured, "measure all", the full before/after
loudness table, and a JSON export of the normalization table.

`window.sfxDemo` exposes `sfx`, `play`, `load`, `setMethod`, `table()` and `measure(ids, method)` for
tests and the console.

## Tying a game in

See `prototypes/emberveil/js/sfx-bridge.js` for a complete worked example. It hooks a running game
**without editing the game's stage at all** — it wraps the stage's methods at runtime:

```js
import { installSfx } from './sfx-bridge.js';
const sound = await installSfx({ stage, game });   // one line, after the stage exists
```

What that buys: swings, spell launches, impacts (including damage-over-time ticks, which go straight
to the effects layer), status applications and ticks, heals, revives, deaths picked by body type,
ambience that follows the backdrop, a campfire loop at camp, footsteps on travel, interface clicks
and hovers by delegated listener, and loot / gold / level-up / quest stings picked up from the text
the game writes into its narrative panel. Panning comes from each character's x position on the
stage. The bridge also fills in the "Sound effects" dropdown and the three volume sliders in the
game's Settings panel and remembers them in `localStorage`.

The pattern is reusable: wrap, do not modify. `dispose()` puts every original method back.

## Files

```
sfx/
  index.html  sfx.css            gallery
  js/sfx.js                      the Sfx class: catalog, methods, mixer, cache
  js/loudness.js                 analyze / normalize / softLimit / loopify (pure, node-testable)
  js/methods/synth.js            our procedural synthesizer
  js/methods/library.js          CC0 sample loader
  js/methods/hybrid.js           samples, then synth
  js/methods/retro.js            chiptune
  js/app.js                      gallery wiring, window.sfxDemo
  data/catalog.json              generated — do not hand-edit
  tools/build-catalog.py         the generator: recipes, sample mapping, category targets
  assets/kenney/{rpg,impact,interface}/   CC0 packs + licences (see assets/kenney/README.md)
  tests/sfx.test.js              node: catalog completeness, method coverage, loudness maths
  tests/sfx.spec.js              playwright: gallery, all four methods, levels, loops, Emberveil
```

## Tests

```bash
node --test sfx/tests/sfx.test.js     # or npm run test:unit
npx playwright test sfx
```

The browser tests assert that each method produces finite, non-silent audio and lands every clip
within 3 dB of what it aims for — which is the property the whole library exists to provide.

### Hunters vs Farmers set (Bannerline, 2026-10-04)

Sixteen ids for the farm-and-forest mode (`prototypes/bannerline/js/view/hvf-sound.js` maps the sim's events onto them):
`animal.sheep.bleat`, `animal.hen.cluck`, `animal.pig.oink`, `animal.cow.moo` (world; triangle/sine voices with vibrato and a
formant band — no sawtooth), `hvf.bell` (the farmer's handbell), `hvf.horn` (hunting horn), `hvf.hawk` (two falling cries),
`wood.chop`, `trap.snap`, `ward.pull`, `build.place`, `build.done`, `tower.shot` (bow twang), `hvf.down`, `hvf.revive` and
`hvf.turn` (the mode's turning-point sting). `wood.chop`, `build.place` and `trap.snap` use Kenney wood / plank / metal hits in
`library` and `hybrid`. All measured on target in synth, hybrid and retro, peaks under −1 dBFS.

## Adding a sound

1. Add it to `tools/build-catalog.py` (a `synth` recipe as the fallback, a category), fetch a
   recording with `tools/freesound.py fetch` and map it in `data/recordings/*.json`.
2. `python3 sfx/tools/build-catalog.py && node sfx/tools/build-credits.mjs`.
3. `node --test sfx/tests/` — the tests check the recipe is renderable and any sample file
   really exists.
4. Play it in the gallery and check where it lands in the loudness table; nudge `trim` if it is
   measurably on target but still feels wrong.


## Project history (moved from playground CLAUDE.md, 2026-11-11)

This was the table row for this folder in `playground/CLAUDE.md`, kept word for word when that file was cut down to a short index. Newer notes belong in this README, not in CLAUDE.md.

Sound Lab: sound effects over a catalog of 164 logical ids (11 elements × launch/travel/impact, 23 statuses × apply/tick, melee, deaths, loot by rarity, stings, interface, 8 ambience loops) with 4 interchangeable methods behind a dropdown + licence badges — `synth` (our layered Web Audio recipes, seeded variation), `library` (real recordings: **since 2026-10-29 every id has 1-3 CC0 freesound.org recordings** in `assets/fs/` — fetched by `tools/freesound.py`, mapped in `data/recordings/*.json`, credited in `data/credits.json` by `tools/build-credits.mjs` — plus Kenney CC0 packs in `assets/kenney/`; only ambience beds loop, `spell.*.travel` became one-shots after hanging forever in Kindlewild), `hybrid` (default), `retro` (chiptune); **loudness normalization**: K-weighted measurement, per-category targets owned by `js/loudness.js` (`CATEGORY_TARGETS`; ambience 10 dB under everything else, loops only ever cut, ambience bus capped), soft ceiling at −1 dBFS, per-id trim, sfx/ui/ambience buses + master limiter; gallery with level meters, A/B compare across methods and a before/after loudness table

**Status / key files:** done 2026-09-13

**Status / key files:** `sfx/README.md`, `js/sfx.js`, `js/loudness.js`, `js/methods/*.js`, `data/catalog.json`, `tools/build-catalog.py`, `assets/kenney/README.md`
