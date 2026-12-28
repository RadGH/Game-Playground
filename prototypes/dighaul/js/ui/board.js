// Dig and Haul's leaderboards (2026-12-28; owner: "Add a leaderboard like we did for other recent games", on the new
// Leaderboard Kit, leaderboardkit/). A claim is one long game, so the boards race the claim's own clock (play time, the
// simulation's ticks: paused on the title and while the page is hidden):
//   stage-2 … stage-6   the quickest time to raise HQ to that stage (Depot … Crown station), and the fewest lumps lost
//                       on the way there
//   deepest             the deepest the machine has been, then the quickest to get there
// A run goes up when HQ rises a stage and when the machine first reaches a new layer — only once the player has joined
// (the kit's corner prompt asks after the first HQ stage). The server's rule is rads-game-server api/src/boards.js
// "dighaul". Played with changed tuning numbers (the ` panel): kept on this device only.
import { fmt } from '../../../../shared/format.js';
import { icon } from './icons.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n0 = v => fmt(Math.round(v || 0), { decimals: 0 });
/** Play time as h:mm:ss (m:ss under an hour). */
export const clock = s => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`; };
const metres = tiles => `${n0((tiles || 0) * 3)} m`;
export const STAGE_BOARDS = [2, 3, 4, 5, 6].map(n => `stage-${n}`);
export const BOARDS = [...STAGE_BOARDS, 'deepest'];
const BEST_KEY = 'dighaul.bests';

/** What a board run is made of: the claim's clock and numbers now (kind: 'stage' or 'deep', which board it is for). */
export function boardScore(S, kind = 'stage') {
  return { kind, time: Math.round(S.tick / 30), lost: S.stats.lost, stage: S.hq.level, deepest: S.stats.deepest, delivered: S.stats.delivered, value: S.stats.value };
}
/** This device's best on each board (kept whatever the player chose about the leaderboard). */
export function readBests(store = globalThis.localStorage) { try { const v = JSON.parse(store.getItem(BEST_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
export function keepBest(board, sc, store = globalThis.localStorage) {
  const all = readBests(store), b = all[board] ||= {}, at = Date.now(), run = { ...sc, at };
  if (board === 'deepest') { if (!b.depth || sc.deepest > b.depth.deepest || (sc.deepest === b.depth.deepest && sc.time < b.depth.time)) b.depth = run; }
  else {
    if (!b.time || sc.time < b.time.time || (sc.time === b.time.time && sc.lost < b.time.lost)) b.time = run;
    if (!b.lost || sc.lost < b.lost.lost || (sc.lost === b.lost.lost && sc.time < b.lost.time)) b.lost = run;
  }
  try { store.setItem(BEST_KEY, JSON.stringify(all)); } catch { /* blocked storage */ }
  return all;
}
/** Which of two waiting runs on one board to keep (the kit keeps one per board until the player joins). */
export const betterRun = (a, b) => (a.kind === 'deep' ? a.deepest > b.deepest || (a.deepest === b.deepest && a.time < b.time) : a.time < b.time || (a.time === b.time && a.lost < b.lost));

const STAGE_MEASURES = [
  { id: 'time', label: 'Fastest', ranked: 'Ranked by the quickest play time to raise HQ to this stage, then the fewest lumps lost.', beat: (up, me) => `Beat <b>${esc(up.name)}</b>'s ${clock(up.detail?.time)} to move up (${clock((me.detail?.time || 0) - (up.detail?.time || 0))} quicker).` },
  { id: 'lost', label: 'Fewest lost', ranked: 'Ranked by the fewest lumps lost (sunk in clay, burnt, crushed) on the way to this stage, then the quickest.', beat: up => `Lose fewer than ${n0(up.detail?.lost)} lumps to pass <b>${esc(up.name)}</b>.` },
];
const DEEP_MEASURES = [{ id: 'depth', label: 'Deepest', ranked: 'Ranked by the deepest the machine has been, then the quickest to get there.', beat: up => `Go deeper than <b>${esc(up.name)}</b>'s ${metres(up.detail?.deepest)} to move up.` }];
const STAGE_COLS = [
  { label: 'Time', cell: e => clock(e.detail?.time), width: '76px' },
  { label: 'Lost', cell: e => n0(e.detail?.lost), width: '52px', sub: 'lost' },
  { label: 'Deepest', cell: e => metres(e.detail?.deepest), width: '70px', sub: 'deep' },
];
const DEEP_COLS = [
  { label: 'Deepest', cell: e => metres(e.detail?.deepest), width: '72px' },
  { label: 'Time', cell: e => clock(e.detail?.time), width: '76px', sub: true },
  { label: 'HQ', cell: e => `stage ${n0(e.detail?.stage)}`, width: '70px', sub: true },
];

