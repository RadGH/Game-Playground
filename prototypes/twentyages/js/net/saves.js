// The solo match kept in this browser (one place; a new match replaces it only once it is a minute old).
const open = () => new Promise((ok, no) => { const r = indexedDB.open('twentyages', 1); r.onupgradeneeded = () => r.result.createObjectStore('saves'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, f) => { const db = await open(); try { return await new Promise((ok, no) => { const t = db.transaction('saves', mode), q = f(t.objectStore('saves')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } };
export const putSave = s => run('readwrite', o => o.put(s, 'solo')), getSave = () => run('readonly', o => o.get('solo')), dropSave = () => run('readwrite', o => o.delete('solo'));
export async function saveNote() { try { const s = await getSave(); return s ? { ...s.about, time: s.time, at: s.at } : null; } catch { return null; } }
