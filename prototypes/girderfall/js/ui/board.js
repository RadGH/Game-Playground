// Girderfall's leaderboard (R4; R5, owner 12-25: "Let's just remove the replay system from the leaderboards ... Add a
// scoring system and show time taken because money isn't the only thing to compare. Allow toggle local or global scores,
// rank by score, budget, or time"). One board per job and sum boards (an act's or every job's best scores added up).
// Since 2026-12-28 the screen is the Leaderboard Kit's (leaderboardkit/js/screen.js): this file is Girderfall's part of
// it — the job switcher (Jobs / Totals), the three measures, the columns (stars, score, money, time) and This device.
// Joining is by choice (the kit's corner prompt, the board's Join, Settings).
import { fmt } from '../../../../shared/format.js';
import { icon } from './icons.js';
import { clock } from '../rules/score.js';
import { deviceTotal } from '../save.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = n => `$${fmt(Math.round(n), { decimals: 0 })}`;
const pts = n => fmt(Math.round(n), { decimals: 0 });
const day = iso => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }) : ''; };
const starsRow = n => `<span class="gf-bstars" aria-label="${n} ${n === 1 ? 'star' : 'stars'}">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}">${icon('star', 13)}</i>`).join('')}</span>`;
const TOTALS = [['total-act1', 'Act 1'], ['total-act2', 'Act 2'], ['total-all', 'Every job']];
const isTotal = id => String(id).startsWith('total-');
const MEASURES = [
  { id: 'score', label: 'Score', ranked: 'Ranked by score (stars, money left, speed and clean-up bonuses), then the least money.', beat: (up, me) => (n => `Beat <b>${esc(up.name)}</b> by ${pts(n)} ${n === 1 ? 'point' : 'points'} to move up.`)(up.score.a - me.score.a + 1) },
  { id: 'money', label: 'Money', ranked: 'Ranked by stars, then the least money spent.', beat: (up, me) => `Spend less than <b>${esc(up.name)}</b>'s ${money(up.detail?.spent ?? 0)}${(up.detail?.stars ?? 0) > (me.detail?.stars ?? 0) ? ' (for more stars)' : ''} to move up.` },
  { id: 'time', label: 'Time', ranked: 'Ranked by the quickest time (the job\'s own clock, from Start to the last piece settling), then the least money.', beat: up => `Beat <b>${esc(up.name)}</b>'s ${clock(up.detail?.time)} to move up.` },
];
const JOB_COLS = [
  { label: 'Stars', cell: e => starsRow(e.detail?.stars ?? 0), width: '54px', sub: true },
  { label: 'Score', cell: e => pts(e.detail?.points ?? 0), width: '64px', cls: 'gf-lbpts' },
  { label: 'Money', cell: e => money(e.detail?.spent ?? 0), width: '74px', sub: true },
  { label: 'Time', cell: e => clock(e.detail?.time), width: '56px', sub: true },
];
const TOTAL_COLS = [
  { label: 'Jobs', cell: e => `${e.detail?.jobs ?? e.score.b} of ${e.detail?.of ?? '–'}`, width: '80px', sub: true },
  { label: 'Points', cell: e => pts(e.detail?.points ?? e.score.a), width: '90px', cls: 'gf-lbpts' },
];

/** Open the board on a job (any job id; the arrows walk through every job), or on a total ('total-…'). */
export function openBoard(app, jobId) {
  const jobs = app.jobs, jobIndex = id => Math.max(0, jobs.findIndex(j => j.id === id));
  const pref = app.boardPrefs ||= { where: 'global', by: 'score', verified: false, lastJob: jobs[0].id, total: 'total-act1' };
  if (!isTotal(jobId)) pref.lastJob = jobs[jobIndex(jobId)].id;
  const nav = {
    groups: [['job', 'Jobs'], ['total', 'Totals']],
    groupOf: id => (isTotal(id) ? 'total' : 'job'),
    enter: group => (group === 'total' ? pref.total : pref.lastJob),
    label(id) {
      if (isTotal(id)) return { small: 'The best score on each job, added up', big: TOTALS.find(t => t[0] === id)?.[1] || 'Total' };
      const job = jobs[jobIndex(id)], ch = app.chapters.find(c => c.id === job.chapter) || app.chapters[0], inCh = jobs.filter(j => j.chapter === job.chapter);
      return { small: `${ch.act === 2 ? 'Act 2 · ' : app.chapters.some(c => c.act === 2) ? 'Act 1 · ' : ''}${ch.name} · job ${inCh.indexOf(job) + 1}`, big: job.name };
    },
    step(id, n) {
      if (isTotal(id)) { const i = TOTALS.findIndex(t => t[0] === id) + n; const nx = TOTALS[i]?.[0] || null; if (nx) pref.total = nx; return nx; }
      const nx = jobs[jobIndex(id) + n]?.id || null; if (nx) pref.lastJob = nx; return nx;
    },
  };
  return app.lbui.openBoard({
    id: isTotal(jobId) ? jobId : jobs[jobIndex(jobId)].id, prefs: pref, cls: 'gf-board', nav,
    measures: id => (isTotal(id) ? [] : MEASURES),
    columns: id => (isTotal(id) ? TOTAL_COLS : JOB_COLS),
    empty: (id, { verified }) => (verified ? 'No verified runs yet. Sign in and finish a job to be the first.' : isTotal(id) ? 'No scores yet. Finish a job to be the first.' : 'No runs yet. Finish this job to be the first on the board.'),
    note: (id, by) => (isTotal(id) ? 'Each player\'s best score on each job, added up. One best run each per job.' : `${MEASURES.find(m => m.id === by)?.ranked || ''} One best run each.`),
    device: id => device(app, id),
  });
}