export function openBoard(app, id0 = null) {
  const D = app.D, stageName = n => D.hq[n - 1]?.name || `Stage ${n}`;
  const pref = app.boardPrefs ||= { where: 'global', by: 'time', verified: false, lastStage: 'stage-2' };
  const S = app.sim?.S, start = id0 || (S && S.hq.level >= 2 ? `stage-${Math.min(6, S.hq.level + 1)}` : 'stage-2');
  return app.lbui.openBoard({
    id: BOARDS.includes(start) ? start : 'stage-2', prefs: pref, cls: 'dh-board',
    nav: {
      groups: [['stage', `${icon('hq', 15)} HQ stages`], ['deep', `${icon('depth', 15)} Deepest`]],
      groupOf: id => (id === 'deepest' ? 'deep' : 'stage'),
      enter: g => (g === 'deep' ? 'deepest' : pref.lastStage),
      label: id => (id === 'deepest' ? { small: 'The deepest the machine has been', big: 'Deepest dig' } : { small: `HQ stage ${id.slice(6)} of ${D.hq.length} · the race to raise it`, big: stageName(Number(id.slice(6))) }),
      step: (id, n) => { if (id === 'deepest') return null; const i = STAGE_BOARDS.indexOf(id) + n, nx = STAGE_BOARDS[i] || null; if (nx) pref.lastStage = nx; return nx; },
    },
    measures: id => (id === 'deepest' ? DEEP_MEASURES : STAGE_MEASURES),
    columns: id => (id === 'deepest' ? DEEP_COLS : STAGE_COLS),
    empty: (id, { verified }) => (verified ? 'No verified runs yet. Sign in and play to be the first.' : id === 'deepest' ? 'Nobody has dug down yet.' : `Nobody has raised HQ to ${stageName(Number(id.slice(6)))} yet.`),
    note: (id, by) => `${(id === 'deepest' ? DEEP_MEASURES : STAGE_MEASURES).find(m => m.id === by)?.ranked || ''} Times are the claim's own play time. One best run each.`,
    device: id => {
      const b = readBests()[id] || {};
      const card = (r, label, val, sub) => `<li><small>${label}</small><b>${r ? val(r) : '–'}</b>${r ? `<em>${sub(r)}</em>` : ''}</li>`;
      if (!b.time && !b.depth) return `<p class="lb-empty">${id === 'deepest' ? 'No dig recorded on this device yet: reach a new layer.' : `Not reached on this device yet. Raise HQ to ${esc(stageName(Number(id.slice(6))))} to see your time here.`}</p>`;
      return id === 'deepest'
        ? `<ul class="dh-bdev">${card(b.depth, 'Deepest', r => metres(r.deepest), r => `in ${clock(r.time)}`)}</ul>`
        : `<ul class="dh-bdev">${card(b.time, 'Fastest', r => clock(r.time), r => `${n0(r.lost)} lumps lost`)}${card(b.lost, 'Fewest lost', r => n0(r.lost), r => `in ${clock(r.time)}`)}</ul>`;
    },
  });
}

/** Dig and Haul had no leaderboard before the kit: nobody was on one. */
export const wasOnBoard = () => false;
