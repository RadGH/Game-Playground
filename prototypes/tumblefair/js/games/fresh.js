// NEW and UPDATED badges (round 12, owner 2026-10-24: "Mark new and recently updated games as such for 24 hours after
// being updated, or another time scale relative to play time. Similar to the new Top rated badge").
//
// One table: when each game arrived or last changed in a way players would notice. A badge shows while EITHER
//   - it is less than RULE.hours old (24 h by the clock), OR
//   - it has been played fewer than RULE.plays times since (counted by the server from the insights log), as long as
//     it is under RULE.maxDays old — so a game released while nobody is playing still gets its turn in the spotlight.
// The server works out the badges (server/main.mjs `freshCache`, every 10 minutes) and rooms send them with each vote,
// the Custom-mode list and the lobby's minigame picker. With no play counts (tests, a dev server without an insights
// log), only the clock rule applies.
export const RULE = Object.freeze({ hours: 24, plays: 8, maxDays: 7 });

/** id -> { added?: ISO time, updated?: ISO time, what?: one line shown in the tooltip for an update } */
export const FRESH = Object.freeze({
});

/**
 * -> { id: 'new' | 'updated' } for right now. `playsSince(id, iso)` -> how many times the game was played since that
 * moment (null = unknown: only the clock rule).
 */
export function freshBadges(now = Date.now(), playsSince = () => null, table = FRESH) {
  const out = {};
  for (const [id, f] of Object.entries(table)) {
    const kind = f.updated && (!f.added || f.updated > f.added) ? 'updated' : f.added ? 'new' : null;
    if (!kind) continue;
    const at = Date.parse(kind === 'new' ? f.added : f.updated);
    if (!Number.isFinite(at) || at > now) continue;
    const age = now - at, n = playsSince(id, new Date(at).toISOString());
    if (age < RULE.hours * 3600e3 || (n != null && n < RULE.plays && age < RULE.maxDays * 864e5)) out[id] = kind;
  }
  return out;
}
