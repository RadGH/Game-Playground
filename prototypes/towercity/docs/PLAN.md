# Tower City — plan

## 0. The owner's request and the rulings

Owner, 2026-12-26, word for word: "Create a new game with the goal to build a skyscraper city and the goal is to not tip
the tower. Tallest tower go on a leaderboard. Pieces and situations make it difficult. Seeds make it the same for each
player who wants to compete in a challenge and beat a high score. The tower itself is it's own city builder where you
try to upgrade pieces by getting them near benefiting structures or in patterns that divine into a bigger part. Score
is based on height, population, and other factors, and leaderboards can be sorted by these different metrics. As you
build up your screen goes up, though you can still scroll down. Also count how much was damaged eg if part of the
building falls it should count as damage. Have an overlay to show structural stress and part strengths. There should
be different levels with different starting terrain. It should be displayed at a 2d angle although I'll let you decide
if it's actually 2d or 3d. There should be some wind as you build taller and as it sways you have to drop new pieces
just right to fit the gap nearly and balance the tower, a slope being dangerous"

The lead's rulings (the owner left these to us): drawn in 3D (three.js, rich lighting) from the side at a slight angle;
physics in 2D and deterministic so a seed plays the same for everyone; pieces on a swinging crane hook, dropped with a
tap / Space / A; wind growing with height; a tilt meter; damage for anything that falls or breaks; tipping ends the run;
a camera that climbs, with drag / scroll down and a button back up; piece kinds with neighbour bonuses and match-style
merges; a seeded queue with awkward pieces and situations; a stress overlay with a legend and a part card; six levels;
Daily challenge, typed seeds and free play; leaderboards per level + seed and per day, sortable by height, population,
score and least damage, Everyone / Verified and Global / This device; a server rule with plausibility checks; the drop
log kept with a run. Genre lead: a physics stacker (timing + balance) leads the moment-to-moment play; the city
builder leads what you choose to place where.

## 1. Rulings made here (Guessed: each can be overruled in one line)

- **Name** Tower City kept (checked against docs/banned-names.md and the game list).
- **Physics:** our own 2D solver instead of vendor/rapier: the vendored Rapier is the 3D "compat" build, which is not
  cross-platform deterministic, and Rapier's deterministic 2D build would mean a new download. Ours uses only + − × ÷
  and √ (correctly rounded everywhere) and its own sine and cosine. Loose pieces: a Box2D-Lite port (box contacts,
  warm-started sequential impulses, friction). The set tower: a stiffness-method frame (each piece a rigid block, each
  joint springs at two Gauss points), factorised once per change; wind, weight and ground settling are separate load
  cases summed with a single sway mode (`sim.js`). This is what makes stress per joint, sway, cracking and tipping one
  consistent model.
- **The drop:** the piece keeps 10 % of the hook's sideways speed (all of it was wild); the crane lets go by itself after
  15 s so a run cannot stall a leaderboard.
- **Setting:** still 0.45 s while touching the tower → joins; side neighbours join across a gap up to 0.8 m ("fit the
  gap nearly"); a piece never joins bare ground (it is lost: damage), so the foundation the level gives is the base.
- **A tipped run** scores what still stands; **Finish** in ☰ lets you stop and bank the tower.
- **Free play has no board** (its seed is random, so nothing is comparable); its runs count on This device.
- **Storeys are 3.6 m** for every kind (one grid; offices' 3.6-4.2 range, homes a touch tall).
- **Joint strengths** (tension 1,800 kN a metre, crushing 16,000, shear 1,200) were set so a well-spread tower stands and a
  skinny column, a long overhang or a tower off its footing comes down (tuned with the bot: `tools/bot.mjs`).

## 2. Round 0 (this round) — what is built

1. Physics, drop and camera (stage 1) — `js/sim/*`, `js/render/view.js`, `js/input.js`.
2. Pieces, city rules and merges (stage 2) — `data/pieces.json`, `js/rules/city.js`.
3. Stress overlay, levels and seeds (stage 3) — `view.js drawOverlay`, part card (`screens.part`), `data/levels.json`,
   `js/sim/queue.js` (daily, seeds).
4. Score, result card and boards, client and server (stage 4) — `js/rules/score.js`, `screens.result`, `js/ui/board.js`,
   rads-game-server `RULES.towercity` + migration 009.
5. Menus, polish, the hard look, tests (stage 5) — ☰ menu, Settings, Graphics (§16.4), How to play, What's new,
   Credits, Report a bug + lag report, controller / keys / touch, `tests/*`.

Tables of pieces, upgrades, merges, levels and the score formula: [README](../README.md).

## 3. Later rounds (not in R0)

- A server check that replays a board run from its drop log (the sim runs in node; the log and level + seed are stored).
- Watch a board run (the same replay in the page).
- More levels (a canal with a lock, a cliff top, a city plot between two neighbours you must not touch).
- Night levels with the §16.3 night light; seasons.
- A tutorial level with fixed pieces.

## Known

- The bot (and so the title's tower) is a weak builder: about 6 runs in 10 on the Flat Plain topple. Difficulty for a
  person is untested.
- Detached chunks are drawn turned with their first piece (pieces in a chunk do not keep their own small angles).
- The sway is one mode: a tower's top and middle cannot sway against each other.
