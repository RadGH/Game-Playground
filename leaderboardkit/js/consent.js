// Leaderboard Kit — has this player joined the leaderboard of this game? (2026-12-28; owner: "a new feature where an out
// of the way popup asks if you want to enroll in leaderboard with an accept button to opt in. Otherwise you can still
// view the leaderboard or enable later in settings.")
//
// One answer per game and device, kept in localStorage under `rgs.board.<game>.join`:
//   unset     never answered: nothing is sent; the prompt may ask once
//   joined    runs go up under the player's name (Join in the prompt, the board or Settings; or a player from before
//             the kit, who had already put runs up: `from: 'before'`)
//   declined  "Not now" in the prompt: nothing is sent, never asked again; Join is still on the board and in Settings
//   left      left in Settings, or removed their scores: nothing is sent until they join again
// `asked` remembers that the prompt was shown, so it shows once even if it was closed without an answer.
//
//   const c = createConsent({ game: 'dighaul' });
//   c.state · c.joined · c.asked · c.set('joined', { from }) · c.markAsked() · c.reset()

export const JOIN_STATES = ['unset', 'joined', 'declined', 'left'];

const browserStore = () => {
  try { return globalThis.localStorage || null; } catch { return null; }
};

export function createConsent({ game, storage = null, prefix = '' }) {
  const key = `${prefix}rgs.board.${game}.join`;
  const store = () => storage || browserStore();
  const read = () => {
    try { const v = JSON.parse(store()?.getItem(key) || 'null'); return v && typeof v === 'object' && JOIN_STATES.includes(v.state) ? v : { state: 'unset' }; } catch { return { state: 'unset' }; }
  };
  const write = v => { try { store()?.setItem(key, JSON.stringify(v)); } catch { /* blocked storage: the answer lasts this visit */ } mem = v; };
  let mem = read();
  const C = {
    key,
    get state() { return mem.state; },
    get joined() { return mem.state === 'joined'; },
    get asked() { return !!mem.asked || mem.state !== 'unset'; },
    get since() { return mem.at || null; },
    get from() { return mem.from || null; },
    /** Record an answer (the time it was given; `from` says where: prompt, board, settings, before). */
    set(state, { from = null } = {}) {
      if (!JOIN_STATES.includes(state)) throw new Error(`Unknown join state ${state}`);
      write({ state, at: Date.now(), asked: true, ...(from ? { from } : {}) });
      return C;
    },
    /** The prompt was shown (answered or not): it is not shown again. */
    markAsked() { if (!mem.asked) write({ ...mem, asked: true }); return C; },
    /** Read again (another tab may have answered). */
    reload() { mem = read(); return C; },
    /** Tests and "forget this device": back to never answered. */
    reset() { try { store()?.removeItem(key); } catch { /* blocked */ } mem = { state: 'unset' }; return C; },
  };
  return C;
}
