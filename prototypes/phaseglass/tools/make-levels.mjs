// Phaseglass level tool: places the targets of each level and writes data/levels.json.
//   node prototypes/phaseglass/tools/make-levels.mjs            write the file and print a table
//   node prototypes/phaseglass/tools/make-levels.mjs --check    only print the table for the file as it is
//
// A recipe below lists the lights (where they start, and one answer), the mirrors, and how many buds and hollows.
// The tool looks at the wave field of the ANSWER and picks spots that are clearly bright (buds) or clearly still
// (hollows) there, well apart, not content at the start, and — among many random picks — the set that the fewest random
// states solve inside the recipe's band (`share`: the share of all legal states that count as solved; lower = harder).
// Same recipe + seed → the same level. Hand edits to data/levels.json are fine: the tests check the file, not this tool.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FIELD, DEFAULT_RULES, emitters, intensityAt, wavelengths, evaluate, mirrorSide } from '../js/rules/field.js';
import { startState, answerState, levelProblems } from '../js/rules/levels.js';
import { rng, solveShare, solveAny } from './solver.mjs';

const OUT = fileURLToPath(new URL('../data/levels.json', import.meta.url));
const UP = { x1: 0, y1: 8, x2: 0, y2: -8 };                       // a mirror line pointing up the screen lights its right side
const mirrorAt = x => ({ ...UP, x1: x, x2: x });

const CHAPTERS = [
  { id: 'first-light', name: 'First Light', line: 'Two lights, and the water between them.', recipes: [
    { id: 'two-stones', name: 'Two Stones', hint: 'Drag the bright light. Wake the bud.', buds: 1, hollows: 0, share: [0.2, 0.5], seed: 11,
      sources: [{ x: 0, y: -3.2, move: 'fixed' }, { x: 0, y: 3.4, move: 'free', answer: { x: 1.3, y: 2.2 } }] },
    { id: 'crossing', name: 'Crossing', hint: '', buds: 2, hollows: 0, share: [0.08, 0.2], seed: 23,
      sources: [{ x: -1.6, y: -3.6, move: 'fixed' }, { x: 1.8, y: 4.2, move: 'free', answer: { x: -0.6, y: 1.9 } }] },
    { id: 'quiet-water', name: 'Quiet Water', hint: 'A hollow ring wants still water.', buds: 1, hollows: 1, share: [0.04, 0.12], seed: 31,
      sources: [{ x: 1.4, y: -2.8, move: 'fixed' }, { x: -2, y: 4, move: 'free', answer: { x: -1.1, y: 0.8 } }] },
    { id: 'the-rail', name: 'The Rail', hint: 'Some lights only slide.', buds: 2, hollows: 1, share: [0.03, 0.14], seed: 47,
      sources: [{ x: 0.4, y: -3.4, move: 'fixed' }, { x: -3, y: 2.6, move: 'rail', rail: [-3, 2.6, 3, 2.6], answer: { x: 1.35, y: 2.6 } }] },
    { id: 'turnabout', name: 'Turnabout', hint: 'Tap a light to turn its ripples inside out.', buds: 2, hollows: 1, share: [0.3, 0.6], seed: 53,
      sources: [{ x: -1.5, y: -2.4, move: 'fixed' }, { x: 1.3, y: 3.2, move: 'fixed', flips: true, answer: { flip: true } }] },
    { id: 'three-voices', name: 'Three Voices', hint: '', buds: 2, hollows: 1, share: [0.004, 0.03], seed: 61,
      sources: [{ x: 0, y: -4.4, move: 'fixed' }, { x: -2.6, y: 4.6, move: 'free', answer: { x: -2.1, y: 0.6 } }, { x: 2.6, y: 4.6, move: 'free', flips: true, answer: { x: 1.7, y: 2.3, flip: false } }] },
    { id: 'looking-glass', name: 'Looking Glass', hint: 'A mirror holds a second light.', buds: 2, hollows: 1, share: [0.03, 0.12], seed: 71, mirrors: [mirrorAt(-2.6)],
      sources: [{ x: 2.4, y: 3.8, move: 'free', answer: { x: -0.5, y: -0.6 } }] },
    { id: 'first-chord', name: 'First Chord', hint: '', buds: 2, hollows: 1, share: [0.003, 0.02], seed: 83, mirrors: [mirrorAt(-3)],
      sources: [{ x: 2.2, y: -4.4, move: 'free', flips: true, answer: { x: 0.2, y: -2.2, flip: true } }, { x: -2.4, y: 4.4, move: 'rail', rail: [-2.4, 4.4, 3.2, 1.6], answer: { x: 1.2, y: 2.686 } }] },
  ] },
];

