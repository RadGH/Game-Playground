# The Long Road

- **Status:** full game built 2026-12-31 (M0-M7 of [docs/PLAN.md](docs/PLAN.md)). Single player, phone first.
- **Play:** https://games.radgh.com/longroad/ (dev: `prototypes/longroad/` on 8401).
- **Next:** a person plays it (every balance number comes from a bot); more roadside events; a check on a real iPhone.
- **Parked:** saves on the shared account (journeys and the Book of Roads stay on the device).

A caravan story game from Radley's brainstorm of 2026-12-30: roadside events only, no combat; D&D-style skills and a 20-sided die; an emergent story that
depends on who came and what you did. The player is an unseen leader the caravan talks to. Plain page, no build step; one 2D canvas, everything painted in code.

## How it plays
Pick 4 of 12 people (4 are locked until met on the road) and one of three difficulties. 24 stops over four lands. Most stops are a fork: 2-3 roads with a hint each
(about 1 in 5 hints is wrong; a Lookout or Corra shows the truth). A stop is an event with choices: certain, a try (skill + d20 against a number, you pick who),
gold (one person's own way, or a thing you found). Set places: camps (2 jobs, then the night), towns, the crossing, the relic, two signs, the winter, the mountain.
The mountain holds one of 4 secrets, each with its own great scene (skippable) and 5 endings or fewer.

## Files
| File | What |
|---|---|
| `js/rules.js` | pure rules: die, reasons, trust, bonds, scars, growth, effects (`apply`), food, goals. RNG state is in the save |
| `js/story/teller.js` | the storyteller: what comes next by how things are going, forks, debts (once each), people acting alone |
| `js/story/events.js`, `roads1.js`, `roads2.js` | 40 roadside events + difficulty (`WAYS`) |
| `js/story/camp.js`, `miles.js`, `debts.js`, `secrets.js` | camps + 12 nights, set places + towns, 8 things that come back, the 4 finales + 20 endings |
| `js/story/kit.js` | helpers events are written with (`tryIt`, `sure`, `gold`, `item`) |
| `js/story/cast.js`, `scenes.js`, `banter.js`, `goals.js` | strangers, what stands at each place, chatter, the day someone finds what they came for |
| `js/stage.js` | the picture of the story: people walking, cues, films, finales. Its waits run on its own clock |
| `js/render/` | people rig (all races), beasts, dragon, land layers, roadside pieces, wonders (giant, host, star), camera + light |
| `js/ui/` | `ui.js` travel screen, `screens.js` title / pick / fork / ending, `menu.js` windows, `map.js`, `art.js` icons + die |
| `js/save.js` | settings, the journey (saved at every stop), the Book of Roads |

**Adding an event:** write it in `roads1.js` / `roads2.js` (lands, kind, hint, `f(c)`), its place in `scenes.js`, then run the rules tests: they play 3,000 journeys and fail on a
dead end, a missing word or an unknown effect.

## Tests
- `node --test tests/rules.test.mjs`: rules, journeys, all endings reachable, balance (sensible bot, 400 journeys each: kind 0.04 deaths, long 0.34, hard 0.59).
- `node tests/look.mjs --jobs desktop:giant:22,phone:king:0`: real clicks, several journeys in one browser, from any stop, pictures in `shots/`.
- `tests/gallery.mjs` every place; `tests/windows.mjs` every window + frame cost; `tests/keys.mjs` skipping the films, keyboard, controller; `tests/picture.mjs` the site picture; `tests/sheet.html` every drawing.

## Speed (2026-12-31, this PC)
Title in under 0.5 s; a frame draws in about 2 ms (worst 3.3). Safari's engine without a graphics card needs 53 ms on High and 2 ms on Low (the lamplight pass is the cost), so Auto drops
straight to Low when a frame takes over 30 ms.
