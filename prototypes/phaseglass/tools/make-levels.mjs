// Phaseglass level tool: places the targets of each level and writes data/levels.json.
//   node prototypes/phaseglass/tools/make-levels.mjs            write the file and print a table
//   node prototypes/phaseglass/tools/make-levels.mjs --check    only print the table for the file as it is
//   node prototypes/phaseglass/tools/make-levels.mjs --chapter slow-tides    make that chapter again, keep the others as the file has them
//
// A recipe below lists the lights (where they start, and one answer), the mirrors, and how many buds and hollows.
// The tool looks at the wave field of the ANSWER and picks spots that are clearly bright (buds) or clearly still
// (hollows) there, well apart, not content at the start, and — among many random picks — the set that the fewest random
// states solve inside the recipe's band (`share`: the share of all legal states that count as solved; lower = harder).
// A recipe with `find` leaves the answer to the tool too: it tries random spots for every light that lists none and
// keeps the answer + targets that land in the band AND forgive a thumb (`tol`: the share of small slips, 0.15 units
// either way, that still count as solved).
// Chapter 3 (beats): a light with a `pitch` is a little out of tune, so the water sweeps in time; `tunes` lists the
// pitches a tap steps it through. There "solved" means: every target content together for a second and a half somewhere
// in the beat (the player only has to wait), and the start must never solve itself however long it is left.
// Chapter 4 (colours): `tones` gives the level two families of light (a ripple spacing each); a light has a `tone`
// (0 rose, 1 blue, 2 both) and maybe `hues` (the colours a tap steps it through); `buds` is then a list of the colours
// wanted (2 = a white bud: both at once). Targets are judged in every colour's own water.
// Chapter 5 (drift): a light with a `drift` moves by itself (orbit: r, period; sway: dx, dy, period) round the spot it
// is listed at; `budDrift` / `hollowDrift` list a drift per target (null = it stays); `breath` makes the ripple spacing
// swell and shrink. As in chapter 3, "solved" means content together for a second and a half somewhere in the level's
// period, and the start must never solve itself.
//   node prototypes/phaseglass/tools/make-levels.mjs --level prism      make that one level again, keep everything else
// `bot` (R4): the level must also be FAIR to the bot — a hill climber that only keeps moves that do not make things
// worse, like a player following the gauges. From 12 different seeds (the ones tools/bot-steps.mjs uses) it must finish every time, and the middle run
// must take no more than `bot` small moves, the slowest no more than five times that. (A set of targets can be rare to hit and still lead the climber straight
// in; another can be common and full of dead ends. Prism was the second kind: half the runs never finished.)
// Same recipe + seed → the same level. Hand edits to data/levels.json are fine: the tests check the file, not this tool.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_RULES, emitters, intensityAt, wavelengths, evaluate, mirrorDist, shortfallOver, beating, clampSource, canMove, canTune, canHue, drifting, timed, periodOf, driftAt, driftReach } from '../js/rules/field.js';
import { startState, answerState, levelProblems } from '../js/rules/levels.js';
import { rng, solveShare, solveAny, solve, randomState, need } from './solver.mjs';

const OUT = fileURLToPath(new URL('../data/levels.json', import.meta.url));
const UP = { x1: 0, y1: 8, x2: 0, y2: -8 };                       // a mirror line pointing up the screen lights its right side
const mirrorAt = x => ({ ...UP, x1: x, x2: x });
/** Two mirrors that meet at (ax, ay) and open down the screen, `half` degrees either side: the lit side is between them. */
const wedge = (ax, ay, half, soft = 0) => {
  const h = half * Math.PI / 180, L = 20, r4 = v => v;                    // (not rounded: the ring of images closes only at the exact angle)
  const left = { x1: r4(ax - Math.sin(h) * L), y1: r4(ay + Math.cos(h) * L), x2: ax, y2: ay, ray: 2 };       // ray 2: it ends at (x2, y2)
  const right = { x1: ax, y1: ay, x2: r4(ax + Math.sin(h) * L), y2: r4(ay + Math.cos(h) * L), ray: 1 };      // ray 1: it starts at (x1, y1)
  if (soft === 1) left.soft = true;
  return [left, right];
};
/** Two facing mirrors across the screen at y = top and y = bottom: the lit side is the strip between them. */
/** Two families of light: the ripple spacing of the first (rose) and of the second (blue). */
const duo = (a, b) => [{ wavelength: a }, { wavelength: b }];
/** A piece that circles by itself: radius, seconds a round, which way. */
const orbit = (r, period, dir = 1, phase = 0) => ({ kind: 'orbit', r, period, ...(dir !== 1 ? { dir } : {}), ...(phase ? { phase } : {}) });
/** A piece that swings to and fro by (dx, dy) either side of its spot. */
const sway = (dx, dy, period, phase = 0) => ({ kind: 'sway', dx, dy, period, ...(phase ? { phase } : {}) });
const hall = (top, bottom) => [{ x1: -8, y1: top, x2: 8, y2: top }, { x1: 8, y1: bottom, x2: -8, y2: bottom }];

