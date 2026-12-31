# Trailers

Films a game trailer with the game's own renderer and physics, and cuts it to music. First one: Girderfall (2026-12-30),
https://games.radgh.com/trailers/girderfall/

**Status:** Girderfall done (wide 4K + 1080p, upright 1080 x 1920). **Next:** another game needs its own folder here (below).

## How it works

Nothing is screen-recorded. A screen recording is limited to what the PC can draw live; here every film frame is drawn on its own,
as slowly as it likes, so it is always 60 frames a second in 4K with real motion blur (8 to 32 moments averaged per frame).

| Step | Command (from `playground/`, Git Bash, Node 22) | What it makes |
|---|---|---|
| 1. Play the scenes | `node tools/trailer/girderfall/takes.mjs open title stacks …` | The physics runs once per scene and every step is written down (`trailers/girderfall/takes/`). Any camera, any speed, afterwards. |
| 2. Choose cameras | `node tools/trailer/film.mjs girderfall ball cannon --sheet` | Contact sheets in seconds (`sheets/`). `--file scout.mjs` = a wide look at every scene. |
| 3. Phone shot | `node tools/trailer/girderfall/phone.mjs` | The real game page on a phone-sized screen, real taps, one frame at a time. |
| 4. Words | `node tools/trailer/titles.mjs girderfall [--cut tall]` | Transparent pictures of the words, the phone's body, `cut.json`. |
| 5. Film | `node tools/trailer/film.mjs girderfall [shot…] [--cut tall]` | Every shot in 4K (about 10 minutes for the lot). |
| 6. Sound | `node tools/trailer/events.mjs girderfall` then `D:/tools/trailer-py/Scripts/python tools/trailer/girderfall/mix.py` | `mix.wav`: music cut on its bars, the game's recordings on the film's own events, -14 LUFS (YouTube's level). |
| 7. Join | `D:/tools/trailer-py/Scripts/python tools/trailer/assemble.py girderfall [tall] [shot…]` | The finished mp4s. Name shots to redo only those. |
| 8. Link | `tools/trailer/upload.sh girderfall` | The page on games.radgh.com. |

The edit is one file: `girderfall/shots.mjs`. Film seconds sit on the music's bars (`a(n)`, `b(n)`, `d(n)`); each shot names its take,
where it starts, how fast it runs (`speed`, a number or a ramp) and its camera. The words are `girderfall/titles.mjs`.

Everything heavy (takes, shots, music, mp4) lives in `D:\playground\trailers\`, outside git. Tools: ffmpeg in `D:\tools\ffmpeg`,
Python in `D:\tools\trailer-py` (numpy, scipy, soundfile, pyloudnorm; librosa crashes on this PC).

## What makes a trailer work (from the research)

- Gameplay in the first second. No logo, no studio card. Most people leave within ten seconds, often with the sound off.
- One idea per shot. The words say it, the shot proves it straight away.
- The best shot goes first, the biggest goes last. Quiet before loud: the drop only hits because the part before it is calm.
- Cut on the music. Pick the track first, find its bars, then place the cuts.
- End on the name and where to play it, long enough to read, then one last joke.
- About a minute.

## Lessons

- The sun has to be behind the camera. Facing it, glass blows out to white. `light: { azim }` turns it for one shot.
- Light the title from the front against a dark, blurred city.
- Playwright copies every upload for its own log, which made a 4K frame 14 times slower to hand over; `film.mjs` turns that off.
- Find the music's real meter first. Simulacra counts seven, not four: cuts on a 4/4 grid drift within seconds.
- Music credit is a condition of the licence: keep it on the page, the end card, and in the YouTube description.

## Another game

Copy `girderfall/` and change: `takes.mjs` (how that game's scenes are played and written down), `shots.mjs`, `titles.mjs`, `mix.py`
(its sounds) and `page/`. `stage.js` draws with Girderfall's `render/view.js`; another game needs its own stage with the same
`setup / frame / send` functions. `film.mjs`, `titles.mjs`, `events.mjs`, `assemble.py`, `upload.sh` and `phone.mjs`'s
clock trick carry over. A game with live-only physics can use the phone.mjs way for every shot.

## The Trailer button on games.radgh.com

A game's entry in `rads-game-server/games.json` with `"trailer": "/trailers/<slug>/"` gets a **Trailer** button on its card; without
it there is none. The button plays `/trailers/<slug>/<slug>-trailer-wide-1080.mp4` over the games page (`site/trailer.js`), with
**Play <game>** waiting on the last frame. Upload the trailer first, then add the field and run `tools/deploy.sh`.
