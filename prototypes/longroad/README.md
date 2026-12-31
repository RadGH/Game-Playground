# The Long Road

- **Status:** live, three acts (Acts Two and Three added 2026-12-31): 8 lands, 48 stops, 31 endings. Single player, phone first.
- **Play:** https://games.radgh.com/longroad/ (dev: `prototypes/longroad/` on 8401).
- **Next:** a person plays it (every balance number comes from a bot); more roadside events; a check on a real iPhone.
- **Parked:** making your own characters (Radley 2026-12-31: flesh out the rest of the game first, revisit later); saves on the shared account (journeys and the Book of Roads stay on the device).

A caravan story game from Radley's brainstorm of 2026-12-30: roadside events only, no combat; D&D-style skills and a 20-sided die; an emergent story that
depends on who came and what you did. The player is an unseen leader the caravan talks to. Plain page, no build step; one 2D canvas, everything painted in code.

## How it plays
Pick 4 of 12 people (4 are locked until met on the road) and one of three difficulties. Act One is 24 stops over four lands; Act Two (stops 24-35: the Warm Side, the Glass Flats) and Act Three (36-47: the Grey, the Last Shore) are 12 each. Most stops are a fork: 2-3 roads with a hint each
(about 1 in 5 hints is wrong; a Lookout or Corra shows the truth). A stop is an event with choices: certain, a try (skill + d20 against a number, you pick who),
gold (one person's own way, or a thing you found). Set places: camps (2 jobs, then the night), towns, the crossing, the relic, two signs, the winter, the mountain.
The mountain holds one of 4 secrets, each with its own great scene (skippable) and 5 endings or fewer.

Past the mountain waits the Quiet, which takes sounds and then names. Its marks: `clue` counts `flags.hush`, `forget` empties a person's trust and friendships (`dim`; a second time they leave; the
camp job "Remind" undoes it), `ally` keeps someone you helped, who comes to the last shore if called. What you did in Act One decides who comes back (dragon, giant, king, star).
**Between acts:** `nextAct(S, D)` is saved the moment an act ends, so Continue opens the next one. `goOn(D, trip, seed)` starts Act Two from a finished caravan in the Book of Roads, also ones from before the acts existed.

## Files
| File | What |
|---|---|
| `js/rules.js` | pure rules: die, reasons, trust, bonds, scars, growth, effects (`apply`), food, goals. RNG state is in the save |
| `js/story/teller.js` | the storyteller: what comes next by how things are going, forks, debts (once each), people acting alone |
| `js/story/events.js`, `roads1.js`, `roads2.js` | 40 roadside events + difficulty (`WAYS`) |
| `js/story/camp.js`, `miles.js`, `debts.js`, `secrets.js` | camps + 12 nights, set places + towns, 8 things that come back, the 4 finales + 20 endings |
| `js/story/far.js`, `acts.js` | the 25 roads and 4 nights past the mountain; arrivals, both finales, who answers the call, 11 endings |
| `js/story/kit.js` | helpers events are written with (`tryIt`, `sure`, `gold`, `item`) |
| `js/story/cast.js`, `scenes.js`, `banter.js`, `goals.js` | strangers, what stands at each place, chatter, the day someone finds what they came for |
| `js/stage.js` | the picture of the story: people walking, cues, films, finales. Its waits run on its own clock |
| `js/render/` | people rig (all races), beasts, dragon, land layers, roadside pieces, wonders (giant, host, star), camera + light |
| `js/render/beyond.js`, `sets2.js` | arch, bell, lighthouse, the Quiet, new plants; the pieces beside the road past the mountain |
| `js/ui/` | `ui.js` travel screen, `screens.js` title / pick / fork / ending, `menu.js` windows, `map.js`, `art.js` icons + die |
| `js/save.js` | settings, the journey (saved at every stop), the Book of Roads |

**Adding an event:** write it in `roads1.js` / `roads2.js` (lands, kind, hint, `f(c)`), its place in `scenes.js`, then run the rules tests: they play 3,000 journeys and fail on a
dead end, a missing word or an unknown effect.

## Tests
- `node --test tests/rules.test.mjs`: rules, journeys, all endings reachable, balance (sensible bot, whole three acts: kind 0.08 deaths a journey, long 0.51, hard 0.74), saves between acts.
- `node tests/look.mjs --jobs desktop:giant:22,phone:king:0`: real clicks, several journeys in one browser, from any stop, pictures in `shots/`.
- `node tests/acts.mjs`: from act to act (old caravans, closing the page between acts), the map of each act. `tests/look.mjs --jobs phone:mother:24` plays Act Two.
- `tests/gallery.mjs` every place; `tests/windows.mjs` every window + frame cost; `tests/keys.mjs` skipping the films, keyboard, controller; `tests/picture.mjs` the site picture; `tests/sheet.html` every drawing.

## Speed (2026-12-31, this PC)
Title in under 0.5 s; a frame draws in about 2 ms (worst 3.3). Safari's engine without a graphics card needs 53 ms on High and 2 ms on Low (the lamplight pass is the cost), so Auto drops
straight to Low when a frame takes over 30 ms.
