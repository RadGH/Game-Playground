// Farhaul — where a world is kept in the browser (IndexedDB) and the Export / Import file (docs/haulroad.md §14.3).
// The sim's own save (js/sim/save.js, `farhaul-save` v1) is the body; the page adds what only it draws: the realm's
// felled-tree records (Tree Kit edits.toJSON(): which way each tree fell and what lies there), under `realm`. A save is
// still a plain sim save to the sim (it ignores the extra key), so the worker and the co-op server read the same file.
//
//   const store = createSaveStore()
//   await store.get() → record | null      await store.put(record)      await store.clear()
//   record = { text, treeEdits, describe, savedAt }                     text = the sim save (JSON string)
//   exportText(record) → the file's text (one JSON object)              readImport(text) → { text, treeEdits } (throws on junk)
//   downloadSave(record) · pickSaveFile() → Promise<string | null>      a file to the player's device, and back
// Everything may fail (private windows, storage off): get() then answers null, put() false.

const DB = 'farhaul', STORE = 'worlds', KEY = 'current';

export function exportText(record) {
  let body;
  try { body = JSON.parse(record.text); } catch { body = null; }
  if (!body) throw new Error('no save');
  body.realm = { treeEdits: record.treeEdits || null };
  return JSON.stringify(body);
}

export function readImport(text) {
  let o;
  try { o = JSON.parse(text); } catch { throw new Error('That file is not a Farhaul save.'); }
  if (!o || typeof o !== 'object' || o.format !== 'farhaul-save') throw new Error('That file is not a Farhaul save.');
  const treeEdits = o.realm?.treeEdits || null;
  return { text, treeEdits };
}

export function createSaveStore() {
  let dbp = null;
  const open = () => (dbp ||= new Promise((res, rej) => {
    const rq = indexedDB.open(DB, 1);
    rq.onupgradeneeded = () => { const db = rq.result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE); };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  }));
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(STORE, mode), s = t.objectStore(STORE), r = fn(s);
      t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  };
  let persistAsked = false;
  return {
    async get() { try { return (await tx('readonly', s => s.get(KEY))) || null; } catch { return null; } },
    async put(record) {
      if (!persistAsked) { persistAsked = true; try { await navigator.storage?.persist?.(); } catch { /* not offered */ } }
      try { await tx('readwrite', s => s.put(record, KEY)); return true; } catch { return false; }
    },
    async clear() { try { await tx('readwrite', s => s.delete(KEY)); return true; } catch { return false; } },
  };
}

export function downloadSave(record) {
  const blob = new Blob([exportText(record)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `farhaul-world-${record.describe?.seed ?? 'save'}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function pickSaveFile() {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json'; input.hidden = true;
    input.addEventListener('change', async () => { const f = input.files?.[0]; input.remove(); resolve(f ? await f.text() : null); });
    input.addEventListener('cancel', () => { input.remove(); resolve(null); });
    document.body.append(input); input.click();
  });
}
