// Shared helpers for the node tests: the data (loaded once), a bare cell world on flat ground,
// a quiet sandbox session, and small counting utilities. Not a test file itself.
import { loadData } from './load.mjs';
import { prepareData, createSession } from '../js/game/session.js';
import { createSim } from '../js/sim/index.js';
import { setCell, setGround } from '../js/sim/world.js';

let cached = null;
/** The parsed + compiled data, shared by every test (treat as read-only). */
export function data() {
  if (!cached) cached = prepareData(loadData());
  return cached;
}
/** A fresh deep copy of the raw JSON (for moving a knob without touching the shared one). */
export function rawCopy() { return structuredClone(loadData()); }

/**
 * A bare sim (cells, particles, weather — no creatures) on flat ground.
 * Calm, locked wind and frozen clock unless asked otherwise.
 */
export function flatSim({ W = 64, H = 64, ground = 'dirt', height = 50, seed = 3, wind = [0, 0, 0], d = data() } = {}) {
  const sim = createSim(d, { W, H, seed });
  const w = sim.world, ID = sim.M.id;
  w.ground.fill(ID[ground]);
  w.height.fill(height);
  w.wind.x = wind[0]; w.wind.y = wind[1]; w.wind.strength = wind[2];
  w.windLocked = true;
  w.freezeTime = true;
  w.clock = 0.5;
  w.wakeAll();
  return sim;
}

/** A sandbox session on the blank flat field: no villages, herds or fish unless added. */
export function blankSession(extra = {}) {
  const s = createSession(data(), { mode: 'sandbox', recipe: 'blank', seed: 11, W: 96, H: 96, fish: false, everything: true, endlessMana: true, ...extra });
  const w = s.sim.world;
  // a clean meadow: clear the scattered tufts so tests control what is where
  for (let i = 0; i < w.N; i++) { w.mat[i] = 0; w.life[i] = 0; w.flag[i] = 0; }
  w.windLocked = true; w.wind.strength = 0;
  w.freezeTime = true; w.clock = 0.5;
  w.wakeAll();
  return s;
}

export function steps(o, n) { for (let k = 0; k < n; k++) o.step(); }

export function put(w, x, y, matId, amount) { setCell(w, y * w.W + x, w.M.id[matId], amount); }
export function floor(w, x, y, matId) { setGround(w, y * w.W + x, w.M.id[matId]); }
export function at(w, x, y) { return w.M.list[w.mat[y * w.W + x]].id; }

/** Count cells of a material (optionally in a rectangle x0..x1, y0..y1 inclusive). */
export function count(w, matId, rect) {
  const m = w.M.id[matId];
  const [x0, y0, x1, y1] = rect || [0, 0, w.W - 1, w.H - 1];
  let n = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (w.mat[y * w.W + x] === m) n++;
  return n;
}
/** Sum of a liquid's amount over the map. */
export function liquidTotal(w, matId) {
  const m = w.M.id[matId];
  let t = 0;
  for (let i = 0; i < w.N; i++) if (w.mat[i] === m) t += w.life[i];
  return t;
}
/** Cells burning (BURN flag) in a rectangle. */
export function burningIn(w, [x0, y0, x1, y1]) {
  let n = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (w.flag[y * w.W + x] & 1) n++;
  return n;
}
/** A cheap fingerprint of the world, to tell whether anything changed. */
export function fingerprint(w) {
  let h = 2166136261;
  for (const k of ['mat', 'ground', 'height', 'flag', 'temp']) {
    const a = w[k];
    for (let i = 0; i < a.length; i++) { h ^= a[i]; h = Math.imul(h, 16777619); }
  }
  return h >>> 0;
}
export function alive(s, sp) { return s.sim.creatures.list.filter(c => c.alive && c.sp.id === sp); }
