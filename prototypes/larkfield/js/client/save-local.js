// Larkfield — solo saves on this device (PLAN §2.23; Lead L6). IndexedDB holds the saves (they are ~100 KB each, too big
// for localStorage); localStorage keeps only a small index so the title screen can list farms at once. Two copies per
// farm: the DAY save (written at bed, before the summary shows) and the latest RESUME point (every
// `save.resumeEverySec` seconds of play and when the tab hides). Loading takes whichever is newer, so a resume point
// puts you back where you stood, same clock. The game writes `playedAt` (game-standards §3: the conflict kit reads it).
//
//   const store = createLocalSaves({ tune })
//   store.list() → [{ id, name, savedAt, playedAt, line, lines, badges }]   newest first (index only, sync)
//   store.last() → id | null                                                the farm Continue opens
//   await store.load(id) → { save, kind: 'day' | 'resume' } | null
//   await store.write(save, kind, extra?)                                  extra = { look } kept in the save's player
//   await store.rename(id, name) · await store.remove(id) · await store.download(id)
//   store.resumeEvery() → seconds between resume points
// Without IndexedDB (a private window on some browsers) saves fall back to memory for the session and say so once.
import { describe, when } from '../sim/save-summary.js';
import { tune as tuneOf } from '../sim/clock.js';

const DB = 'larkfield', STORE = 'saves', INDEX = 'larkfield.farms', LAST = 'larkfield.last';

function openDb() {
  return new Promise((ok, no) => {
    if (typeof indexedDB === 'undefined') { no(new Error('no IndexedDB')); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

/** The lines My farms shows for one save (describe() split on its dots, the play time last). Pure. */
export function farmLines(save, now = null) {
  const parts = describe(save).split(' · ');
  return [parts[0], parts.slice(1, 3).join(' · '), [parts[3], when(save, now)].filter(Boolean).join(' · ')].filter(Boolean);
}

/** The index row for one save (what the title lists without opening IndexedDB). Pure. */
export function indexRow(save, now = null) {
  return { id: save.id, name: save.name, savedAt: save.savedAt ?? null, playedAt: save.playedAt ?? null, line: describe(save), lines: farmLines(save, now), badges: ['device'] };
}

export function createLocalSaves({ data = null, storage = globalThis.localStorage, now = () => Date.now() } = {}) {
  let db = null, memory = null;
  const ready = openDb().then(d => { db = d; }).catch(() => { memory = new Map(); console.warn('[larkfield] IndexedDB is not available: farms are kept for this session only'); });
  const readIndex = () => { try { return JSON.parse(storage?.getItem(INDEX) || '[]'); } catch { return []; } };
  const writeIndex = rows => { try { storage?.setItem(INDEX, JSON.stringify(rows)); } catch { /* full or blocked: the saves themselves are in IndexedDB */ } };
  async function put(key, value) {
    await ready;
    if (memory) { memory.set(key, structuredClone(value)); return; }
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = () => no(tx.error); tx.onabort = () => no(tx.error); });
  }
  async function get(key) {
    await ready;
    if (memory) return memory.get(key) ?? null;
    return (await req(db.transaction(STORE).objectStore(STORE).get(key))) ?? null;
  }
  async function del(key) {
    await ready;
    if (memory) { memory.delete(key); return; }
    const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(key);
    await new Promise(ok => { tx.oncomplete = ok; tx.onerror = ok; });
  }
  const api = {
    ready,
    list() {
      const t = now();
      return readIndex().map(r => ({ ...r, lines: r.save ? farmLines(r.save, t) : r.lines })).sort((a, b) => (b.playedAt ?? 0) - (a.playedAt ?? 0));
    },
    last() { try { const id = storage?.getItem(LAST); return id && readIndex().some(r => r.id === id) ? id : (api.list()[0]?.id ?? null); } catch { return null; } },
    resumeEvery() { return tuneOf(data || {}, 'save.resumeEverySec', 60); },
    /** The newer of the day save and the resume point. */
    async load(id) {
      const [day, resume] = await Promise.all([get(`${id}:day`), get(`${id}:resume`)]);
      if (!day && !resume) return null;
      const pick = !day ? 'resume' : !resume ? 'day' : (resume.savedAt ?? 0) >= (day.savedAt ?? 0) && (resume.playMs ?? 0) >= (day.playMs ?? 0) ? 'resume' : 'day';
      try { storage?.setItem(LAST, id); } catch { /* blocked */ }
      return { save: pick === 'day' ? day : resume, kind: pick };
    },
    async write(save, kind = 'resume', { look = null } = {}) {
      if (!save?.id) return;
      const t = now();
      const s = { ...save, savedAt: t, playedAt: t };
      if (look) { s.players = { ...(s.players || {}) }; for (const [k, p] of Object.entries(s.players)) s.players[k] = { ...p, look: p.look || look }; }
      // a day save replaces the resume point too (the morning is the newest place to stand)
      await put(`${s.id}:${kind === 'day' ? 'day' : 'resume'}`, s);
      if (kind === 'day') await del(`${s.id}:resume`);
      const rows = readIndex().filter(r => r.id !== s.id);
      rows.unshift(indexRow(s, t));
      writeIndex(rows);
      try { storage?.setItem(LAST, s.id); } catch { /* blocked */ }
      return s;
    },
    async rename(id, name) {
      for (const k of ['day', 'resume']) { const s = await get(`${id}:${k}`); if (s) await put(`${id}:${k}`, { ...s, name }); }
      writeIndex(readIndex().map(r => (r.id === id ? { ...r, name } : r)));
    },
    async remove(id) {
      await del(`${id}:day`); await del(`${id}:resume`);
      writeIndex(readIndex().filter(r => r.id !== id));
    },
    /** A copy of the farm as a .json file (the same format co-op uploads; PLAN §2.23). */
    async download(id) {
      const got = await api.load(id); if (!got) return false;
      const blob = new Blob([JSON.stringify(got.save)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `${(got.save.name || 'farm').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.larkfield.json`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      return true;
    },
  };
  return api;
}