function build(recipe, rules = DEFAULT_RULES) {
  const level = {
    id: recipe.id, name: recipe.name, hint: recipe.hint || '',
    sources: recipe.sources.map(({ answer, ...s }) => s),
    answer: recipe.sources.map(s => s.answer ? { ...s.answer } : null),
    targets: [],
  };
  if (recipe.wavelength) level.wavelength = recipe.wavelength;
  if (recipe.mirrors) level.mirrors = recipe.mirrors;
  const start = startState(level), ans = answerState(level);
  const ems = emitters(level, ans), ems0 = emitters(level, start), lam = wavelengths(level, rules)[0];
  // candidate spots on a fine grid, judged in the answer's field
  const buds = [], hollows = [];
  const budMin = ems.length > 2 ? 0.86 : 0.95;
  for (let y = -5.4; y <= 5.4; y += 0.1) for (let x = -3.6; x <= 3.6; x += 0.1) {
    if ((level.mirrors || []).some(m => mirrorSide(x, y, m) < 0.9 * Math.hypot(m.x2 - m.x1, m.y2 - m.y1))) continue;
    if (level.sources.some((s, i) => Math.hypot(x - s.x, y - s.y) < 1.1 || Math.hypot(x - ans.sources[i].x, y - ans.sources[i].y) < 1.1)) continue;
    if (level.sources.some(s => s.rail && distSeg(x, y, s.rail) < 0.8)) continue;
    const I = intensityAt(x, y, ems, 0, lam), I0 = intensityAt(x, y, ems0, 0, lam);
    const p = { x: +x.toFixed(2), y: +y.toFixed(2), I, I0 };
    if (I >= budMin) buds.push(p); else if (I <= 0.012) hollows.push(p);
  }
  const rand = rng(recipe.seed);
  let best = null;
  for (let tryNo = 0; tryNo < 400; tryNo++) {
    const picks = [];
    const take = (pool, want) => {
      for (let k = 0; k < 60; k++) {
        const p = pool[Math.floor(rand() * pool.length)];
        if (!p || picks.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 1.7)) continue;
        picks.push({ x: p.x, y: p.y, want, I0: p.I0 }); return true;
      }
      return false;
    };
    let ok = true;
    for (let i = 0; i < recipe.buds && ok; i++) ok = take(buds, 'bright');
    for (let i = 0; i < recipe.hollows && ok; i++) ok = take(hollows, 'still');
    if (!ok) continue;
    // at the start most targets must be unhappy (the level is not half solved when it opens)
    const unhappy = picks.filter(p => p.want === 'bright' ? p.I0 < rules.bright * 0.8 : p.I0 > rules.still * 2).length;
    if (unhappy < Math.ceil(picks.length * 0.6)) continue;
    const trial = { ...level, targets: picks.map(({ I0, ...t }) => t) };
    const share = solveShare(trial, start, { samples: 1500, seed: 5 });
    const [lo, hi] = recipe.share, mid = Math.sqrt(lo * hi);
    const score = share >= lo && share <= hi ? Math.abs(Math.log(share / mid)) : 10 + Math.abs(Math.log((share + 1e-5) / mid));
    if (!best || score < best.score) best = { score, share, targets: trial.targets };
    if (score < 0.15) break;
  }
  if (!best) throw new Error(`${recipe.id}: no target set found (buds ${buds.length}, hollows ${hollows.length} candidates)`);
  level.targets = best.targets;
  return level;
}

function distSeg(x, y, [x1, y1, x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1, t = Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}

function report(book) {
  console.log('level                 lights  imgs  buds  hollows  share    bot steps  start ok  answer ok  problems');
  for (const ch of book.chapters) for (const lv of ch.levels) {
    const s0 = startState(lv), a = answerState(lv);
    const share = solveShare(lv, s0, { samples: 6000 });
    const bot = solveAny(lv, s0, { tries: 8 });
    const r0 = evaluate(lv, s0).filter(r => r.ok).length, ra = evaluate(lv, a).every(r => r.ok);
    console.log(`${lv.id.padEnd(22)}${String(lv.sources.length).padEnd(8)}${String(emitters(lv, s0).length - lv.sources.length).padEnd(6)}${String(lv.targets.filter(t => t.want === 'bright').length).padEnd(6)}${String(lv.targets.filter(t => t.want === 'still').length).padEnd(9)}${(share * 100).toFixed(2).padStart(6)}%  ${bot.solved ? String(bot.steps).padStart(9) : '   FAILED'}  ${`${r0}/${lv.targets.length}`.padEnd(9)} ${String(ra).padEnd(10)} ${levelProblems(lv).join('; ') || '-'}`);
  }
}

if (process.argv.includes('--check')) report(JSON.parse(readFileSync(OUT, 'utf8')));
else {
  const book = {
    _doc: 'Phaseglass levels. Units: the field is 9 wide and 16 tall, origin in the middle, y down. A light: x, y, move (fixed | free | rail [x1, y1, x2, y2]), flips (may be tapped to turn its ripples inside out). A target wants "bright" (a bud) or "still" (a hollow). answer = one known solution per light (null = stays). Made by tools/make-levels.mjs; hand edits are fine (tests/levels.test.mjs checks this file).',
    chapters: CHAPTERS.map(ch => ({ id: ch.id, name: ch.name, line: ch.line, levels: ch.recipes.map(r => build(r)) })),
    later: [
      { id: 'looking-glasses', name: 'Looking Glasses', line: 'Two mirrors make a ring of lights.' },
      { id: 'colours', name: 'Colours', line: 'Red water only meets red water.' },
      { id: 'drift', name: 'Drift', line: 'Lights that will not hold still.' },
    ],
  };
  writeFileSync(OUT, JSON.stringify(book, null, 1).replace(/\{\s+"x": ([-\d.]+),\s+"y": ([-\d.]+),\s+"want": "(\w+)"\s+\}/g, '{ "x": $1, "y": $2, "want": "$3" }') + '\n');
  report(book);
}
