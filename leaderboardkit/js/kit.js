// Leaderboard Kit — the part with no screen: a game's leaderboard with joining (opt-in) on top of shared/rgs-board.js.
// Read leaderboardkit/README.md.
//
//   import { createLeaderboard } from '../../leaderboardkit/js/kit.js';
//   const lb = createLeaderboard({ game: 'dighaul', gameName: 'Dig and Haul', legacy: () => false });
//   const r = await lb.submit('crown', { score: {...}, version });   // the same answers as rgs-board's submit, plus
//        { held: true, ask }   not joined: kept on this device (ask = the prompt should ask now; attachUi asks by itself)
//   await lb.join() · lb.decline() · lb.leave() · await lb.forget() · lb.joined · lb.state · lb.onChange(fn)
//
// Nothing is sent and no name goes public until the player joins (lb.joined). Until then every finished run is kept on
// the device (one per board, the better one; up to `maxPending` boards) and goes up when they join. Viewing the boards
// never needs joining. `legacy()` (true, or a promise of true) marks a player from before the kit who had already put
// runs up as joined, so nobody who was on a board is asked again or taken off it.
import { createBoard } from '../../shared/rgs-board.js';
import { createConsent } from './consent.js';

export const KIT_PENDING = 40;

export function createLeaderboard({ game, gameName = game, api = undefined, storage = null, legacy = null, maxPending = KIT_PENDING, better = null, autoFlush = true, keyPrefix = '' } = {}) {
  const consent = createConsent({ game, storage, prefix: keyPrefix });
  const board = createBoard({ game, ...(api ? { api } : {}), hold: () => !consent.joined, maxPending, better, autoFlush, keyPrefix });
  const listeners = new Set();
  const emit = () => { for (const fn of listeners) { try { fn(lb); } catch (e) { console.error(e); } } };
  const ready = (async () => {
    if (consent.state !== 'unset' || !legacy) return;
    let was = false; try { was = !!(await legacy({ board, name: board.name, user: board.user })); } catch { was = false; }
    if (was && consent.state === 'unset') { consent.set('joined', { from: 'before' }); emit(); }
  })();

  const lb = {
    game, gameName, board, consent, ready,
    /** The screens (attachUi) put themselves here: { ask(), askName({ why, now }), toast(text) }. */
    ui: null,
    get joined() { return consent.joined; },
    get state() { return consent.state; },
    get name() { return board.name; },
    pending: () => board.pending(),
    user: () => board.user(),
    list: (id, o) => board.list(id, o),
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Should the corner prompt ask now? Only when never answered and never shown. */
    shouldAsk: () => consent.state === 'unset' && !consent.asked,
    markAsked() { consent.markAsked(); },

    /** Send a finished run (kept on the device until the player joins). A joined player with no name and not signed in
     *  is asked for one (ui.askName) and the run is sent again. */
    async submit(boardId, run) {
      await ready;
      let r = await board.submit(boardId, run);
      if (r.held) {
        r.ask = lb.shouldAsk();
        if (r.ask && lb.ui?.ask) lb.ui.ask();
        return r;
      }
      if (r.needName && lb.ui?.askName) {
        const n = await lb.ui.askName({ now: board.name, why: r.reason === 'none' ? 'Pick the name the leaderboard shows next to your runs (3 to 20 letters or numbers, kept on this device).' : r.message });
        if (n) r = await board.submit(boardId, run); else r = { ...r, kept: true };
      }
      return r;
    },

    /** Join: from now on runs go up, and the ones kept on this device go now. A player who is not signed in and has no
     *  name yet picks one first (`name`, else ui.askName); no name = not joined. -> { ok, sent } | { ok: false, cancelled } */
    async join({ name = null, from = 'settings' } = {}) {
      await ready;
      const user = await board.user();
      if (!user && !board.name) {
        let n = name;
        if (n != null) { const c = await board.checkName(n); if (!c.ok) return { ok: false, reason: c.reason, message: c.message }; board.setName(c.name); n = c.name; }
        else if (lb.ui?.askName) n = await lb.ui.askName({ why: 'Pick the name the leaderboard shows next to your runs. 3 to 20 letters or numbers, kept on this device.' });
        if (!n) return { ok: false, cancelled: true };
      }
      consent.set('joined', { from }); emit();
      let sent = 0; try { sent = await board.flush(); } catch { sent = 0; }
      return { ok: true, sent, waiting: board.pending().length };
    },
    /** "Not now" in the prompt: nothing is sent; Join stays on the board and in Settings. */
    decline() { consent.set('declined', { from: 'prompt' }); emit(); },
    /** Leave: nothing more is sent (what is already on the boards stays until removed: forget()). */
    leave() { consent.set('left', { from: 'settings' }); emit(); },
    /** Remove my scores: this game's entries (or every game's) from the server and the runs waiting here; also leaves. */
    async forget({ everywhere = false } = {}) {
      const r = await board.forget({ everywhere });
      consent.set('left', { from: 'removed' }); emit();
      return r;
    },
    /** Change the public name (not signed in): the server's check, then kept. */
    async rename(n) { const c = await board.checkName(n); if (c.ok) { board.setName(c.name); emit(); if (consent.joined) board.flush().catch(() => 0); } return c; },
    /** After a sign-in: runs waiting go up under the account (when joined). */
    async signedIn() { emit(); if (consent.joined) { try { await board.flush(); } catch { /* later */ } } },
  };
  if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === consent.key) { consent.reload(); emit(); } });
  return lb;
}
