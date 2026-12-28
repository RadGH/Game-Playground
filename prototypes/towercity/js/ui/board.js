// Tower City leaderboards (since 2026-12-28 the Leaderboard Kit's screen and joining by choice: leaderboardkit/; shared/rgs-board.js; the server's rule in rads-game-server api/src/boards.js "towercity").
// One board per level and seed ("r1-plain-sunny42") and one per day's challenge ("r1-daily-20261226"); the "r1-" is the
// rules' round (queue.js BOARD_ROUND): R1 widened the levels, so its runs start fresh boards. Ranked by Height (the
// headline: the tallest tower standing at the end), People, Score or Least damage; Everyone or Verified only (signed-in
// players carry the mark); Global or This device. Free play (a random seed) has no board: its runs are on This device.
import { fmt } from '../../../../shared/format.js';
import { askText } from '../../../../shared/dialog.js';
import { icon } from './icons.js';
import { cleanSeed, boardId, BOARD_ROUND } from '../sim/queue.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n0 = v => fmt(Math.round(v || 0), { decimals: 0 }), m1 = v => `${fmt(v || 0, { decimals: 1 })} m`;
const day = iso => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''; };
export const BY = [['height', 'Height'], ['pop', 'People'], ['score', 'Score'], ['damage', 'Least damage']];
const RANKED = { height: 'Ranked by the height standing at the end, then the least damage.', pop: 'Ranked by people living in the tower, then the least damage.', score: 'Ranked by points (height, people, jobs, beauty, merges, minus damage).', damage: 'Ranked by the least damage, then the tallest.' };

/** "r1-daily-20261226" -> { kind: 'daily', date }, "r1-plain-sunny42" -> { kind: 'seed', level, key } (another round's
 *  id -> null) */
export function parseBoard(id) {
  const p = `${BOARD_ROUND}-`; if (typeof id !== 'string' || !id.startsWith(p)) return null; id = id.slice(p.length);
  const d = /^daily-(\d{8})$/.exec(id); if (d) return { kind: 'daily', date: d[1] };
  const m = /^([a-z]+)-([a-z0-9]{1,12})$/.exec(id); return m ? { kind: 'seed', level: m[1], key: m[2] } : null;
}
const dateName = d => { const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8))); return t.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); };
const shiftDay = (d, n) => { const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8) + n)); return `${t.getUTCFullYear()}${String(t.getUTCMonth() + 1).padStart(2, '0')}${String(t.getUTCDate()).padStart(2, '0')}`; };

const BEAT = {
  height: up => `Beat <b>${esc(up.name)}</b> (${m1(up.detail?.height)}) to move up.`,
  pop: up => `Beat <b>${esc(up.name)}</b> (${n0(up.detail?.pop)} people) to move up.`,
  score: up => `Beat <b>${esc(up.name)}</b> (${n0(up.detail?.points)} points) to move up.`,
  damage: up => `Beat <b>${esc(up.name)}</b> (${n0(up.detail?.damage)} damage) to move up.`,
};
const MEASURES = BY.map(([id, label]) => ({ id, label, ranked: RANKED[id], beat: BEAT[id] }));
const COLS = [
  { label: 'Height', cell: e => m1(e.detail?.height), width: '72px' },
  { label: 'People', cell: e => n0(e.detail?.pop), width: '60px', sub: 'people' },
  { label: 'Score', cell: e => n0(e.detail?.points), width: '62px' },
  { label: 'Damage', cell: e => n0(e.detail?.damage), width: '62px', sub: 'damage' },
];

export function openBoard(app, id0) {
  const pref = app.boardPrefs ||= { where: 'global', by: 'height', verified: false };
  const B = id => parseBoard(id) || { kind: 'daily', date: app.daily.date };
  const lvOf = b => (b.kind === 'daily' ? app.book.levels.find(l => l.id === app.dailyLevel(b.date)) : app.book.levels.find(l => l.id === b.level));
  const nav = {
    groups: [['daily', `${icon('calendar', 15)} Daily`], ['seed', `${icon('seed', 15)} Level and seed`]],
    groupOf: id => B(id).kind,
    enter: g => (g === 'daily' ? app.daily.key : boardId(app.save.last.level || 'plain', app.save.last.seed || 'open')),
    label(id) { const b = B(id); return { small: b.kind === 'daily' ? `Daily challenge · ${dateName(b.date)}` : `Seed “${b.key}”`, big: lvOf(b)?.name || '' }; },
    step(id, n) {
      const b = B(id);
      if (b.kind === 'daily') { const d = shiftDay(b.date, n); return d > app.daily.date ? null : boardId('daily', d); }
      const L = app.book.levels, nx = L[L.findIndex(l => l.id === b.level) + n]; return nx ? boardId(nx.id, b.key) : null;
    },
  };
  return app.lbui.openBoard({
    id: id0 || app.daily.key, prefs: pref, cls: 'll-board', title: 'Leaderboards', nav,
    measures: MEASURES, columns: COLS,
    actions: id => [...(B(id).kind === 'seed' ? [{ id: 'seed', label: 'Seed', icon: 'seed' }] : []), { id: 'play', label: 'Play it', icon: 'play', primary: true }],
    async onAction(act, id, ctl) {
      const b = B(id);
      if (act === 'seed') { const t = await askText({ title: 'Which seed?', text: 'Letters and numbers, up to 12. Everyone on the same level and seed gets the same pieces and wind.', value: b.key, placeholder: 'e.g. sunny42', maxLength: 24 }); const c = cleanSeed(t); if (c) ctl.go(boardId(b.level, c.key)); return; }
      app.windows.closeAll();
      if (b.kind === 'daily') { if (b.date === app.daily.date) app.act('daily'); else app.startRun({ level: app.dailyLevel(b.date), seed: app.dailySeed(b.date), mode: 'daily', key: boardId('daily', b.date), board: boardId('daily', b.date) }); }
      else app.startRun({ level: b.level, seedKey: b.key, mode: 'seed' });
    },
    empty: (id, { verified }) => (verified ? 'No verified runs yet. Sign in and finish a run to be the first.' : 'No runs yet. Play it to be the first on this board.'),
    device: id => {
      const b = app.save.best[id] || {}, card = (m, label, val) => `<li><small>Best ${label}</small><b>${b[m] ? val(b[m]) : '–'}</b>${b[m] ? `<em>${esc(day(new Date(b[m].at).toISOString()))}</em>` : ''}</li>`;
      return Object.keys(b).length ? `<ul class="ll-bdev">${card('height', 'height', r => m1(r.height))}${card('pop', 'people', r => n0(r.pop))}${card('score', 'score', r => n0(r.points))}${card('damage', 'least damage', r => n0(r.damage))}</ul>` : '<p class="lb-empty">No runs on this board on this device yet.</p>';
    },
  });
}

/** The name for the leaderboard on this device (the kit's name window). Resolves the name or null. */
export const askName = (app, o) => app.lbui.askName(o);

/** On Tower City's boards before joining became a choice? A board run kept on this device and a name (or an account):
 *  R0-R1 sent every board run straight up. */
export async function wasOnBoard(app, { name, user }) {
  return Object.keys(app.save.best || {}).some(k => parseBoard(k) && !k.startsWith(`${BOARD_ROUND}-free-`)) && (!!name || !!(await user()));
}
