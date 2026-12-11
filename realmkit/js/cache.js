// Realm Kit — made realms kept in the browser (IndexedDB), so opening the same realm again skips the making
// (W1b, lead 2026-12-10: "load is ~24 s on desktop"). Keyed by the generator's version + the brief + the seed: the
// same key always holds the same bytes (a realm is fully decided by them). The newest few are kept (each is ~40 MB at
// 2048², ~12 MB at 1024²). Everything here may fail (private windows, storage off, quota): it then just misses.
//
//   const c = realmCache()
//   await c.get(key) → { json, buffers } | null      await c.put(key, data)      realmKey(brief, seed) → string
import { GEN_VERSION } from './realm.js';

const DB = 'realmkit', STORE = 'realms', META = 'used', KEEP = 3;

export const realmKey = (brief, seed) => `${GEN_VERSION}|${seed}|${JSON.stringify(Object.keys(brief).sort().map(k => [k, brief[k]]))}`;

export function realmCache() {
  let dbp = null;
  const open = () => (dbp ||= new Promise((res, rej) => {
    const rq = indexedDB.open(DB, 1);
    rq.onupgradeneeded = () => { const db = rq.result; for (const s of [STORE, META]) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s); };
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
  }));
  /** One transaction over both stores; f(realms, used) returns a request (its result is the answer) or nothing. */
  const tx = async (mode, f) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction([STORE, META], mode), rq = f(t.objectStore(STORE), t.objectStore(META));
      t.oncomplete = () => res(rq ? rq.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  };
  return {
    async get(key) {
      try {
        const data = await tx('readonly', st => st.get(key));
        if (data) tx('readwrite', (st, mt) => { mt.put(Date.now(), key); }).catch(() => {});
        return data || null;
      } catch { return null; }
    },
    async put(key, data) {
      try {
        await tx('readwrite', (st, mt) => { st.put(data, key); mt.put(Date.now(), key); });
        // keep the newest few (by last use)
        const keys = await tx('readonly', (st, mt) => mt.getAllKeys()), times = await tx('readonly', (st, mt) => mt.getAll());
        const old = keys.map((k, i) => [k, times[i]]).sort((a, b) => b[1] - a[1]).slice(KEEP);
        if (old.length) await tx('readwrite', (st, mt) => { for (const [k] of old) { st.delete(k); mt.delete(k); } });
        return true;
      } catch { return false; }
    },
  };
}
