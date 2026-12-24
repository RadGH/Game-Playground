// Phaseglass save: what is solved, where the player was, which chapters they have walked into, and the settings — on this device (localStorage through
// shared/store.js). The cleaning and merging are pure so the node test can round-trip every field.
import { makeStore } from '../../../shared/store.js';

export const SAVE_VERSION = 1;
export const SETTING_CHOICES = {
  sound: ['off', 'soft', 'full'],
  visuals: ['calm', 'vivid', 'wild'],
  quality: ['auto', 'low', 'medium', 'high'],
  fps: [30, 60],
};
export const defaultSettings = ({ reducedMotion = false } = {}) => ({ sound: 'full', visuals: reducedMotion ? 'calm' : 'vivid', motion: !!reducedMotion, quality: 'auto', fps: 60, buzz: true });

export const blankSave = (env = {}) => ({ v: SAVE_VERSION, solved: {}, last: null, seen: {}, settings: defaultSettings(env), warned: false, free: null });

/** Anything read from storage → a whole, valid save (unknown level ids are kept: a later build may know them). */
export function cleanSave(raw, env = {}) {
  const out = blankSave(env);
  if (!raw || typeof raw !== 'object') return out;
  if (raw.solved && typeof raw.solved === 'object') for (const [id, r] of Object.entries(raw.solved)) {
    if (!r || typeof r !== 'object') continue;
    out.solved[id] = { at: Number(r.at) || 0, moves: Math.max(0, Math.round(Number(r.moves) || 0)), seconds: Math.max(0, Math.round(Number(r.seconds) || 0)) };
  }
  if (typeof raw.last === 'string') out.last = raw.last;
  if (raw.seen && typeof raw.seen === 'object') for (const [id, v] of Object.entries(raw.seen)) if (v) out.seen[id] = true;      // chapters walked into (their passage has played)
  out.warned = !!raw.warned;
  if (raw.free && typeof raw.free === 'object') { try { out.free = JSON.parse(JSON.stringify(raw.free)); } catch { /* not plain data */ } }      // the last Open Water setup (js/free.js cleanFree checks it when it is used)
  const s = raw.settings || {};
  for (const [k, list] of Object.entries(SETTING_CHOICES)) if (list.includes(s[k])) out.settings[k] = s[k];
  if (typeof s.motion === 'boolean') out.settings.motion = s.motion;
  if (typeof s.buzz === 'boolean') out.settings.buzz = s.buzz;
  return out;
}

/** Record a solve; the best (fewest moves, then fastest) is kept, the first solve's time stays. */
export function markSolved(save, id, { moves = 0, seconds = 0, at = 0 } = {}) {
  const old = save.solved[id];
  const row = { at: old?.at || at, moves: Math.round(moves), seconds: Math.round(seconds) };
  if (old && (old.moves < row.moves || (old.moves === row.moves && old.seconds <= row.seconds))) { row.moves = old.moves; row.seconds = old.seconds; }
  save.solved[id] = row;
  return save;
}

export function createSaves({ store = makeStore('phaseglass', SAVE_VERSION), env = {} } = {}) {
  return {
    load: () => cleanSave(store.get('save', null), env),
    write: save => store.set('save', save),
    clear: () => { try { store.remove('save'); } catch { /* blocked storage */ } },
  };
}
