// Chimneylight save: stars and best score per village, the settings and whether the first lesson is done — on this
// device (localStorage through shared/store.js). Cleaning and recording are pure so the node test can check every field.
import { makeStore } from '../../../shared/store.js';

export const SAVE_VERSION = 1;
export const LEVELS = [0, 1, 2, 3];                                       // volume steps: Off, Low, Medium, Full
export const defaultSettings = () => ({ music: 2, sound: 3, mute: false, shake: true, aim: true });
export const blankSave = () => ({ v: SAVE_VERSION, villages: {}, last: null, lesson: false, ended: false, settings: defaultSettings() });

/** Anything read from storage → a whole, valid save (unknown village ids are kept: a later build may know them). */
export function cleanSave(raw) {
  const out = blankSave();
  if (!raw || typeof raw !== 'object') return out;
  if (raw.villages && typeof raw.villages === 'object') for (const [id, v] of Object.entries(raw.villages)) {
    if (!v || typeof v !== 'object') continue;
    out.villages[id] = { stars: Math.max(0, Math.min(3, Math.round(Number(v.stars) || 0))), score: Math.max(0, Math.round(Number(v.score) || 0)), plays: Math.max(0, Math.round(Number(v.plays) || 0)) };
  }
  if (typeof raw.last === 'string') out.last = raw.last;
  out.lesson = !!raw.lesson; out.ended = !!raw.ended;
  const s = raw.settings || {};
  for (const k of ['music', 'sound']) if (LEVELS.includes(s[k])) out.settings[k] = s[k];
  for (const k of ['mute', 'shake', 'aim']) if (typeof s[k] === 'boolean') out.settings[k] = s[k];
  return out;
}

/** Record a finished flight: the best stars and the best score are kept apart. Returns what was new. */
export function recordVillage(save, id, { stars = 0, score = 0 } = {}) {
  const old = save.villages[id] || { stars: 0, score: 0, plays: 0 };
  const row = { stars: Math.max(old.stars, stars), score: Math.max(old.score, Math.round(score)), plays: old.plays + 1 };
  save.villages[id] = row; save.last = id;
  return { newBest: score > old.score && old.plays > 0, moreStars: stars > old.stars, first: old.plays === 0 };
}

/** Villages open to fly: the first, and each one after a village with at least one star. */
export function openVillages(villages, save) {
  const open = new Set();
  villages.forEach((v, i) => { if (i === 0 || (save.villages[villages[i - 1].id]?.stars || 0) >= 1) open.add(v.id); });
  return open;
}
export const totalStars = save => Object.values(save.villages).reduce((a, v) => a + (v.stars || 0), 0);
export const totalScore = save => Object.values(save.villages).reduce((a, v) => a + (v.score || 0), 0);
/** The village Play goes to: the first open one not cleared yet, else the last one flown. */
export function nextVillage(villages, save) {
  const open = openVillages(villages, save);
  return villages.find(v => open.has(v.id) && !(save.villages[v.id]?.stars >= 1)) || villages.find(v => v.id === save.last) || villages[0];
}

export function createSaves({ store = makeStore('chimneylight', SAVE_VERSION) } = {}) {
  return {
    load: () => cleanSave(store.get('save', null)),
    write: save => store.set('save', save),
    clear: () => { try { store.remove('save'); } catch { /* blocked storage */ } },
  };
}
