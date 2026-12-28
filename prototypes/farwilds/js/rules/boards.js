// Far Wilds C1 — the leaderboard's pure rules (the screen and joining: js/client/boards.js, the Leaderboard Kit).
//   BOARDS                     the four boards
//   betterRun(a, b)            is run a better than run b (more first, then less play time)
//   runOf(id, value, ctx)      → the run sent for a board { value, seconds, level, ring, cls }
export const BOARDS = ['farthest', 'monster-level', 'bounties', 'dragons'];
/** C2: a season's own board, one a month: 'season-YYYY-MM' (season points; js/rules/seasons.js). */
export const isSeasonBoard = id => /^season-\d{4}-\d{2}$/.test(id || '');
export const isBoard = id => BOARDS.includes(id) || isSeasonBoard(id);
export const betterRun = (a, b) => a.value > b.value || (a.value === b.value && a.seconds < b.seconds);
export const runOf = (id, value, { seconds = 1, level = 1, ring = 0, cls = '' } = {}) => ({ value: Math.floor(value), seconds: Math.max(1, Math.round(seconds)), level: level | 0 || 1, ring: ring | 0, cls: /^[a-z_]{1,32}$/.test(cls) ? cls : '' });