const CHAPTERS = [
  { id: 'first-light', name: 'First Light', line: 'Two lights, and the water between them.', map: 'path', recipes: [
    { id: 'two-stones', name: 'Two Stones', hint: 'Drag the bright light. Wake the bud.', buds: 1, hollows: 0, share: [0.2, 0.5], seed: 11,
      sources: [{ x: 0, y: -3.2, move: 'fixed' }, { x: 0, y: 3.4, move: 'free', answer: { x: 1.3, y: 2.2 } }] },
    { id: 'crossing', name: 'Crossing', hint: '', buds: 2, hollows: 0, share: [0.08, 0.2], seed: 23,
      sources: [{ x: -1.6, y: -3.6, move: 'fixed' }, { x: 1.8, y: 4.2, move: 'free', answer: { x: -0.6, y: 1.9 } }] },
    { id: 'quiet-water', name: 'Quiet Water', hint: 'A hollow ring wants still water.', buds: 1, hollows: 1, share: [0.04, 0.12], seed: 31,
      sources: [{ x: 1.4, y: -2.8, move: 'fixed' }, { x: -2, y: 4, move: 'free', answer: { x: -1.1, y: 0.8 } }] },
    { id: 'the-rail', name: 'The Rail', hint: 'Some lights only slide.', buds: 2, hollows: 1, share: [0.03, 0.14], seed: 47,
      sources: [{ x: 0.4, y: -3.4, move: 'fixed' }, { x: -3, y: 2.6, move: 'rail', rail: [-3, 2.6, 3, 2.6], answer: { x: 1.35, y: 2.6 } }] },
    { id: 'turnabout', name: 'Turnabout', hint: 'Tap a light twice to turn its ripples inside out.', buds: 2, hollows: 1, share: [0.3, 0.6], seed: 53,
      sources: [{ x: -1.5, y: -2.4, move: 'fixed' }, { x: 1.3, y: 3.2, move: 'fixed', flips: true, answer: { flip: true } }] },
    { id: 'three-voices', name: 'Three Voices', hint: '', buds: 2, hollows: 1, share: [0.004, 0.03], seed: 61,
      sources: [{ x: 0, y: -4.4, move: 'fixed' }, { x: -2.6, y: 4.6, move: 'free', answer: { x: -2.1, y: 0.6 } }, { x: 2.6, y: 4.6, move: 'free', flips: true, answer: { x: 1.7, y: 2.3, flip: false } }] },
    { id: 'looking-glass', name: 'Looking Glass', hint: 'A mirror holds a second light.', buds: 2, hollows: 1, share: [0.03, 0.12], seed: 71, mirrors: [mirrorAt(-2.6)],
      sources: [{ x: 2.4, y: 3.8, move: 'free', answer: { x: -0.5, y: -0.6 } }] },
    { id: 'first-chord', name: 'First Chord', hint: '', buds: 2, hollows: 1, share: [0.003, 0.02], seed: 83, mirrors: [mirrorAt(-3)],
      sources: [{ x: 2.2, y: -4.4, move: 'free', flips: true, answer: { x: 0.2, y: -2.2, flip: true } }, { x: -2.4, y: 4.4, move: 'rail', rail: [-2.4, 4.4, 3.2, 1.6], answer: { x: 1.2, y: 2.686 } }] },
  ] },
  { id: 'looking-glasses', name: 'Looking Glasses', line: 'Two mirrors make a ring of lights.', map: 'rose', recipes: [
    { id: 'corner', name: 'Corner', hint: 'Two mirrors hold three more lights.', buds: 2, hollows: 0, share: [0.12, 0.32], seed: 101, find: true, tol: 0.7, wavelength: 2.6, mirrors: wedge(0, -1.4, 45),
      sources: [{ x: 0, y: 4.6, move: 'free' }] },
    { id: 'sixfold', name: 'Sixfold', hint: '', buds: 2, hollows: 1, share: [0.025, 0.08], seed: 113, find: true, tol: 0.6, wavelength: 2.6, mirrors: wedge(0, -2.2, 30),
      sources: [{ x: 0, y: 5, move: 'free' }] },
    { id: 'snowflake', name: 'Snowflake', hint: '', buds: 2, hollows: 1, share: [0.03, 0.12], seed: 127, find: true, tol: 0.6, wavelength: 2.6, mirrors: wedge(0, -2.2, 30),
      sources: [{ x: -2.5, y: 3.4, move: 'rail', rail: [-2.5, 3.4, 2.5, 3.4] }, { x: 0, y: 0.4, move: 'fixed' }] },
    { id: 'dark-glass', name: 'Dark Glass', hint: 'Dark glass turns its light inside out.', buds: 2, hollows: 1, share: [0.02, 0.07], seed: 131, find: true, tol: 0.6, wavelength: 2.6, mirrors: wedge(0, -1.4, 45, 1),
      sources: [{ x: 1.2, y: 4.8, move: 'free' }] },
    { id: 'hall-of-two', name: 'Hall of Two', hint: 'Facing mirrors go on and on.', buds: 2, hollows: 1, share: [0.012, 0.05], seed: 149, find: true, tol: 0.55, wavelength: 2.6, mirrors: hall(-2.9, 2.9), mirrorDepth: 3,
      sources: [{ x: -3, y: 1.6, move: 'free' }, { x: 2.4, y: -1.2, move: 'fixed' }] },
    { id: 'twelvefold', name: 'Twelvefold', hint: '', buds: 2, hollows: 1, share: [0.01, 0.04], seed: 157, find: true, tol: 0.55, wavelength: 2.6, mirrors: wedge(0, -4.8, 15),
      sources: [{ x: 0, y: 5.2, move: 'free' }] },
    { id: 'rose-window', name: 'Rose Window', hint: '', buds: 3, hollows: 1, share: [0.002, 0.012], seed: 163, find: true, tol: 0.5, wavelength: 2.6, mirrors: wedge(0, -2.2, 30),
      sources: [{ x: -1.6, y: 5.2, move: 'free', flips: true }, { x: 2.5, y: 3.2, move: 'rail', rail: [2.5, 3.2, -2.5, 3.2] }] },
  ] },
  { id: 'slow-tides', name: 'Slow Tides', line: 'Two lights a little out of tune, and the water breathes.', map: 'tide', recipes: [
    { id: 'out-of-tune', name: 'Out of Tune', hint: 'Tap the ringed light until the water holds still.', buds: 2, hollows: 1, share: [0.28, 0.39], seed: 211, find: true, onlyTuned: true, wavelength: 2.4,
      sources: [{ x: -0.6, y: -3.2, move: 'fixed' }, { x: 0.9, y: 3.0, move: 'fixed', pitch: 2, tunes: [2, 1, 0], answer: { pitch: 0 } }] },
    { id: 'together', name: 'Together', hint: 'These two never agree. Make the buds open together.', buds: 2, hollows: 0, share: [0.14, 0.34], seed: 223, find: true, tol: 0.7, wavelength: 2.4,
      sources: [{ x: -1.2, y: -3.6, move: 'fixed' }, { x: 1.8, y: 4.4, move: 'free', pitch: 1 }] },
    { id: 'ebb-and-flow', name: 'Ebb and Flow', hint: 'A bud at the crest while the hollow lies in the trough.', buds: 2, hollows: 1, share: [0.035, 0.1], seed: 227, find: true, tol: 0.6, wavelength: 2.4,
      sources: [{ x: 1.4, y: -3.2, move: 'fixed', pitch: 1 }, { x: -2, y: 4.2, move: 'free' }] },
    { id: 'still-point', name: 'Still Point', hint: 'Tune it, then place it.', buds: 2, hollows: 1, share: [0.02, 0.06], seed: 233, find: true, tol: 0.6, wavelength: 2.4,
      sources: [{ x: 0.2, y: -3.6, move: 'fixed' }, { x: -2.2, y: 4.4, move: 'free', pitch: 1, tunes: [1, 0, -1], answer: { pitch: 0 } }] },
    { id: 'three-tides', name: 'Three Tides', hint: '', buds: 2, hollows: 1, share: [0.012, 0.04], seed: 239, find: true, tol: 0.55, wavelength: 2.4,
      sources: [{ x: -2.4, y: -4.2, move: 'fixed' }, { x: 2.6, y: -1.0, move: 'fixed', pitch: 1 }, { x: 0.4, y: 4.8, move: 'free' }] },
    { id: 'tide-glass', name: 'Tide Glass', hint: '', buds: 2, hollows: 1, share: [0.01, 0.035], seed: 241, find: true, tol: 0.55, wavelength: 2.4, mirrors: [mirrorAt(-2.9)],
      sources: [{ x: 2.2, y: -3.8, move: 'fixed' }, { x: 1.6, y: 4.4, move: 'free', pitch: -1 }] },
    { id: 'slack-water', name: 'Slack Water', hint: '', buds: 3, hollows: 1, share: [0.002, 0.012], seed: 251, find: true, tol: 0.5, wavelength: 2.4,
      sources: [{ x: 0, y: -4.6, move: 'fixed', pitch: 1 }, { x: -2.6, y: 4.6, move: 'free', pitch: 1, tunes: [1, 0, -1] }, { x: 3, y: 2.2, move: 'rail', rail: [3, 2.2, -3, 0.2] }] },
  ] },
  { id: 'colours', name: 'Colours', line: 'Two colours of light. Each only meets its own.', map: 'braid', recipes: [
    { id: 'two-waters', name: 'Two Waters', hint: 'Rose ripples only meet rose. Blue only meet blue.', buds: [0, 1], hollows: 0, share: [0.05, 0.2], seed: 307, find: true, tol: 0.7, tones: duo(2.4, 2.4),
      sources: [{ x: -1.4, y: -3.8, move: 'fixed', tone: 0 }, { x: 1.6, y: -3.2, move: 'fixed', tone: 1 }, { x: -2.2, y: 4.4, move: 'free', tone: 0 }, { x: 2.2, y: 4.8, move: 'free', tone: 1 }] },
    { id: 'shared-stone', name: 'Shared Stone', hint: 'A white light is both colours at once.', buds: [0, 1], hollows: 0, share: [0.04, 0.13], seed: 311, find: true, tol: 0.65, tones: duo(2.4, 2.4),
      sources: [{ x: -2.0, y: -3.6, move: 'fixed', tone: 0 }, { x: 2.2, y: -2.4, move: 'fixed', tone: 1 }, { x: 0.4, y: 4.8, move: 'free', tone: 2 }] },
    { id: 'white-bud', name: 'White Bud', hint: 'A white bud wants both colours together.', buds: [2, 0], hollows: 0, share: [0.015, 0.06], seed: 313, find: true, tol: 0.6, bot: 150, tones: duo(2.4, 2.4),
      sources: [{ x: -2.4, y: -4.0, move: 'fixed', tone: 0 }, { x: 2.4, y: -4.0, move: 'fixed', tone: 1 }, { x: -1.8, y: 4.6, move: 'free', tone: 0 }, { x: 1.8, y: 4.6, move: 'free', tone: 1 }] },
    { id: 'short-water', name: 'Short Water', hint: 'Blue ripples run closer together here.', buds: [0, 1], hollows: 1, share: [0.01, 0.05], seed: 317, find: true, tol: 0.55, tones: duo(2.6, 1.7),
      sources: [{ x: -1.8, y: -3.8, move: 'fixed', tone: 0 }, { x: 2.0, y: -2.0, move: 'fixed', tone: 1 }, { x: 0.2, y: 4.8, move: 'free', tone: 2 }] },
    { id: 'either-or', name: 'Either Or', hint: 'Tap the ringed light to change its colour.', buds: [0, 1], hollows: 1, share: [0.3, 0.6], seed: 331, find: true, onlyTuned: true, tones: duo(2.4, 2.4),
      sources: [{ x: -2.2, y: -3.6, move: 'fixed', tone: 0 }, { x: 2.4, y: -1.6, move: 'fixed', tone: 1 }, { x: 0.3, y: 0.4, move: 'fixed', tone: 2 }, { x: -0.8, y: 4.0, move: 'fixed', tone: 0, hues: [0, 1], answer: { tone: 1 } }] },
    { id: 'two-tunings', name: 'Two Tunings', hint: 'Only the rose water is out of tune.', buds: [0, 1], hollows: 1, share: [0.004, 0.03], seed: 337, find: true, tol: 0.5, tones: duo(2.4, 2.4),
      sources: [{ x: -2.0, y: -4.0, move: 'fixed', tone: 0 }, { x: -2.4, y: 4.4, move: 'free', tone: 0, pitch: 1 }, { x: 2.2, y: -3.0, move: 'fixed', tone: 1 }, { x: 3, y: 2.6, move: 'rail', rail: [3, 2.6, -1, 4.6], tone: 1 }] },
    { id: 'prism', name: 'Prism', hint: '', buds: [0, 1, 2], hollows: 1, share: [0.003, 0.012], seed: 347, find: true, tol: 0.5, bot: 300, tones: duo(2.6, 1.9), mirrors: [mirrorAt(-2.9)],
      sources: [{ x: 2.4, y: -4.4, move: 'fixed', tone: 0 }, { x: 2.8, y: 0.2, move: 'fixed', tone: 1 }, { x: 0.6, y: 4.8, move: 'free', tone: 2 }, { x: 3.2, y: 3.0, move: 'rail', rail: [3.2, 3.0, -1.8, 3.0], tone: 0, hues: [0, 1] }] },
  ] },
  { id: 'drift', name: 'Drift', line: 'Lights that will not hold still.', map: 'spiral', recipes: [
    { id: 'orbit', name: 'Orbit', hint: 'One light circles. Open both buds together.', buds: 2, hollows: 0, share: [0.12, 0.26], seed: 401, find: true, tol: 0.7, bot: 60, wavelength: 2.6,
      sources: [{ x: 0.4, y: -2.6, move: 'fixed', drift: orbit(0.7, 12) }, { x: -1.6, y: 4.6, move: 'free' }] },
    { id: 'pendulum', startGap: 0.3, name: 'Pendulum', hint: 'This one swings to and fro.', buds: 2, hollows: 1, share: [0.04, 0.12], seed: 409, find: true, tol: 0.6, bot: 120, wavelength: 2.6,
      sources: [{ x: 0, y: -3.4, move: 'fixed', drift: sway(1.7, 0, 10) }, { x: 2.0, y: 4.4, move: 'free' }] },
    { id: 'driftwood', startGap: 0.3, name: 'Driftwood', hint: 'Here the buds drift. The lights hold still.', buds: 2, hollows: 1, share: [0.03, 0.1], seed: 419, find: true, tol: 0.6, bot: 120, wavelength: 2.6,
      budDrift: [orbit(0.8, 12), sway(0, 1.0, 12)],
      sources: [{ x: -1.8, y: -3.8, move: 'fixed' }, { x: 1.6, y: 4.6, move: 'free' }] },
    { id: 'wanderer', startGap: 0.3, name: 'Wanderer', hint: 'Drag the middle of its circle.', buds: 2, hollows: 1, share: [0.02, 0.07], seed: 421, find: true, tol: 0.6, bot: 150, wavelength: 2.6,
      sources: [{ x: 1.2, y: -3.6, move: 'fixed' }, { x: -1.4, y: 3.8, move: 'free', drift: orbit(0.9, 12, -1) }] },
    { id: 'swell', startGap: 0.3, name: 'Swell', hint: 'The ripples themselves breathe in and out.', buds: 2, hollows: 1, share: [0.015, 0.05], seed: 431, find: true, tol: 0.55, bot: 200, wavelength: 2.6, breath: { amp: 0.1, period: 12 },
      sources: [{ x: -2.2, y: -4.0, move: 'fixed' }, { x: 2.4, y: -1.4, move: 'fixed', flips: true }, { x: 0.4, y: 4.6, move: 'free' }] },
    { id: 'carousel', startGap: 0.3, name: 'Carousel', hint: '', buds: 2, hollows: 1, share: [0.007, 0.014], seed: 433, find: true, tol: 0.55, bot: 250, wavelength: 2.6, mirrors: wedge(0, -2.2, 30),
      sources: [{ x: 0, y: 4.2, move: 'free', drift: orbit(0.7, 12) }] },
    { id: 'last-chord', name: 'Last Chord', hint: '', mood: 'last-chord', startGap: 0.5, startOpen: 1, buds: [0, 1, 2], hollows: 1, share: [0.003, 0.012], seed: 439, find: true, tol: 0.5, bot: 400, tones: duo(2.6, 2.1), mirrors: [mirrorAt(-2.9)],
      sources: [{ x: 2.2, y: -4.4, move: 'fixed', tone: 0 }, { x: 2.8, y: -0.4, move: 'fixed', tone: 1, pitch: 1 }, { x: 0.4, y: 4.4, move: 'free', tone: 2, drift: orbit(0.7, 10) }, { x: 3.2, y: 2.6, move: 'rail', rail: [3.2, 2.6, -1.6, 3.4], tone: 1, flips: true }] },
  ] },
];

