// Girderfall save: stars and least money spent per job, where the player was, and the settings — on this device
// (localStorage through shared/store.js). Cleaning is pure so the node test can round-trip every field.
import { makeStore } from '../../../shared/store.js';

export const SAVE_VERSION = 1;
export const SETTING_CHOICES = { sound: ['off', 'soft', 'full'], quality: ['auto', 'low', 'medium', 'high'], fps: [30, 60] };
export const defaultSettings = () => ({ sound: 'full', quality: 'auto', fps: 60, shake: true, replay: true });
export const blankSave = () => ({ v: SAVE_VERSION, jobs: {}, last: null, sandbox: null, helped: false, settings: defaultSettings() });

/** Anything read from storage -> a whole, valid save (unknown job ids are kept: a later build may know them). */
export function cleanSave(raw) {
  const out = blankSave();
  if (!raw || typeof raw !== 'object') return out;
  if (raw.jobs && typeof raw.jobs === 'object') for (const [id, r] of Object.entries(raw.jobs)) {
    if (!r || typeof r !== 'object') continue;
    const stars = Math.max(0, Math.min(3, Math.round(Number(r.stars) || 0)));
    if (stars > 0) out.jobs[id] = { stars, spent: Math.max(0, Math.round(Number(r.spent) || 0)), at: Number(r.at) || 0, tries: Math.max(1, Math.round(Number(r.tries) || 1)) };
  }
  if (typeof raw.last === 'string') out.last = raw.last;
  if (typeof raw.sandbox === 'string') out.sandbox = raw.sandbox;
  out.helped = !!raw.helped;
  const s = raw.settings || {};
  for (const [k, list] of Object.entries(SETTING_CHOICES)) if (list.includes(s[k])) out.settings[k] = s[k];
  for (const k of ['shake', 'replay']) if (typeof s[k] === 'boolean') out.settings[k] = s[k];
  return out;
}

/** Record a finished job: the most stars are kept, and the least spent for that many stars. */
export function markDone(save, id, { stars, spent, at = 0 }) {
  const old = save.jobs[id], row = { stars, spent: Math.round(spent), at: old?.at || at, tries: (old?.tries || 0) + 1 };
  if (old && (old.stars > stars || (old.stars === stars && old.spent <= row.spent))) { row.stars = old.stars; row.spent = old.spent; }
  save.jobs[id] = row;
  return save;
}

/** The jobs that can be played. Inside a chapter: its first job, and every job after one that has a star. A chapter
 *  opens when half the jobs of the chapter before it are done (so one hard job never shuts the rest of the game). */
export function openJobs(jobs, save) {
  const open = new Set(), ids = [...new Set(jobs.map(j => j.chapter || 'first'))];
  ids.forEach((c, k) => {
    const mine = jobs.filter(j => (j.chapter || 'first') === c), before = k ? jobs.filter(j => (j.chapter || 'first') === ids[k - 1]) : [];
    if (k && !(open.has(before[0].id) && before.filter(j => save.jobs[j.id]).length >= Math.ceil(before.length / 2))) return;
    mine.forEach((j, i) => { if (i === 0 || save.jobs[mine[i - 1].id]) open.add(j.id); });
  });
  return open;
}
/** Every chapter with its jobs, how many are done, its stars, and whether it is open. */
export function chapterState(jobs, save, chapters) {
  const open = openJobs(jobs, save);
  return chapters.map((c, k) => { const mine = jobs.filter(j => (j.chapter || 'first') === c.id), prev = k ? jobs.filter(j => (j.chapter || 'first') === chapters[k - 1].id) : []; return { ...c, index: k, jobs: mine, done: mine.filter(j => save.jobs[j.id]).length, stars: mine.reduce((n, j) => n + (save.jobs[j.id]?.stars || 0), 0), open: mine.length > 0 && open.has(mine[0].id), need: k ? Math.max(0, Math.ceil(prev.length / 2) - prev.filter(j => save.jobs[j.id]).length) : 0 }; });
}
export const nextJob = (jobs, save) => jobs.find(j => !save.jobs[j.id] && openJobs(jobs, save).has(j.id)) || jobs.find(j => j.id === save.last) || jobs[0];
export const totalStars = save => Object.values(save.jobs).reduce((n, r) => n + r.stars, 0);

export function createSaves({ store = makeStore('girderfall', SAVE_VERSION) } = {}) {
  return { load: () => cleanSave(store.get('save', null)), write: save => store.set('save', save), clear: () => { try { store.remove('save'); } catch { /* blocked storage */ } } };
}
