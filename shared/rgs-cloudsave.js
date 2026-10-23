// Cloud saves for a browser-only game (2026-10-23, owner: "use my TV account for the other games - same password,
// different saves"). A game that keeps its saves in localStorage names those keys; while the player is signed in to
// games.radgh.com (shared/rgs-account.js) they are copied to the account (rgs-api table playground.saves, one row per
// game + slot) and brought back on another device. Signed out, nothing happens — the game is exactly as before.
//
//   import { cloudSave } from '../../shared/rgs-cloudsave.js';
//   const cloud = cloudSave({ game: 'farhold', keys: { saves: 'farhold.saves.v1', last: 'farhold.lastSave' },
//                             onRestore: () => location.reload() });
//   cloud.status()         { on, signedIn, state: 'off'|'idle'|'saving'|'saved'|'error', at, message }
//   cloud.onStatus(fn)     called whenever status() changes
//   await cloud.sync()     compare + upload or download now (also runs at sign-in, every minute and when the tab hides)
//   cloud.saveSoon()       the game just saved: upload within a few seconds
//
// Which copy wins: each browser remembers the cloud copy it last matched (time + a fingerprint of the values).
//   - nothing in the cloud yet               -> upload this browser's saves
//   - only the cloud changed since last time -> download (onRestore runs, so the game can re-read its saves)
//   - only this browser changed              -> upload
//   - both changed, or first time on a device that already has its own saves -> ask (onConflict, default a confirm())
import { account } from './rgs-account.js';

const MINUTE = 60_000;
const fp = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36) + ':' + s.length; };
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch { return false; } },
};
const when = iso => { try { return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch { return iso; } };

export function cloudSave({ game, keys, onRestore = () => location.reload(), onConflict = null, device = navigator.userAgent.slice(0, 60) }) {
  if (!/^[a-z0-9-]{1,32}$/.test(game)) throw new Error('cloudSave: bad game id');
  const slots = Object.entries(keys);                        // [[slot, localStorage key], …]
  let uid = null;                                            // what this browser last matched is kept per account
  const SYNC = () => `rgs.cloud.${game}.${uid}`;
  const st = { on: true, signedIn: false, state: 'off', at: null, message: '' };
  const subs = new Set();
  const set = patch => { Object.assign(st, patch); for (const f of subs) try { f({ ...st }); } catch {} };
  let busy = null, soon = null;

  const localValues = () => Object.fromEntries(slots.map(([slot, k]) => [slot, ls.get(k)]));
  const localFp = () => fp(JSON.stringify(slots.map(([slot]) => localValues()[slot])));
  const hasLocal = () => slots.some(([, k]) => ls.get(k) != null);
  const synced = () => { try { return JSON.parse(ls.get(SYNC()) || 'null'); } catch { return null; } };
  const db = body => account.request('POST', '/db/playground', { table: 'saves', ...body });

  async function cloudRows() {
    const r = await db({ op: 'select', columns: 'slot, state, updated_at, device', filters: [['game', 'eq', game]] });
    if (r.error) throw Object.assign(new Error(r.error.message || 'Cloud saves are not answering'), { code: r.error.code });
    return r.data || [];
  }
  async function upload() {
    set({ state: 'saving', message: 'Saving to your account…' });
    const vals = localValues();
    const rows = slots.filter(([slot]) => vals[slot] != null).map(([slot]) => ({ game, slot, state: { v: vals[slot] }, device }));
    if (rows.length) {
      const r = await db({ op: 'upsert', rows, onConflict: 'user_id,game,slot', returning: true, columns: 'updated_at' });
      if (r.error) throw Object.assign(new Error(r.error.message || 'Could not save to your account'), { code: r.error.code });
    }
    for (const [slot] of slots) if (vals[slot] == null) await db({ op: 'delete', filters: [['game', 'eq', game], ['slot', 'eq', slot]] }).catch(() => {});
    const at = new Date().toISOString();
    ls.set(SYNC(), JSON.stringify({ at, fp: localFp() }));
    set({ state: 'saved', at, message: 'Saved to your account' });
  }
  function download(rows) {
    const by = Object.fromEntries(rows.map(r => [r.slot, r]));
    for (const [slot, k] of slots) ls.set(k, by[slot] ? by[slot].state?.v ?? null : null);
    const at = rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '');
    ls.set(SYNC(), JSON.stringify({ at, fp: localFp() }));
    set({ state: 'saved', at, message: 'Loaded the saves from your account' });
    try { onRestore(); } catch {}
  }
  async function ask(rows, latest) {
    const from = rows.find(r => r.updated_at === latest)?.device || 'another device';
    const q = { cloudAt: latest, cloudDevice: from, text: `Your account has saves from ${when(latest)} (${from}).\n\nOK = use your account's saves on this device.\nCancel = keep this device's saves and copy them to your account.` };
    const pick = onConflict ? await onConflict(q) : (window.confirm(q.text) ? 'cloud' : 'local');
    return pick === 'cloud' ? download(rows) : upload();
  }

  async function run() {
    const u = await account.user().catch(() => null);
    set({ signedIn: !!u }); uid = u ? u.id : null;
    if (!u) { set({ state: 'off', message: 'Sign in to keep your saves in your account' }); return; }
    const rows = await cloudRows();
    const latest = rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '');
    const last = synced(), nowFp = localFp();
    const localChanged = !last || last.fp !== nowFp, cloudChanged = !!latest && (!last || latest > last.at);
    if (!rows.length) return hasLocal() ? upload() : set({ state: 'idle', message: 'Nothing saved yet' });
    if (!last) return hasLocal() ? ask(rows, latest) : download(rows);     // first time on this device
    if (cloudChanged && !localChanged) return download(rows);
    if (localChanged && !cloudChanged) return upload();
    if (localChanged && cloudChanged) return ask(rows, latest);
    set({ state: 'saved', at: last.at, message: 'Your saves are in your account' });
  }
  function sync() {
    if (busy) return busy;
    busy = run().catch(e => set({ state: 'error', message: e.message || 'Cloud saves are not working right now' })).finally(() => { busy = null; });
    return busy;
  }
  function saveSoon() {
    if (!st.signedIn) return;
    clearTimeout(soon); soon = setTimeout(sync, 4000);
  }

  account.onChange(u => { set({ signedIn: !!u }); if (u) sync(); else { uid = null; set({ state: 'off', message: 'Sign in to keep your saves in your account' }); } });
  const tick = setInterval(() => { if (st.signedIn && uid && synced()?.fp !== localFp()) sync(); }, MINUTE);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && st.signedIn && uid && synced()?.fp !== localFp()) sync(); });
  sync();

  return {
    status: () => ({ ...st }),
    onStatus(fn) { subs.add(fn); fn({ ...st }); return () => subs.delete(fn); },
    sync, saveSoon,
    stop() { clearInterval(tick); clearTimeout(soon); },
  };
}
