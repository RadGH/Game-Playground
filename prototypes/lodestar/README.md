# Lodestar

A pixel-physics city-and-defence game played from a commander's bunker (independent project by Radley Sustaire,
sandbox). The spec is `docs/PLAN.md` (it overrides `docs/BRAINSTORM.md`); the owner's words are `docs/OWNER-BRIEF.md`.
Each milestone appends its own section below.

Run: dev server `tools/serve-both.sh` at the playground root, then `http://<LAN IP>:8401/prototypes/lodestar/`
(8441 over https for a controller).

---

## M2 — The bunker (the console)

**What it is.** The whole interface is a desk of physical machines round a CRT, and every machine is also a fast
control (PLAN §0.1–0.2). Plain HTML/CSS/SVG machines, synthesized room sounds, no images, no build step.

**Screens.**
- **Title = the bunker hatch** (`js/console/title.js`, `css/title.css`): NEW GAME (difficulty, map size, seed — knobs
  and a nixie seed readout with ROLL), CONTINUE (the last world's seed + settings, from localStorage
  `lodestar.lastGame`; real saves arrive in M8), WHAT'S NEW (`shared/whats-new.js`, `data/changelog.json`, empty until
  the first publish), SETTINGS. Starting spins the wheel and swings the hatch open (under a second; skipped with
  reduced motion).
- **The desk** (`js/console/desk.js`): one DOM, three CSS layouts — desktop grid (`css/bunker.css`), phone portrait
  and phone landscape (`css/phone.css`, breakpoint `max-width: 899px` or `max-height: 559px`). On a phone the scope,
  the lamp strip and a strip of mini knobs stay on screen and everything else lives in ONE fixed-height drawer that
  pages — TOOLS · DIALS · TIME · LOG · MORE — and never scrolls. On a desktop a pulled-out drawer takes the lower part
  of the scope's bay (the scope shrinks above it; nothing is ever covered).

**Machines** (`js/console/machines/`, registry `machines/index.js` — one line per machine, append only):

| Machine | File | Controls |
|---|---|---|
| Tactical Scope | `scope-bezel.js` | the picture; grid-reference stencils round the glass; readout (pen grid square, cell, range, filter); DEGAUSS (colour wobble, thunk); CHART / filter / TIME STOPPED stamps |
| Range knob | `range.js` | 6 detents ¼ ½ 1 2 4 8 px per cell; ¼ and ½ draw the chart (`js/render/chart.js`) |
| Filter selector | `filter.js` | SIGHT works; ORE / FLOW / THREAT show their empty layer ("NO SURVEY DATA"…) — M3/M4 add to this file |
| Tool bank | `toolbank.js` | BUILD WALL ROAD RAIL ORDER CLEAR toggles, one up at a time (slap); RAIL capped until unlocked |
| Time dial | `timedial.js` | PAUSE 1× 2× 4× (0/20/40/80 ticks a second) |
| Teletype | `teletype.js` | typed-out log, red ribbon lines, OLDER / NEWER pages, PIN (cork strip); M8 adds the daily report printer |
| Radio | `radio.js` | speaker grille, signal lamp, subtitles (voices arrive in M11) |
| Alarms + Klaxon | `alarms.js` | RAID FIRE CONVOY HQ BASE jewel lamps (press a lit one = scope jumps there), klaxon on RAID/HQ blink, MUTE, LAMP TEST |
| Day clock | `dayclock.js` | sun/moon disc behind a window + nixie time; M11 adds the barometer |
| ☰ menu + Settings | `menu.js` | Return, What's new, Settings, Quit to title. Settings: SOUND, QUALITY, PAD PEN knobs; ROOM HUM, RADIO VOICE, CRT GLASS, TOUCH PEN ABOVE FINGER toggles |
| Drawer bay | `desk.js` | groups FRONT / LOGISTICS / ARCANE / SPACE as tabs; RESERVED plates for every machine not yet earned |

**Parts** (`js/console/`): `knob.js` (pure `knobModel` + DOM knob: drag, wheel, key, pad, tap a detent; `mini` 44 px
variant where a tap on the left/right half steps it; `bind` gives one value several faces — the phone strip knob and
the drawer knob turn together), `switch.js` (bank of bat-lever toggles, pure `pressSwitch`), `lamp.js`, `pen.js`
(light pen), `padnav.js` (controller), `view.js` (pure: centre + range, grid refs; screen north = smaller y),
`settings.js` (pure load/save with try/catch), `state.js` (tiny observable store), `link.js` (the line to the world).
Sounds: `js/audio/room.js` (detent clicks that climb in pitch, toggle slaps, push-button clunks, teletype hammers +
bell, squelch, klaxon, degauss, freight lift + crate, hatch, 50 Hz hum + fan). Overlay glyphs: `js/render/sprites.js`.