function build(recipe, rules = DEFAULT_RULES) {
  const base = {
    id: recipe.id, name: recipe.name, hint: recipe.hint || '',
    sources: recipe.sources.map(({ answer, ...s }) => s),
    answer: recipe.sources.map(s => s.answer ? { ...s.answer } : null),
    targets: [],
  };
  if (recipe.wavelength) base.wavelength = recipe.wavelength;
  if (recipe.tones) base.tones = recipe.tones;
  if (recipe.mirrors) base.mirrors = recipe.mirrors;
  if (recipe.mirrorDepth) base.mirrorDepth = recipe.mirrorDepth;
  if (recipe.breath) base.breath = recipe.breath;
  if (recipe.mood) base.mood = recipe.mood;
  const rand = rng(recipe.seed), start = startState(base);
  let best = null;
  for (let a = 0; a < (recipe.find ? 60 : 1); a++) {
    const level = { ...base, answer: base.answer.map(x => x && { ...x }) };
    if (recipe.find) {                                               // a random answer for every light that lists none
      const r = randomState(level, start, rand);
      let far = true;
      level.sources.forEach((d, i) => {
        const given = recipe.sources[i].answer;
        if ((given && given.pitch == null) || !(canMove(d) || d.flips || canTune(d) || canHue(d))) return;
        if (given && !canMove(d)) return;
        const o = { ...(given || {}) };
        if (canTune(d) && o.pitch == null) { const others = d.tunes.filter(p => p !== d.pitch); o.pitch = others[Math.floor(rand() * others.length)]; }      // the listed answer uses the tap
        if (canMove(d)) { o.x = +r.sources[i].x.toFixed(2); o.y = +r.sources[i].y.toFixed(2); [o.x, o.y] = clampSource(d, o.x, o.y, level.mirrors).map(v => +v.toFixed(3)); if (Math.hypot(o.x - d.x, o.y - d.y) < 1.6 || Math.abs(o.x) > 3.5 || o.y > 5.3 || o.y < -5.5) far = false; }
        if (d.flips) o.flip = !d.flip;                               // the listed answer uses the turn
        if (canHue(d) && o.tone == null) { const others = d.hues.filter(h => h !== (d.tone || 0)); o.tone = others[Math.floor(rand() * others.length)]; }      // … or the change of colour
        level.answer[i] = o;
      });
      const at = answerState(level).sources;                         // no two lights end up on top of each other
      if (!far || at.some((p, i) => at.some((q, j) => j > i && Math.hypot(p.x - q.x, p.y - q.y) < 1.6 + driftReach(level.sources[i].drift) + driftReach(level.sources[j].drift)))) continue;
    }
    const got = drifting(level) || recipe.budDrift || recipe.hollowDrift ? pickDrift(recipe, level, rand, rules) : pickTargets(recipe, level, rand, rules);
    if (got && (!best || got.score < best.score)) best = { ...got, answer: level.answer };
    if (best && best.score < 0.2) break;
  }
  if (!best) throw new Error(`${recipe.id}: no target set found`);
  return { ...base, answer: best.answer, targets: best.targets };
}

