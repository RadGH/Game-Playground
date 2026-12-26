// Tower City — the seeded piece queue and its situations. The same level and seed always give the same pieces in the
// same order, with the same storms, lulls, crane faults, heavy deliveries and no-build ledges at the same places: that
// is what makes a shared seed or the Daily challenge a fair race. Pure; uses only fmath's generator.
import { rng, seedOf } from './fmath.js';

/** -> { pieces: [kind, ...], situations: [{ kind, at, n, x? }] } */
export function makeQueue(level, book, seed) {
  const R = rng(seed ^ seedOf(level.id)), total = level.pieces || 40;
  const weights = { ...book.weights, ...(level.weights || {}) }, kinds = Object.keys(weights).filter(k => weights[k] > 0), sum = kinds.reduce((s, k) => s + weights[k], 0);
  const draw = () => { let r = R() * sum; for (const k of kinds) { r -= weights[k]; if (r < 0) return k; } return kinds[kinds.length - 1]; };
  const pieces = [];
  for (const k of level.first || []) pieces.push(k);
  // a little order: no awkward piece twice running, no more than 3 homes in a row, a core or a truss at least every 9
  let sinceFrame = 0;
  while (pieces.length < total) {
    let k = draw(), tries = 0;
    const last = pieces[pieces.length - 1], awk = id => ['lhome', 'cantilever', 'stepped'].includes(id);
    while (tries++ < 6 && ((awk(k) && awk(last)) || (pieces.length < 3 && awk(k)) || (k === last && pieces.slice(-2).every(x => x === k)))) k = draw();
    if (k === 'core' || k === 'truss' || k === 'outrigger') sinceFrame = 0; else if (++sinceFrame > 9) { k = R() < 0.6 ? 'core' : 'truss'; sinceFrame = 0; }
    pieces.push(k);
  }
  const situations = [], kindsS = level.situations || [], every = level.situationEvery || [6, 9];
  let at = every[0] + R.int(every[1] - every[0] + 1), last = '';
  while (at < total - 2 && kindsS.length) {
    let kind = R.pick(kindsS); if (kind === last) kind = R.pick(kindsS);
    const def = book.situations[kind], n = def.pieces || 1, s = { kind, at, n };
    if (kind === 'heavy') pieces[at] = 'plinth';
    if (kind === 'ledge') s.x = (level.crane?.x || 0) + (R() - 0.5) * 10;
    situations.push(s); last = kind;
    at += n + every[0] + R.int(every[1] - every[0] + 1);
  }
  return { pieces, situations };
}

/** Leaderboard ids carry the rules' round: R1 widened every level, so its runs go on fresh boards ("r1-plain-sunny42",
 *  "r1-daily-20261227"); the server takes only this round's ids. */
export const BOARD_ROUND = 'r1';
export const boardId = (...parts) => `${BOARD_ROUND}-${parts.join('-')}`;

/** Today's challenge in UTC: { date: 'YYYYMMDD', level (id), seed } — the same for everyone on that day. */
export function dailyOf(book, now = new Date()) {
  const d = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}`;
  const s = seedOf(`daily-${d}`), level = book.levels[s % book.levels.length].id;
  return { date: d, level, seed: s, key: boardId('daily', d) };
}
/** A typed seed -> the words kept (lower case letters and numbers, up to 12) and its number. */
export function cleanSeed(text) {
  const key = String(text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
  return key ? { key, seed: seedOf(`seed-${key}`) } : null;
}