**Inputs.** Every knob: drag (right/up = clockwise, 26 px a detent), wheel (one notch a detent; trackpads accumulate),
arrow keys / Home / End when focused, tap a labelled detent, and the controller. Keyboard: WASD / arrows pan (W =
north), Q E or − = range, F filter, 1–6 tools, Space pause, `,` `.` time, G degauss, Esc = undo pen point / close drawer
/ drop tool / menu. Mouse: drag with no tool or right/middle drag = pan, wheel on the glass = Range at the cursor.
Touch: one finger pans (no tool) or draws (tool up) with the reticle 40 px ABOVE the finger and a dotted cord to it;
two fingers pan + pinch (pinch steps the Range knob a detent at a time). Controller (`padnav.js`, Tumblefair's model):
d-pad walks an amber highlight between controls (spatially, edge to edge), the machine holding it lights its amber
FOCUS lamp; A presses; **A on a knob grabs it** (lamp turns green), d-pad turns it, A/B lets go — so the d-pad can never
get trapped; B backs (undo point → close window → close drawer → drop tool); LB/RB jump machine to machine; left stick
= light pen (snaps to the HQ when you let go near it; pushing past the glass edge pans), right stick = pan (up =
north), LT/RT = Range, Select = Filter, X = Tool bank, Start = ☰. Gamepads need https: port 8441 (dev) / 8442 (stable).

**Fog of war** (rule in `js/console/stub/fog.js`, node-tested): quarter-res field, 0 never seen (crawling static), 1
seen before (the last picture in grey), 2 live (full colour). Live = inside a sensor circle (HQ: 160 cells,
`console.json sight`) AND gas below `smokeBlocks` AND (daylight ≥ `darkBelow` OR light ≥ `litAbove`). Seen stays seen.

**The console grows.** `data/console.json` lists every machine with its group, place (`desk` or `drawer`) and the
unlock that delivers it. A `machineUnlocked` event (§3.4) drops a crate down the freight lift into its RESERVED slot
(lift whine, thud, "THIS SIDE UP"), the teletype prints the delivery, and the slot becomes a live drawer pull. A machine
whose milestone has not landed yet arrives as a placeholder panel.

**Behind the glass (until M1 is wired).** The console talks to the world only through `js/console/link.js`: commands
out (§3.3 shapes), §1.2 frames in (chunks of §3.1 cells, quarter-res `gas`/`fog`/`light` fields, `hud`, `events`).
Today the other end is a STAND-IN world (`js/console/stub/world.js`, pure, seeded, node-tested) with grass/forest/
sand/river with fords/lake/lava/cliff plateau/outcrops, an HQ spot, a forest fire whose smoke blinds the sensor, a
day/night clock and plain-word `refused` answers for every build/draw command. It is drawn by a stand-in 2D renderer
(`js/console/stub/scope2d.js`). **`index.html?world=m1`** runs M1's real world instead, through
`js/console/m1-bridge.js` (M2's file — M1's files are untouched): `createM1Link` starts M1's worker
(`init / view / rate / cmd` in, `ready / frame` out, and sends the visible rectangle every frame), and
`createM1Renderer` wraps M1's WebGL scope (`createScope` → `setWorld / putChunk / putGas / putFog / setDebris /
event / render / readAt`). Until the worker sends a fog field of its own, the bridge works the fog out on the page
with the same rule (`stub/fog.js`) from the gas in the frames and the HQ's sensor circle; when M1/M3 send
`fields.fog`, pass it through and delete that block. Tested by `tests/m2-m1bridge.spec.js`.

**window.gameEye** (`js/eye.js`): `state()` → screen, modal, drawer, page, tool, range {index, ppc, chart}, filter, pen
{x, y, grid, src}, tick, rate, needles {day, hour, daylight}, lamps, view, focus {machine, label, grabbed}, machines.
`act('probe', x, y)` (fog + drawn pixel together), `act('unlock', id)`, `act('hour', h)`, `act('smoke', x, y)`,
`act('centre', x, y)`, `act('hq')`, `act('padMark', selector)`, `act('flush')`.

**Tests.** Node: `node --test prototypes/lodestar/tests/m2-*.test.js` (knob model incl. odd-knob drag threshold, switch
bank, teletype paging, view north + zoom anchor, grid refs, pad spatial pick, settings with a throwing storage, chart
downsample keeps cliffs/lava/ore, frame merge, console.json shape + registry rows, banned names, fog rules incl.
odd-knob thresholds, stand-in world purity + repeatability + refusals). Playwright (run alone, under the lock):
`flock /tmp/claude-1000/farhold-pw.lock node_modules/.bin/playwright test prototypes/lodestar/tests/m2-` from the
playground root — `m2-knobs` (every knob × every input × every detent, desktop + phone), `m2-gamepad` (title → game →
every machine → ☰ → back with A/B/d-pad only; sticks; phone handles), `m2-layout` (5 sizes incl. 402×780 and
780×402: no overlaps, every tap target ≥ 44 px, nothing scrolls, nothing off screen — title, its windows, the desk,
every drawer page, an open drawer, menu, settings), `m2-scope` (drawn == measured fog: outside the radius never live
and drawn grey, inside live and in colour; smoke over a lit cell hides it; night keeps only lit spots live; W/up pan
north; wheel = Range; chart view; crate delivery; tool bank; settings survive a reload). Every spec asserts zero
console errors. Screenshots: `node prototypes/lodestar/tools/shots.mjs` → `shots/m2/` (MORE=1 adds every phone page).

**Not in M2 (by plan):** the "!" report button and account pill (M8), radio voices (M11), FLOW/ORE/THREAT contents
(M3/M4), the barometer (M11), real saves (M8).
