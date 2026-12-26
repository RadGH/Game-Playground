// Tower City save: settings and this device's own best runs, in localStorage (try/catch: a private window still plays).
// Pure cleaning, so the node test can round-trip every field.
export const SAVE_KEY = 'towercity.save', SAVE_VERSION = 1;
export const SETTING_CHOICES = { sound: ['off', 'soft', 'full'], quality: ['auto', 'low', 'medium', 'high', 'custom'], fps: [30, 60, 120, 0], shake: [false, true], hints: [false, true] };
export const GFX_CHOICES = { base: ['low', 'medium', 'high'], shadows: ['off', 'sharp', 'soft'], glow: [false, true], grade: [false, true], aa: [false, true], particles: ['few', 'normal', 'many'], clouds: [false, true], fog: [false, true], distance: ['near', 'far'], scale: [0.5, 0.75, 1] };
export const defaultSettings = () => ({ sound: 'full', quality: 'auto', fps: 60, shake: true, hints: true, gfx: {}, frameTime: false });
export const blankSave = () => ({ v: SAVE_VERSION, best: {}, recent: [], last: { level: 'plain' }, helped: false, settings: defaultSettings() });
export const MEASURES = ['height', 'pop', 'score', 'damage'];
export const RECENT = 12;

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
/** A run kept on this device: the numbers the result card and the board show. */
export function cleanRun(r) {
  if (!r || typeof r !== 'object') return null;
  return { at: num(r.at), level: String(r.level || ''), board: r.board ? String(r.board) : null, seedKey: String(r.seedKey || ''), mode: ['daily', 'seed', 'free'].includes(r.mode) ? r.mode : 'free',
    height: Math.max(0, num(r.height)), pop: Math.max(0, Math.round(num(r.pop))), jobs: Math.max(0, Math.round(num(r.jobs))), beauty: Math.max(0, Math.round(num(r.beauty))), merges: Math.max(0, Math.round(num(r.merges))), damage: Math.max(0, Math.round(num(r.damage))), points: Math.max(0, Math.round(num(r.points))), reason: String(r.reason || 'done') };
}
/** Is run a better than b on this measure? (height / people / score: more; damage: less, then taller) */
export function betterOn(m, a, b) {
  if (!a) return false; if (!b) return true;
  if (m === 'height') return a.height > b.height || (a.height === b.height && a.damage < b.damage);
  if (m === 'pop') return a.pop > b.pop || (a.pop === b.pop && a.damage < b.damage);
  if (m === 'score') return a.points > b.points || (a.points === b.points && a.damage < b.damage);
  return a.damage < b.damage || (a.damage === b.damage && a.height > b.height);
}
/** Free play's own bests, per level (the R1 levels are wider than R0's: a fresh key, so old bests don't mix in). */
export const freeKey = level => `r1-free-${level}`;
/** Record a run: per board (or per level for free play) the best on each measure. -> measures it is a new best on. */
export function recordRun(save, run) {
  run = cleanRun(run); if (!run) return [];
  const key = run.board || freeKey(run.level), b = save.best[key] ||= {}, out = [];
  for (const m of MEASURES) if (betterOn(m, run, b[m])) { b[m] = run; out.push(m); }
  save.recent = [run, ...save.recent].slice(0, RECENT);
  return out;
}
export function cleanSave(raw) {
  const out = blankSave(); if (!raw || typeof raw !== 'object') return out;
  if (raw.best && typeof raw.best === 'object') for (const [k, b] of Object.entries(raw.best)) { if (!b || typeof b !== 'object') continue; const o = {}; for (const m of MEASURES) { const r = cleanRun(b[m]); if (r) o[m] = r; } out.best[k] = o; }
  if (Array.isArray(raw.recent)) out.recent = raw.recent.map(cleanRun).filter(Boolean).slice(0, RECENT);
  if (raw.last && typeof raw.last === 'object') { out.last = { level: String(raw.last.level || 'plain') }; if (raw.last.seed) out.last.seed = String(raw.last.seed); }
  out.helped = !!raw.helped;
  const s = raw.settings || {}, d = defaultSettings();
  for (const k of Object.keys(SETTING_CHOICES)) out.settings[k] = SETTING_CHOICES[k].includes(s[k]) ? s[k] : d[k];
  out.settings.frameTime = !!s.frameTime;
  if (s.gfx && typeof s.gfx === 'object') for (const k of Object.keys(GFX_CHOICES)) if (GFX_CHOICES[k].includes(s.gfx[k])) out.settings.gfx[k] = s.gfx[k];
  return out;
}
export function createSaves(store = globalThis.localStorage) {
  return {
    load() { try { return cleanSave(JSON.parse(store?.getItem(SAVE_KEY) || 'null')); } catch { return blankSave(); } },
    write(save) { try { store?.setItem(SAVE_KEY, JSON.stringify(save)); return true; } catch { return false; } },
  };
}
