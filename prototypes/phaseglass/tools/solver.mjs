// Phaseglass bot: solves a level the way a player does — small moves of one light at a time, keeping the ones that
// help. Pure and seeded. The tests use it to prove every level can be finished from its start; the level tool uses
// `solveShare` to say how hard a level is; the hint on the page shows the answer listed in the level file.
import { shortfallOver, clampSource, canMove, canFlip, canTune, canHue, canTap, FIELD, DEFAULT_RULES } from '../js/rules/field.js';

/**
 * How far a state is from solved (0 = solved). Where the water beats (chapter 3), "solved" means: wait, and every
 * target will be content together for long enough somewhere in the beat (rules/field.js shortfallOver).
 */
export const need = (level, state, rules = DEFAULT_RULES, opts) => shortfallOver(level, state, rules, opts).err;

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

const copy = s => ({ t: 0, sources: s.sources.map(x => ({ ...x })) });

/** A random legal state: every movable light somewhere it may be, every flippable light either way. */
export function randomState(level, state, rand) {
  const s = copy(state);
  level.sources.forEach((def, i) => {
    if (canMove(def)) {
      const [x, y] = clampSource(def, FIELD.minX + rand() * (FIELD.maxX - FIELD.minX), FIELD.minY + rand() * (FIELD.maxY - FIELD.minY), level.mirrors);
      s.sources[i].x = x; s.sources[i].y = y;
    }
    if (canFlip(def)) s.sources[i].flip = rand() < 0.5;
    if (canTune(def)) s.sources[i].pitch = def.tunes[Math.floor(rand() * def.tunes.length)];
    if (canHue(def)) s.sources[i].tone = def.hues[Math.floor(rand() * def.hues.length)];
  });
  return s;
}

/**
 * Hill climb from `from`: → { state, steps, solved }. Only moves that never make things worse are kept, in steps a
 * thumb could make (≤ `reach` units), so a win here is a path a player can follow.
 */
export function solve(level, from, { seed = 1, maxSteps = 6000, reach = 1.2, rules = DEFAULT_RULES } = {}) {
  const rand = rng(seed);
  let cur = copy(from), err = need(level, cur, rules), steps = 0;
  const movers = level.sources.map((d, i) => canMove(d) ? i : -1).filter(i => i >= 0);
  const flippers = level.sources.map((d, i) => canTap(d) ? i : -1).filter(i => i >= 0);       // lights a tap changes
  while (err > 0 && steps < maxSteps) {
    steps++;
    const next = copy(cur);
    if (flippers.length && (rand() < 0.06 || !movers.length)) {
      const i = flippers[Math.floor(rand() * flippers.length)], def = level.sources[i];
      if (canTune(def)) next.sources[i].pitch = def.tunes[(def.tunes.indexOf(next.sources[i].pitch) + 1) % def.tunes.length];
      else if (canHue(def)) next.sources[i].tone = def.hues[(def.hues.indexOf(next.sources[i].tone) + 1) % def.hues.length];
      else next.sources[i].flip = !next.sources[i].flip;
    } else if (movers.length) {
      const i = movers[Math.floor(rand() * movers.length)], def = level.sources[i];
      const u = rand(), r = reach * (u < 0.5 ? 0.15 : u < 0.85 ? 1 : 3.5) * rand(), a = rand() * Math.PI * 2;      // mostly small moves, sometimes a long slide
      const [x, y] = clampSource(def, next.sources[i].x + Math.cos(a) * r, next.sources[i].y + Math.sin(a) * r, level.mirrors);
      next.sources[i].x = x; next.sources[i].y = y;
    } else break;
    const e = need(level, next, rules);
    if (e <= err) { cur = next; err = e; }
  }
  return { state: cur, steps, solved: err === 0 };
}

/** Tries a few seeds; → the first win, or the best failure. */
export function solveAny(level, from, { tries = 6, seed = 1, ...opts } = {}) {
  let best = null;
  for (let k = 0; k < tries; k++) {
    const r = solve(level, from, { ...opts, seed: seed + k * 7919 });
    if (r.solved) return r;
    if (!best) best = r;
  }
  return best;
}

/** The share of all legal states that are solved (1 = any spot works, 0.01 = one spot in a hundred). */
export function solveShare(level, from, { samples = 4000, seed = 7, rules = DEFAULT_RULES } = {}) {
  const rand = rng(seed);
  let hit = 0;
  for (let k = 0; k < samples; k++) if (need(level, randomState(level, from, rand), rules) === 0) hit++;
  return hit / samples;
}
