// Phaseglass — Open Water: the field with nothing to solve. Up to six lights to drag, glass to stand them in, a tap
// that turns, tunes or colours them, any chapter's water (in Drift's the lights circle by themselves), and the fold that makes a mandala of it. This file only
// builds the "level" such a setup is (plain data for js/play.js, like a level from data/levels.json); pure.
import { clampSource, MAX_EMITTERS } from './rules/field.js';

const UP = { x1: 0, y1: 8, x2: 0, y2: -8 };                       // (as tools/make-levels.mjs: a mirror pointing up the screen lights its right side)
const wedge = (ax, ay, half) => {
  const h = half * Math.PI / 180, L = 20;
  return [{ x1: ax - Math.sin(h) * L, y1: ay + Math.cos(h) * L, x2: ax, y2: ay, ray: 2 }, { x1: ax, y1: ay, x2: ax + Math.sin(h) * L, y2: ay + Math.cos(h) * L, ray: 1 }];
};
/** The kinds of glass, how they are named on the button, their mirrors, and how many lights fit (the picture sums 16 lights and images at most). */
export const GLASS = {
  none: { name: 'None', lights: 6, mirrors: () => [] },
  one: { name: 'One', lights: 6, mirrors: () => [{ ...UP, x1: -2.9, x2: -2.9 }] },
  corner: { name: 'Corner', lights: 4, mirrors: () => wedge(0, -1.4, 45) },
  six: { name: 'Sixfold', lights: 2, mirrors: () => wedge(0, -2.2, 30) },
  twelve: { name: 'Twelvefold', lights: 1, mirrors: () => wedge(0, -4.8, 15) },
  hall: { name: 'Hall', lights: 2, mirrors: () => [{ x1: -8, y1: -2.9, x2: 8, y2: -2.9 }, { x1: 8, y1: 2.9, x2: -8, y2: 2.9 }], depth: 3 },
};
export const TAPS = { turn: 'Turns', tune: 'Tunes', colour: 'Colours' };
export const FREE_MAX = 6;
const SPOTS = [[0, 3.2], [-2, -2.6], [2.2, 0.4], [-2.4, 1.6], [2, -4.2], [0.2, -0.8]];
const SPACING = { 'first-light': 2, 'looking-glasses': 2.6, 'slow-tides': 2.4, colours: 2.6, drift: 2.6 };
// In Drift's water every light circles by itself (R4): a circle each, by turns one way and the other, none in step
const ROUNDS = [[0.7, 12], [0.5, 16], [0.9, 20], [0.6, 12], [0.8, 16], [0.55, 20]];
export const freeDrift = i => ({ kind: 'orbit', r: ROUNDS[i % 6][0], period: ROUNDS[i % 6][1], dir: i % 2 ? -1 : 1, phase: (i * 0.17) % 1 });

export const blankFree = () => ({ n: 3, glass: 'none', tap: 'turn', mood: 'first-light', fold: false, lights: [] });

/** Anything (a saved setup, a setup after a button) → a whole, valid one. `moods` = the chapters whose water may be picked, `duo` = which of them have two colours. */
export function cleanFree(raw, moods = ['first-light'], duo = []) {
  const out = blankFree(), r = raw && typeof raw === 'object' ? raw : {};
  out.mood = moods.includes(r.mood) ? r.mood : moods[0] || 'first-light';
  out.glass = GLASS[r.glass] ? r.glass : 'none';
  out.n = Math.min(GLASS[out.glass].lights, Math.max(1, Math.round(Number(r.n) || 3)));
  out.tap = TAPS[r.tap] && (r.tap !== 'colour' || duo.includes(out.mood)) ? r.tap : 'turn';
  out.fold = !!r.fold;
  const two = duo.includes(out.mood);
  out.lights = (Array.isArray(r.lights) ? r.lights : []).slice(0, out.n).map(l => ({
    x: Number(l?.x) || 0, y: Number(l?.y) || 0, flip: !!l?.flip,
    pitch: [-1, 0, 1].includes(l?.pitch) ? l.pitch : 0, tone: two && l?.tone === 1 ? 1 : 0,
  }));
  while (out.lights.length < out.n) { const [x, y] = SPOTS[out.lights.length]; out.lights.push({ x, y, flip: false, pitch: 0, tone: two ? out.lights.length % 2 : 0 }); }
  return out;
}

/** The setup as a level for js/play.js: every light free, no targets. */
export function freeLevel(setup, { duo = false, drift = false } = {}) {
  const g = GLASS[setup.glass] || GLASS.none, mirrors = g.mirrors();
  const level = {
    id: 'open-water', name: 'Open Water', hint: '', chapter: setup.mood, chapterName: 'Open Water', no: 0, of: 0, free: true,
    wavelength: SPACING[setup.mood] || 2.4, targets: [], answer: [],
    sources: setup.lights.map((l, i) => {
      const dr = drift ? { drift: freeDrift(i) } : {};
      const [x, y] = clampSource({ move: 'free', ...dr }, l.x, l.y, mirrors);
      return { x, y, move: 'free', ...dr, flip: !!l.flip, pitch: l.pitch || 0, tone: duo ? l.tone || 0 : 0,
        ...(setup.tap === 'tune' ? { tunes: [0, 1, -1] } : setup.tap === 'colour' && duo ? { hues: [0, 1] } : { flips: true }) };
    }),
  };
  if (mirrors.length) level.mirrors = mirrors;
  if (g.depth) level.mirrorDepth = g.depth;
  if (duo) level.tones = [{ wavelength: 2.6 }, { wavelength: 1.9 }];
  return level;
}
/** How many lights and images a setup makes at most (never more than the picture can sum: the test checks every glass). */
export const freeCap = MAX_EMITTERS;