/** The best set of targets for one answer → { score (lower = better; < 10 = inside the band), share, targets } or null. */
function pickTargets(recipe, level, rand, rules) {
  const start = startState(level), ans = answerState(level);
  const ems = emitters(level, ans), ems0 = emitters(level, start), lams = wavelengths(level, rules), two = lams.length > 1;
  const count = k => ems.filter(e => e.tone === k).length;
  // where the answer's water beats, targets are judged at one moment of the beat and a little either side of it
  const beats = beating(level, ans), beats0 = beating(level, start), turn = beats ? rand() : 0, side = 0.7 * (rules.beat ?? 0.1);
  // the light a target of colour `tone` would measure (2 = a white bud: the dimmer of the two; 'all' = a hollow: the brighter)
  const mix = (tone, a, b) => (tone === 2 ? Math.min(a, b) : tone === 'all' ? Math.max(a, b) : tone ? b : a);
  const at = (x, y, dt, tone = 0) => (two ? mix(tone, intensityAt(x, y, ems, 0, lams[0], turn + dt), intensityAt(x, y, ems, 1, lams[1], turn + dt)) : intensityAt(x, y, ems, 0, lams[0], turn + dt));
  const at0 = (x, y, tone = 0) => (two ? mix(tone, intensityAt(x, y, ems0, 0, lams[0]), intensityAt(x, y, ems0, 1, lams[1])) : intensityAt(x, y, ems0, 0, lams[0]));
  const wants = Array.isArray(recipe.buds) ? recipe.buds : new Array(recipe.buds).fill(0);
  // candidate spots on a fine grid, judged in the answer's field
  const buds = [[], [], []], hollows = [];
  const budMinOf = n => (n <= 2 ? 0.95 : recipe.find ? 1.0 : 0.92), edge = recipe.find ? 0.75 : 0.9;
  const budMin = two ? [budMinOf(count(0)), budMinOf(count(1)), 0.95] : [budMinOf(ems.length)], stillMax = two ? 0.02 : 0.012;
  for (let y = -5.4; y <= 5.4; y += 0.1) for (let x = -3.6; x <= 3.6; x += 0.1) {
    if ((level.mirrors || []).some(m => mirrorDist(x, y, m) < edge)) continue;
    if (level.sources.some((s, i) => Math.hypot(x - s.x, y - s.y) < 1.1 || Math.hypot(x - ans.sources[i].x, y - ans.sources[i].y) < 1.1)) continue;
    if (level.sources.some(s => s.rail && distSeg(x, y, s.rail) < 0.8)) continue;
    for (const tone of two ? [0, 1, 2, 'all'] : [0]) {
      if (tone !== 'all' && !wants.includes(tone)) continue;
      const I = at(x, y, 0, tone), p = { x: +x.toFixed(2), y: +y.toFixed(2), I, I0: at0(x, y, tone) };
      if (beats) { const a = at(x, y, -side, tone), b = at(x, y, side, tone); if (tone !== 'all' && Math.min(I, a, b) >= rules.bright + 0.04) buds[tone].push(p); else if ((tone === 'all' || !two) && Math.max(I, a, b) <= rules.still - 0.03) hollows.push(p); }
      else if (tone !== 'all' && I >= budMin[tone]) buds[tone].push(p); else if ((tone === 'all' || !two) && I <= stillMax) hollows.push(p);
    }
  }
  let best = null;
  for (let tryNo = 0; tryNo < (recipe.find ? 60 : 400); tryNo++) {
    const picks = [];
    const take = (pool, want, tone = 0) => {
      for (let k = 0; k < 60; k++) {
        const p = pool[Math.floor(rand() * pool.length)];
        if (!p || picks.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 1.7)) continue;
        picks.push({ x: p.x, y: p.y, want, ...(tone ? { tone } : {}), I0: p.I0 }); return true;
      }
      return false;
    };
    let ok = true;
    for (let i = 0; i < wants.length && ok; i++) ok = take(buds[wants[i]], 'bright', wants[i]);
    for (let i = 0; i < recipe.hollows && ok; i++) ok = take(hollows, 'still');
    if (!ok) continue;
    // at the start most targets must be unhappy (the level is not half solved when it opens)
    const unhappy = picks.filter(p => p.want === 'bright' ? p.I0 < rules.bright * 0.8 : p.I0 > rules.still * 2).length;
    if (!beats0 && unhappy < Math.ceil(picks.length * 0.6)) continue;
    const trial = { ...level, targets: picks.map(({ I0, ...t }) => t) };
    if (beats0 && need(trial, start, rules, { span: 0.25 }) < 0.12) continue;      // left alone, the start never (nearly) solves itself
    if (recipe.onlyTuned && level.sources.some((d, i) => canTune(d) && d.tunes.some(p => { if (p === ans.sources[i].pitch) return false; const st = answerState(trial); st.sources[i].pitch = p; return need(trial, st, rules, { span: 0.2 }) < 0.1; }))) continue;
    if (recipe.onlyTuned && level.sources.some((d, i) => canHue(d) && d.hues.some(h => { if (h === ans.sources[i].tone) return false; const st = answerState(trial); st.sources[i].tone = h; return need(trial, st, rules) < 0.1; }))) continue;      // … and no wrong colour      // a tap-only level: no wrong pitch comes even close, however long it is left
    if (beats && need(trial, ans, rules, { span: 1.4 }) > 0) continue;             // the answer holds for well over a second of every beat
    if (recipe.tol) {                                                // a thumb's slip from the answer must still count
      let hit = 0, n = 0;
      for (const [i, d] of level.sources.entries()) {
        if (!canMove(d)) continue;
        for (let k = 0; k < 12; k++) {
          const st = answerState(trial), a = k / 12 * Math.PI * 2;
          [st.sources[i].x, st.sources[i].y] = clampSource(d, st.sources[i].x + Math.cos(a) * 0.15, st.sources[i].y + Math.sin(a) * 0.15, level.mirrors);
          n++; if (need(trial, st, rules) === 0) hit++;
        }
      }
      if (n && hit / n < recipe.tol) continue;
    }
    const share = solveShare(trial, start, { samples: beats || beats0 ? 700 : 1500, seed: 5 });
    const [lo, hi] = recipe.share, mid = Math.sqrt(lo * hi);
    const score = share >= lo && share <= hi ? Math.abs(Math.log(share / mid)) : 10 + Math.abs(Math.log((share + 1e-5) / mid));
    if (recipe.bot && (!best || score < best.score) && !fair(trial, recipe.bot)) continue;
    if (!best || score < best.score) best = { score, share, targets: trial.targets };
    if (score < 0.15) break;
  }
  return best;
}

