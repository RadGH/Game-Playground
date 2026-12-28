// Online leaderboards on games.radgh.com (rgs-api /api/boards/*, migrations 007 + 008), 2026-12-25, Girderfall first.
// Since 008 (Girderfall R5): no replays; a best run per measure (Girderfall: score, money, time) and sum boards.
// Read shared/BOARDS.md. Signing in is optional: a signed-in player is shown with their account name and the verified
// mark (the server decides both from the session); anyone else plays under a name they type once on this device.
// Nothing here ever blocks a game: a run that can't be sent is kept on the device and sent later.
//
//   import { createBoard } from '../../shared/rgs-board.js';
//   const board = createBoard({ game: 'girderfall' });
//   await board.list('tower', { verified: false, by: 'score' })   -> { measure, entries: [{ rank, name, verified, score, detail, at, hash, mine }], me, above, total, totalVerified }
//   await board.submit('tower', { score: { stars, spent, points, time }, hash, version })
//        -> { ok, improved: { measure: bool }, ranks, of, above, rank, entry } | { queued: true } | { needName: true, message }
//   board.name / board.setName(n) / await board.checkName(n)   the name typed on this device
//   board.pending() / await board.flush()            runs waiting to be sent (flush also runs at start and when back online)
//   await board.forget({ everywhere })               remove this player's entries (this game, or every game) — 2026-12-28
//
// Options (2026-12-28, the Leaderboard Kit, leaderboardkit/README.md; every one optional, old callers unchanged):
//   hold: () => bool       while true nothing is sent: a run is kept on the device ({ held: true }) — the player has not
//                          joined the leaderboard yet; flush() sends them once it turns false
//   api: { request, user } the server (default: shared/rgs-account.js; the kit's review page passes a stand-in)
//   better(a, b)           which of two runs on one board to keep while waiting (default: points, stars, less money)
//   maxPending             how many boards' runs wait at most (default 8)
//   keyPrefix              put this device's keys (name, player id, waiting runs) under another name: a review page's
//                          practice board must not change the real name every game shares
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
export function deviceId(prefix = '') {
  const DEVICE = prefix + DEVICE_KEY;
  let id = ls.get(DEVICE);
  if (!/^d:[A-Za-z0-9_-]{16,40}$/.test(id || '')) {
    const b = new Uint8Array(18); (globalThis.crypto?.getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => { b[i] = Math.random() * 256; }));
    id = `d:${btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`; ls.set(DEVICE, id);
  }
  return id;
}

export function createBoard({ game, hold = null, api = account, better: betterRun = null, maxPending = MAX_PENDING, autoFlush = true, keyPrefix = '' }) {
  const PEND = `${keyPrefix}rgs.board.${game}.pending`, NAME = keyPrefix + NAME_KEY, device = () => deviceId(keyPrefix);
  const held = () => { try { return !!hold?.(); } catch { return true; } };
  const readPending = () => { try { const v = JSON.parse(ls.get(PEND) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const writePending = list => { list = list.slice(-maxPending); ls.set(PEND, list.length ? JSON.stringify(list) : null); };
  /** Keep a run to send later: one per board, the better one (more points; else more stars, then less money). */
  const key = s => [s.points ?? -1, s.stars ?? s.a ?? 0, -(s.spent ?? s.b ?? 0)];
  const better = (a, b) => { if (betterRun) return !!betterRun(a.score, b.score); const x = key(a.score), y = key(b.score); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
  const keep = run => { const list = readPending(), i = list.findIndex(p => p.board === run.board); if (i < 0) list.push(run); else if (better(run, list[i])) list[i] = run; writePending(list); };
  const drop = board => writePending(readPending().filter(p => p.board !== board));
  const path = board => `/boards/${encodeURIComponent(game)}/${encodeURIComponent(board)}`;

  async function send(run) {
    const body = { player: device(), name: B.name || undefined, score: run.score, hash: run.hash || undefined, version: run.version || undefined };
    try { return { ...(await api.request('POST', path(run.board), body)), sent: true }; }
    catch (e) {
      // (not_found = no such endpoint yet: an API older than the page; the run waits for it. no_board = no such job: dropped)
      if (e.code === 'network' || e.code === 'not_found' || e.status === 429 || e.status >= 500 || !e.status) return { queued: true, why: e.code };
      if (String(e.code).startsWith('name_')) return { needName: true, reason: e.code.slice(5), message: e.message };
      return { refused: true, code: e.code, message: e.message };
    }
  }
  const B = {
    game,
    get name() { return ls.get(NAME) || ''; },
    setName(n) { const c = quickName(n); if (c.ok) ls.set(NAME, c.name); return c; },
    /** The server's full check (rude words, impersonation, someone's account name); the quick rules when offline. */
    async checkName(n) {
      const c = quickName(n); if (!c.ok) return c;
      try { return await api.request('GET', `/boards/name?name=${encodeURIComponent(c.name)}`); } catch { return { ...c, offline: true }; }
    },
    /** Signed in? (the account's user, or null; never throws) */
    user: () => Promise.resolve().then(() => api.user()).catch(() => null),
    async list(board, { verified = false, by = 'score' } = {}) { return api.request('GET', `${path(board)}?by=${encodeURIComponent(by)}&player=${encodeURIComponent(device())}${verified ? '&verified=1' : ''}`); },
    /** Send a run. Kept on the device when it can't go now. */
    async submit(board, { score, hash = null, version = null }) {
      const run = { board, score, hash, version, at: Date.now() };
      if (held()) { keep(run); return { held: true }; }
      const user = await B.user();
      if (!user && !B.name) { keep(run); return { needName: true, reason: 'none', message: 'Pick a name for the leaderboard.' }; }
      const r = await send(run);
      if (r.sent) { const left = readPending().find(p => p.board === board); if (left && !better(left, run)) drop(board); return r; }
      if (r.queued || r.needName) keep(run);
      return r;
    },
    pending: () => readPending().map(p => ({ board: p.board, score: p.score, at: p.at })),
    /** Forget the runs waiting on this device (they never went up). */
    clearPending() { writePending([]); },
    /** Remove this player's entries from the server: this game's (default) or every game's. Signed in, the account's
     *  entries go too. Also forgets the runs waiting here. -> { ok, removed } (throws the account client's error). */
    async forget({ everywhere = false } = {}) {
      const r = await api.request('POST', '/boards/forget', { player: device(), ...(everywhere ? {} : { game }) });
      writePending([]); return r;
    },
    /** Try every waiting run again; returns how many went up. */
    async flush() {
      if (B.flushing) return 0; B.flushing = true; let n = 0;
      try {
        if (held()) return 0;
        const user = await B.user(); if (!user && !B.name) return 0;
        for (const run of readPending()) { const r = await send(run); if (r.sent || r.refused) { drop(run.board); if (r.sent) n++; } else if (r.queued) break; }
      } finally { B.flushing = false; }
      return n;
    },
  };
  if (autoFlush && typeof window !== 'undefined') { window.addEventListener('online', () => { B.flush(); }); setTimeout(() => { B.flush(); }, 4000); }
  return B;
}