/** This device: the best on each measure and the last few runs (a job), or the sum of the best scores (a total). */
function device(app, id) {
  const jobs = app.jobs;
  if (isTotal(id)) {
    const sets = TOTALS.map(([tid, label]) => { const ids = jobs.filter(j => tid === 'total-all' || String(j.act || 1) === tid.slice(-1)).map(j => j.id); return { tid, label, sum: deviceTotal(app.save, ids), done: ids.filter(x => app.save.runs?.[x]?.score).length, of: ids.length }; });
    return `<ul class="gf-bdev">${sets.map(x => `<li class="${x.tid === id ? 'on' : ''}"><small>${esc(x.label)}</small><b>${pts(x.sum)}</b><em>${x.done} of ${x.of} jobs scored</em></li>`).join('')}</ul>
      <p class="lb-note">The sum of your best score on each job, from the runs on this device.</p>`;
  }
  const r = app.save.runs?.[id];
  if (!r || !r.recent.length) return `<p class="lb-empty">No runs on this device yet. Finish this job to see your best here.${app.save.jobs[id] ? ' (Runs from before scores came in have no points or time.)' : ''}</p>`;
  const card = (m, label, val) => `<li><small>Best ${label}</small><b>${r[m] ? val(r[m]) : '–'}</b>${r[m] ? `<em>${starsRow(r[m].stars)} ${esc(day(new Date(r[m].at).toISOString()))}</em>` : ''}</li>`;
  const cols = JOB_COLS, style = '--lb-cols: 40px minmax(0, 1fr) 54px 64px 74px 56px; --lb-cols-n: 40px minmax(0, 1fr) 64px';
  return `<ul class="gf-bdev">${card('score', 'score', x => pts(x.points))}${card('money', 'money', x => money(x.spent))}${card('time', 'time', x => clock(x.time))}</ul>
    <ol class="lb-list" aria-label="Your last runs" style="${style}"><li class="lb-row lb-head" aria-hidden="true"><b class="lb-rank"></b><span class="lb-name">Day</span>${cols.map(c => `<span class="lb-cell${c.sub ? ' lb-wide-only' : ''}">${c.label}</span>`).join('')}</li>
    ${r.recent.map((x, k) => { const e = { detail: { stars: x.stars, points: x.points, spent: x.spent, time: x.time } }; return `<li class="lb-row"><b class="lb-rank">${k ? '' : 'Last'}</b><span class="lb-name"><span class="lb-nm">${esc(day(new Date(x.at).toISOString()))}</span><span class="lb-sub">${cols.filter(c => c.sub).map(c => `<span>${c.cell(e)}</span>`).join('')}</span></span>${cols.map(c => `<span class="lb-cell${c.sub ? ' lb-wide-only' : ''}${c.cls ? ` ${c.cls}` : ''}">${c.cell(e)}</span>`).join('')}</li>`; }).join('')}</ol>`;
}

/** The name for the leaderboard on this device (the kit's name window). Resolves the name, or null for Not now. */
export const askName = (app, o) => app.lbui.askName(o);

/** Has this device been on Girderfall's boards before joining became a choice? A finished job and a name typed (or an
 *  account): R4-R5 sent every finished job straight up. */
export async function wasOnBoard(app, { name, user }) {
  const played = Object.keys(app.save.jobs || {}).length > 0 || Object.values(app.save.runs || {}).some(r => r?.score);
  return played && (!!name || !!(await user()));
}