/**
 * Chapter 5: the same search where something moves by itself (a light, a target, the ripple spacing). Spots are judged
 * at one moment of the level's period and 0.7 s either side of it, with every light where it is at that moment.
 */
function pickDrift(recipe, level, rand, rules) {
  const start = startState(level), ans = answerState(level), beat = rules.beat ?? 0.1;
  const wants = Array.isArray(recipe.buds) ? recipe.buds : new Array(recipe.buds).fill(0);
  const specs = [...wants.map((tone, i) => ({ want: 'bright', tone, drift: recipe.budDrift?.[i] || null })), ...Array.from({ length: recipe.hollows }, (_, i) => ({ want: 'still', tone: 'all', drift: recipe.hollowDrift?.[i] || null }))];
  const probe = { ...level, targets: specs.map(sp => ({ x: 0, y: 0, want: sp.want, ...(sp.drift ? { drift: sp.drift } : {}) })) };
  const T = periodOf(probe, ans, rules) || 1, t0 = rand() * T, side = 0.7;
  const moments = [t0 - side, t0, t0 + side].map(t => ({ t, ems: emitters(level, ans, 99, t), lam: wavelengths(level, rules, t) }));
  const two = moments[0].lam.length > 1;
  const mix = (tone, a, b) => (tone === 2 ? Math.min(a, b) : tone === 'all' ? Math.max(a, b) : tone ? b : a);
  const light = (x, y, tone, m, dr) => { const [dx, dy] = driftAt(dr, m.t), a = intensityAt(x + dx, y + dy, m.ems, 0, m.lam[0], beat * m.t); return two ? mix(tone, a, intensityAt(x + dx, y + dy, m.ems, 1, m.lam[1], beat * m.t)) : a; };
  const pools = new Map();
  const poolOf = sp => {
    const key = JSON.stringify([sp.want, sp.tone, sp.drift]);
    if (pools.has(key)) return pools.get(key);
    const out = [], reach = driftReach(sp.drift);
    for (let y = -5.4 + reach; y <= 5.4 - reach; y += 0.1) for (let x = -3.6 + reach; x <= 3.6 - reach; x += 0.1) {
      if ((level.mirrors || []).some(m => mirrorDist(x, y, m) < 0.75 + reach)) continue;
      if (level.sources.some((s, i) => { const r = 1.1 + reach + driftReach(s.drift); return Math.hypot(x - s.x, y - s.y) < r || Math.hypot(x - ans.sources[i].x, y - ans.sources[i].y) < r; })) continue;
      if (level.sources.some(s => s.rail && distSeg(x, y, s.rail) < 0.8 + reach)) continue;
      const I = moments.map(m => light(x, y, sp.tone, m, sp.drift));
      if (sp.want === 'bright' ? Math.min(...I) >= rules.bright + 0.04 : Math.max(...I) <= rules.still - 0.03) out.push({ x: +x.toFixed(2), y: +y.toFixed(2) });
    }
    pools.set(key, out); return out;
  };
  let best = null;
  for (let tryNo = 0; tryNo < 60; tryNo++) {
    const picks = [];
    let ok = true;
    for (const sp of specs) {
      const pool = poolOf(sp), reach = driftReach(sp.drift);
      let got = false;
      for (let k = 0; k < 60 && !got; k++) {
        const p = pool[Math.floor(rand() * pool.length)];
        if (!p || picks.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 1.7 + reach + driftReach(q.drift))) continue;
        picks.push({ x: p.x, y: p.y, want: sp.want, ...(sp.tone && sp.tone !== 'all' ? { tone: sp.tone } : {}), ...(sp.drift ? { drift: sp.drift } : {}) }); got = true;
      }
      if (!got) { ok = false; break; }
    }
    if (!ok) continue;
    const trial = { ...level, targets: picks };
    if (need(trial, start, rules, { span: 0.25 }) < (recipe.startGap ?? 0.12)) continue;      // left alone, the start never (nearly) solves itself
    if (recipe.startOpen != null && evaluate(trial, start, rules).filter(r => r.ok).length > recipe.startOpen) continue;      // … and does not open half solved
    if (need(trial, ans, rules, { span: 1.4 }) > 0) continue;                // the answer holds for well over a second of every period
    if (recipe.tol) {                                                // a thumb's slip from the answer must still count
      let hit = 0, n = 0;
      for (const [i, d] of level.sources.entries()) {
        if (!canMove(d)) continue;
        for (let k = 0; k < 12; k++) {
          const st = answerState(trial), a = k / 12 * Math.PI * 2;
          [st.sources[i].x, st.sources[i].y] = clampSource(d, st.sources[i].x + Math.cos(a) * 0.15, st.sources[i].y + Math.sin(a) * 0.15, level.mirrors);
          n++; if (need(trial, st, rules) === 0) hit++;
        }
      }
      if (n && hit / n < recipe.tol) continue;
    }
    const share = solveShare(trial, start, { samples: 500, seed: 5 });
    const [lo, hi] = recipe.share, mid = Math.sqrt(lo * hi);
    const score = share >= lo && share <= hi ? Math.abs(Math.log(share / mid)) : 10 + Math.abs(Math.log((share + 1e-5) / mid));
    if (recipe.bot && (!best || score < best.score) && !fair(trial, recipe.bot)) continue;
    if (!best || score < best.score) best = { score, share, targets: trial.targets };
    if (score < 0.15) break;
  }
  return best;
}

