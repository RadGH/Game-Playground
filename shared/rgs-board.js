// Online leaderboards on games.radgh.com (rgs-api /api/boards/*, migration 007), 2026-12-25, Girderfall first.
// Read shared/BOARDS.md. Signing in is optional: a signed-in player is shown with their account name and the verified
// mark (the server decides both from the session); anyone else plays under a name they type once on this device.
// Nothing here ever blocks a game: a run that can't be sent is kept on the device and sent later.
//
//   import { createBoard } from '../../shared/rgs-board.js';
//   const board = createBoard({ game: 'girderfall' });
//   await board.list('tower', { verified: false })   -> { entries: [{ rank, name, verified, score, detail, at, replay, hash, mine }], me, total, totalVerified }
//   await board.submit('tower', { score: { stars, spent }, hash, version, replay: Uint8Array | null })
//        -> { ok, improved, rank, entry } | { queued: true } | { needName: true, message } | { tooLong: true, ... }
//   board.name / board.setName(n) / await board.checkName(n)   the name typed on this device
//   await board.replay('tower', entryId)             -> Uint8Array (the game's packed bytes)
//   board.pending() / await board.flush()            runs waiting to be sent (flush also runs at start and when back online)
import { account } from './rgs-account.js';

const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch { return false; } },
};
const NAME_KEY = 'rgs.board.name', DEVICE_KEY = 'rgs.board.device';
export const MAX_PENDING = 8;

/** The rules the server checks first, so a typo is caught without asking it (the server's check is the real one). */
export function quickName(raw) {
  const name = String(raw ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim(), n = [...name].length;
  if (n < 3) return { ok: false, name, reason: 'too_short', message: 'A name needs at least 3 letters or numbers.' };
  if (n > 20) return { ok: false, name, reason: 'too_long', message: 'A name can be 20 characters at most.' };
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._'-]*$/u.test(name)) return { ok: false, name, reason: 'bad_chars', message: "Use letters, numbers, spaces and . _ ' - (starting with a letter or number)." };
  return { ok: true, name, reason: null, message: '' };
}
/** This browser's player id for boards: made once, kept. */
export function deviceId() {
  let id = ls.get(DEVICE_KEY);
  if (!/^d:[A-Za-z0-9_-]{16,40}$/.test(id || '')) {
    const b = new Uint8Array(18); (globalThis.crypto?.getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => { b[i] = Math.random() * 256; }));
    id = `d:${btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`; ls.set(DEVICE_KEY, id);
  }
  return id;
}
export function toBase64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }

export function createBoard({ game }) {
  const PEND = `rgs.board.${game}.pending`;
  const readPending = () => { try { const v = JSON.parse(ls.get(PEND) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const writePending = list => {
    list = list.slice(-MAX_PENDING);
    // (a full storage drops the oldest replays first: the score still goes up)
    for (let k = 0; k <= list.length; k++) { if (ls.set(PEND, list.length ? JSON.stringify(list) : null)) return; const r = list.find(p => p.replay); if (!r) break; r.replay = null; }
  };
  /** Keep a run to send later: one per board, the better one (the server keeps the best anyway). */
  const better = (a, b) => (a.score.stars ?? a.score.a ?? 0) > (b.score.stars ?? b.score.a ?? 0) || ((a.score.stars ?? a.score.a ?? 0) === (b.score.stars ?? b.score.a ?? 0) && (a.score.spent ?? a.score.b ?? 0) < (b.score.spent ?? b.score.b ?? 0));
  const keep = run => { const list = readPending(), i = list.findIndex(p => p.board === run.board); if (i < 0) list.push(run); else if (better(run, list[i])) list[i] = run; writePending(list); };
  const drop = board => writePending(readPending().filter(p => p.board !== board));
  const path = board => `/boards/${encodeURIComponent(game)}/${encodeURIComponent(board)}`;

  async function send(run) {
    const body = { player: deviceId(), name: B.name || undefined, score: run.score, hash: run.hash || undefined, version: run.version || undefined, replay: run.replay || undefined };
    try { return { ...(await account.request('POST', path(run.board), body)), sent: true }; }
    catch (e) {
      // (not_found = no such endpoint yet: an API older than the page; the run waits for it. no_board = no such job: dropped)
      if (e.code === 'network' || e.code === 'not_found' || e.status === 429 || e.status >= 500 || !e.status) return { queued: true, why: e.code };
      if (e.code === 'replay_too_big' && run.replay) { run.replay = null; run.tooLong = true; return send(run); }
      if (String(e.code).startsWith('name_')) return { needName: true, reason: e.code.slice(5), message: e.message };
      return { refused: true, code: e.code, message: e.message };
    }
  }
  const B = {
    game,
    get name() { return ls.get(NAME_KEY) || ''; },
    setName(n) { const c = quickName(n); if (c.ok) ls.set(NAME_KEY, c.name); return c; },
    /** The server's full check (rude words, impersonation, someone's account name); the quick rules when offline. */
    async checkName(n) {
      const c = quickName(n); if (!c.ok) return c;
      try { return await account.request('GET', `/boards/name?name=${encodeURIComponent(c.name)}`); } catch { return { ...c, offline: true }; }
    },
    /** Signed in? (the account's user, or null; never throws) */
    user: () => account.user().catch(() => null),
    async list(board, { verified = false } = {}) { return account.request('GET', `${path(board)}?player=${encodeURIComponent(deviceId())}${verified ? '&verified=1' : ''}`); },
    /** Send a run (replay: the game's packed bytes or null). Kept on the device when it can't go now. */
    async submit(board, { score, hash = null, version = null, replay = null }) {
      const run = { board, score, hash, version, replay: replay ? toBase64(replay) : null, at: Date.now() };
      const user = await B.user();
      if (!user && !B.name) { keep(run); return { needName: true, reason: 'none', message: 'Pick a name for the leaderboard.' }; }
      const r = await send(run);
      if (r.sent) { const left = readPending().find(p => p.board === board); if (left && !better(left, run)) drop(board); return { ...r, tooLong: !!run.tooLong }; }
      if (r.queued || r.needName) keep(run);
      return { ...r, tooLong: !!run.tooLong };
    },
    pending: () => readPending().map(p => ({ board: p.board, score: p.score, at: p.at })),
    /** Try every waiting run again; returns how many went up. */
    async flush() {
      if (B.flushing) return 0; B.flushing = true; let n = 0;
      try {
        const user = await B.user(); if (!user && !B.name) return 0;
        for (const run of readPending()) { const r = await send(run); if (r.sent || r.refused) { drop(run.board); if (r.sent) n++; } else if (r.queued) break; }
      } finally { B.flushing = false; }
      return n;
    },
    async replay(board, id) {
      let res; try { res = await fetch(`${account.api}${path(board)}/replay/${encodeURIComponent(id)}`, { credentials: 'include' }); } catch { throw Object.assign(new Error("Couldn't reach the game server. Check your connection and try again."), { code: 'network' }); }
      if (!res.ok) throw Object.assign(new Error(res.status === 404 ? 'That replay is not there any more.' : 'The replay could not be loaded.'), { code: `http_${res.status}`, status: res.status });
      return new Uint8Array(await res.arrayBuffer());
    },
  };
  if (typeof window !== 'undefined') { window.addEventListener('online', () => { B.flush(); }); setTimeout(() => { B.flush(); }, 4000); }
  return B;
}
