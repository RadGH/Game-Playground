// Frame lines and set bonuses (round 7 — owner: "more mech types to get … each faction to have multiple mechs, not just
// one frame"). Every head, core, arms, legs and booster belongs to a frame LINE (`line` in mechkit/data/parts.json); a
// line is one of a maker's mechs. Wearing 3 or more parts of one line gives that line's set bonus — something that
// changes how the frame plays, not a small number. Lines without a bonus here just don't have one yet.
// fx = chips.js applyFx keys (mul / add / res / weapon / rule / wmod). Pure: the co-op server agrees.
import { applyFx } from './chips.js';

export const SET_PARTS = ['head', 'core', 'arms', 'legs', 'booster'];
export const SET_NEED = 3;

/** line id → { name, maker, bonus text, fx }. Filled from mechkit/data/lines.json's ideas (round 7). */
export const SETS = {};

const lineOf = p => p?.line || null;

/** Which line each set slot belongs to, and how many of each line are worn. */
export function linesWorn(build, P) {
  const count = {};
  for (const s of SET_PARTS) { const it = build[s]; const p = P[typeof it === 'string' ? it : it?.id]; const l = lineOf(p); if (l) count[l] = (count[l] || 0) + 1; }
  return count;
}

/** The set bonuses a build has switched on: [{ line, name, text, worn }]. */
export function activeSets(build, P) {
  return Object.entries(linesWorn(build, P)).filter(([l, n]) => n >= SET_NEED && SETS[l]).map(([l, n]) => ({ line: l, worn: n, ...SETS[l] }));
}

/** Fold the active set bonuses into a build's stats. */
export function applySets(st, build, P) {
  for (const s of activeSets(build, P)) applyFx(st, s.fx || {});
  return st;
}