/** Fair to the bot: 12 runs from the start, each a different seed — all finish, the middle one within `mid` small moves and the slowest within five times that. */
function fair(level, mid) {
  const steps = [];
  for (let k = 0; k < 12; k++) { const r = solve(level, startState(level), { seed: 1 + k * 7919, maxSteps: mid * 5 }); if (!r.solved) return false; steps.push(r.steps); }
  steps.sort((a, b) => a - b);
  return steps[6] <= mid && steps[11] <= mid * 5;
}

function distSeg(x, y, [x1, y1, x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1, t = Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}

function report(book) {
  console.log('level                 lights  imgs  buds  hollows  share    bot steps  start ok  answer ok  waits  problems');
  for (const ch of book.chapters) for (const lv of ch.levels) {
    const s0 = startState(lv), a = answerState(lv);
    const share = solveShare(lv, s0, { samples: drifting(lv) ? 2500 : 6000 });
    const bot = solveAny(lv, s0, { tries: 8 });
    const over = shortfallOver(lv, a), ra = over.err === 0, idle = need(lv, s0, DEFAULT_RULES, { span: 0.25 }) > 0;
    console.log(`${lv.id.padEnd(22)}${String(lv.sources.length).padEnd(8)}${String(emitters(lv, s0).length - lv.sources.length).padEnd(6)}${String(lv.targets.filter(t => t.want === 'bright').length).padEnd(6)}${String(lv.targets.filter(t => t.want === 'still').length).padEnd(9)}${(share * 100).toFixed(2).padStart(6)}%  ${bot.solved ? String(bot.steps).padStart(9) : '   FAILED'}  ${(idle ? 'unsolved' : 'SOLVED').padEnd(9)} ${String(ra).padEnd(10)} ${(timed(lv, a) ? over.at.toFixed(1) + ' s' : '-').padEnd(6)} ${levelProblems(lv).join('; ') || '-'}`);
  }
}

if (process.argv.includes('--check')) report(JSON.parse(readFileSync(OUT, 'utf8')));
else {
  const one = process.argv.includes('--level') ? process.argv[process.argv.indexOf('--level') + 1] : null;
  const only = one ? CHAPTERS.find(c => c.recipes.some(r => r.id === one))?.id : process.argv.includes('--chapter') ? process.argv[process.argv.indexOf('--chapter') + 1] : null;
  if (one && !only) throw new Error(`no level "${one}"`);
  const old = only ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
  const kept = id => (one && id !== one ? old.chapters.flatMap(c => c.levels).find(l => l.id === id) : null);
  const book = {
    _doc: 'Phaseglass levels. Units: the field is 9 wide and 16 tall, origin in the middle, y down. A light: x, y, move (fixed | free | rail [x1, y1, x2, y2]), flips (may be tapped to turn its ripples inside out), pitch (whole steps out of tune: lights of different pitch make the water beat), tunes (the pitches a tap steps it through). A mirror: a line x1, y1 → x2, y2 that lights the side to its left; ray 1 = it starts at (x1, y1), ray 2 = it ends at (x2, y2) (two of those from one point make a wedge); soft = dark glass, its image is turned inside out. wavelength = the ripple spacing of this level; mirrorDepth = how many times images are mirrored again (facing mirrors). mood = the look a level wears when it is not the one of its chapter (js/render/moods.js). tones = two families of light, each with its own wavelength (ripples only meet their own colour); the tone of a light = 0 (rose), 1 (blue) or 2 (both); hues = the colours a tap steps it through. A target wants "bright" (a bud; tone = the colour it wants, 2 = both at once) or "still" (a hollow: every colour). answer = one known solution per light (null = stays). drift = a light or a target that moves by itself round the spot it is listed at ({ kind: orbit, r, period (s), dir, phase } or { kind: sway, dx, dy, period, phase }); breath = { amp, period }: every ripple spacing swells and shrinks by that share. A chapter: map = how its levels stand on the Levels screen (path | rose | tide | braid | spiral). Made by tools/make-levels.mjs; hand edits are fine (tests/levels.test.mjs checks this file).',
    chapters: CHAPTERS.map(ch => only && ch.id !== only && old?.chapters.find(c => c.id === ch.id) ? old.chapters.find(c => c.id === ch.id) : ({ id: ch.id, name: ch.name, line: ch.line, map: ch.map, levels: ch.recipes.map(r => { if (kept(r.id)) return kept(r.id); const t0 = Date.now(), lv = build(r); console.error(`  made ${r.id} in ${((Date.now() - t0) / 1000).toFixed(1)} s`); return lv; }) })),
    later: [],
  };
  writeFileSync(OUT, JSON.stringify(book, null, 1).replace(/\{\s+"x": ([-\d.]+),\s+"y": ([-\d.]+),\s+"want": "(\w+)"\s+\}/g, '{ "x": $1, "y": $2, "want": "$3" }').replace(/\{\s+"x": ([-\d.]+),\s+"y": ([-\d.]+),\s+"want": "(\w+)",\s+"tone": (\d)\s+\}/g, '{ "x": $1, "y": $2, "want": "$3", "tone": $4 }') + '\n');
  report(book);
}
