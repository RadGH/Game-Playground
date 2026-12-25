// Girderfall's leaderboard (R4; R5, owner 12-25: "Let's just remove the replay system from the leaderboards ... Add a
// scoring system and show time taken because money isn't the only thing to compare. Allow toggle local or global scores,
// rank by score, budget, or time"). One board per job and sum boards (an act's or every job's best scores added up).
//   Global: the server's top 50 on the measure picked (Score / Money / Time), Everyone or Verified only, your row
//     highlighted (under the list when below the top 50), "beat X by N to move up".
//   This device: your own runs on this device — the best on each measure and the last few runs.
// Columns: rank, name (+ the verified mark), stars, score, money, time, date. The server is shared/rgs-board.js.
import { fmt } from '../../../../shared/format.js';
import { openSignIn } from '../../../../shared/rgs-signin.js';
import { icon } from './icons.js';
import { clock } from '../rules/score.js';
import { deviceTotal } from '../save.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = n => `$${fmt(Math.round(n), { decimals: 0 })}`;
const pts = n => fmt(Math.round(n), { decimals: 0 });
const day = iso => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }) : ''; };
const starsRow = n => `<span class="gf-bstars" aria-label="${n} ${n === 1 ? 'star' : 'stars'}">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}">${icon('star', 13)}</i>`).join('')}</span>`;
const BY = [['score', 'Score'], ['money', 'Money'], ['time', 'Time']];
const TOTALS = [['total-act1', 'Act 1'], ['total-act2', 'Act 2'], ['total-all', 'Every job']];
const RANKED = { score: 'Ranked by score (stars, money left, speed and clean-up bonuses), then the least money.', money: 'Ranked by stars, then the least money spent.', time: 'Ranked by the quickest time (the job\'s own clock, from Start to the last piece settling), then the least money.' };

/** Open the board on a job (any job id; the arrows walk through every job), or on a total ('total-…'). */
export function openBoard(app, jobId) {
  app.windows.find('board')?.close();                                  // (one listener: a fresh window each time)
  const jobs = app.jobs; let i = Math.max(0, jobs.findIndex(j => j.id === jobId));
  const pref = app.boardPrefs ||= { where: 'global', by: 'score', verified: false, view: 'job', total: 'total-act1' };
  if (String(jobId).startsWith('total-')) { pref.view = 'total'; pref.total = jobId; }
  const st = { data: null, error: '', loading: true, user: undefined, ask: 0 };
  const boardId = () => (pref.view === 'total' ? pref.total : jobs[i].id);
  const load = async () => {
    const ask = ++st.ask; st.loading = true; st.error = ''; w.render();
    if (pref.where === 'device') { st.loading = false; st.user = await app.board.user(); if (ask === st.ask && app.windows.find('board')) w.render(); return; }
    try { const [d, u] = await Promise.all([app.board.list(boardId(), { verified: pref.verified, by: pref.by }), app.board.user()]); if (ask !== st.ask) return; st.data = d; st.user = u; }
    catch (e) { if (ask !== st.ask) return; st.data = null; st.error = e.code === 'network' ? "Couldn't reach the leaderboard. Check your connection and try again." : e.message || 'The leaderboard could not be loaded.'; st.user = await app.board.user(); }
    st.loading = false; if (app.windows.find('board')) w.render();
  };
  const head = total => `<li class="gf-brow gf-bhead" aria-hidden="true"><b class="gf-brank">#</b><span class="gf-bname">Name</span>${total ? '<span class="gf-bjobs">Jobs</span><span class="gf-bpts">Points</span>' : '<span class="gf-bstars">Stars</span><span class="gf-bpts">Score</span><span class="gf-bmoney">Money</span><span class="gf-btime">Time</span>'}<span class="gf-bdate">Date</span></li>`;
  const row = (e, total) => `<li class="gf-brow${e.mine ? ' mine' : ''}${e.rank && e.rank <= 3 ? ` top${e.rank}` : ''}">
      <b class="gf-brank">${e.rank ? e.rank : '–'}</b>
      <span class="gf-bname"><b>${esc(e.name)}</b>${e.verified ? `<i class="gf-bver" aria-label="Verified account">${icon('verified', 15)}</i>` : ''}${e.mine ? '<small>You</small>' : ''}</span>
      ${total ? `<span class="gf-bjobs">${e.detail?.jobs ?? e.score.b} of ${e.detail?.of ?? '–'}</span><span class="gf-bpts">${pts(e.detail?.points ?? e.score.a)}</span>`
    : `${starsRow(e.detail?.stars ?? 0)}<span class="gf-bpts">${pts(e.detail?.points ?? 0)}</span><span class="gf-bmoney">${money(e.detail?.spent ?? 0)}</span><span class="gf-btime">${clock(e.detail?.time)}</span>`}<span class="gf-bdate">${esc(day(e.at))}</span></li>`;
  const seg = (attr, list, now, label) => `<div class="gf-seg gf-bfilter" role="group" aria-label="${label}">${list.map(([v, t]) => `<button type="button" ${attr}="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;
  /** This device: the best on each measure and the last few runs (a job), or the sum of the best scores (a total). */
  const device = () => {
    if (pref.view === 'total') {
      const sets = TOTALS.map(([id, label]) => { const ids = jobs.filter(j => id === 'total-all' || String(j.act || 1) === id.slice(-1)).map(j => j.id); return { id, label, sum: deviceTotal(app.save, ids), done: ids.filter(x => app.save.runs?.[x]?.score).length, of: ids.length }; });
      return `<ul class="gf-bdev">${sets.map(x => `<li class="${x.id === pref.total ? 'on' : ''}"><small>${esc(x.label)}</small><b>${pts(x.sum)}</b><em>${x.done} of ${x.of} jobs scored</em></li>`).join('')}</ul>
        <p class="gf-bnote">The sum of your best score on each job, from the runs on this device.</p>`;
    }
    const r = app.save.runs?.[jobs[i].id];
    if (!r || !r.recent.length) return `<p class="gf-bempty">No runs on this device yet. Finish this job to see your best here.${app.save.jobs[jobs[i].id] ? ' (Runs from before scores came in have no points or time.)' : ''}</p>`;
    const card = (m, label, val) => `<li><small>Best ${label}</small><b>${r[m] ? val(r[m]) : '–'}</b>${r[m] ? `<em>${starsRow(r[m].stars)} ${esc(day(new Date(r[m].at).toISOString()))}</em>` : ''}</li>`;
    return `<ul class="gf-bdev">${card('score', 'score', x => pts(x.points))}${card('money', 'money', x => money(x.spent))}${card('time', 'time', x => clock(x.time))}</ul>
      <ol class="gf-blist gf-brecent" aria-label="Your last runs">${head(false).replace('#', '')}${r.recent.map((x, k) => `<li class="gf-brow"><b class="gf-brank">${k ? '' : 'Last'}</b><span class="gf-bname">${esc(day(new Date(x.at).toISOString()))}</span>${starsRow(x.stars)}<span class="gf-bpts">${pts(x.points)}</span><span class="gf-bmoney">${money(x.spent)}</span><span class="gf-btime">${clock(x.time)}</span><span class="gf-bdate"></span></li>`).join('')}</ol>`;
  };
  const w = app.windows.open({
    id: 'board', title: 'Leaderboard', size: 'wide', cls: 'gf-board',
    render(body) {
      const job = jobs[i], total = pref.view === 'total', d = st.data, u = st.user, name = app.board.name, waiting = app.board.pending().length;
      const ch = app.chapters.find(c => c.id === job.chapter) || app.chapters[0], inCh = jobs.filter(j => j.chapter === job.chapter);
      const list = d?.entries || [], meOut = d?.me && !list.some(e => e.mine) ? d.me : null, up = d?.above;
      body.innerHTML = `
        ${seg('data-view', [['job', 'Jobs'], ['total', 'Totals']], pref.view, 'Jobs or totals')}
        ${total ? seg('data-total', TOTALS, pref.total, 'Which total')
    : `<div class="gf-bjob"><button type="button" class="gf-round" data-step="-1" aria-label="Previous job" ${i ? '' : 'disabled'}>${icon('back', 20)}</button>
          <div><small>${ch.act === 2 ? 'Act 2 · ' : app.chapters.some(c => c.act === 2) ? 'Act 1 · ' : ''}${esc(ch.name)} · job ${inCh.indexOf(job) + 1}</small><b>${esc(job.name)}</b></div>
          <button type="button" class="gf-round" data-step="1" aria-label="Next job" ${i < jobs.length - 1 ? '' : 'disabled'}>${icon('next', 20)}</button></div>`}
        ${seg('data-where', [['global', `${icon('globe', 15)} Global`], ['device', `${icon('device', 15)} This device`]], pref.where, 'Whose runs')}
        ${pref.where === 'global' ? `${total ? '' : seg('data-by', BY, pref.by, 'Rank by')}
          <div class="gf-seg gf-bfilter" role="group" aria-label="Who to show"><button type="button" data-verified="0" aria-pressed="${!pref.verified}">Everyone${d ? ` <i>${d.total}</i>` : ''}</button><button type="button" data-verified="1" aria-pressed="${pref.verified}">${icon('verified', 16)} Verified only${d ? ` <i>${d.totalVerified}</i>` : ''}</button></div>
          <div class="gf-byou">${u
    ? `<span>${icon('verified', 18)}<span>Signed in as <b>${esc(u.username || u.name)}</b>: your runs show the verified mark.</span></span>`
    : `<span>${icon('user', 18)}<span>${name ? `On this device you are <b>${esc(name)}</b>.` : 'Finish a job to put your name here.'}</span></span><span class="gf-byou-btns">${name ? '<button type="button" class="gf-mini" data-rename>Change name</button>' : ''}<button type="button" class="gf-mini gf-mini-on" data-signin>${icon('verified', 15)}Sign in</button></span>`}</div>
          ${waiting ? `<p class="gf-bwait">${icon('replay', 16)}${waiting === 1 ? 'One run is' : `${waiting} runs are`} waiting to be sent: they go up when the leaderboard can be reached.</p>` : ''}
          ${st.loading && !d ? '<p class="gf-bempty">Loading the leaderboard…</p>'
    : st.error ? `<div class="gf-bempty"><p>${esc(st.error)}</p><button type="button" class="gf-mid" data-retry>${icon('restart', 18)}<span>Try again</span></button></div>`
      : !list.length ? `<p class="gf-bempty">${pref.verified ? 'No verified runs yet. Sign in and finish a job to be the first.' : total ? 'No scores yet. Finish a job to be the first.' : 'No runs yet. Finish this job to be the first on the board.'}</p>`
        : `<ol class="gf-blist${total ? ' gf-btotal' : ''}" aria-label="Best runs">${head(total)}${list.map(e => row(e, total)).join('')}${meOut ? `<li class="gf-bgap" aria-hidden="true">…</li>${row(meOut, total)}` : ''}</ol>`}
          ${up && !total && d?.me ? `<p class="gf-bup">${icon('trophy', 15)}<span>${pref.by === 'score' ? ((n) => `Beat <b>${esc(up.name)}</b> by ${pts(n)} ${n === 1 ? 'point' : 'points'} to move up.`)(up.score.a - d.me.score.a + 1) : pref.by === 'money' ? `Spend less than <b>${esc(up.name)}</b>'s ${money(up.detail?.spent ?? 0)}${(up.detail?.stars ?? 0) > (d.me.detail?.stars ?? 0) ? ' (for more stars)' : ''} to move up.` : `Beat <b>${esc(up.name)}</b>'s ${clock(up.detail?.time)} to move up.`}</span></p>` : ''}
          ${d?.me && pref.verified && !d.me.verified ? '<p class="gf-bnote">Your own run is not verified: sign in before your next run to get the mark.</p>' : ''}
          <p class="gf-bnote">${total ? 'Each player\'s best score on each job, added up. One best run each per job.' : `${RANKED[pref.by]} One best run each.`}</p>` : device()}`;
    },
  });
  w.el.addEventListener('click', async e => {                         // (on the window: its body is made anew at every redraw)
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const set = (k, v) => { pref[k] = v; st.data = null; app.audio?.tick(); load(); };
    if (b.dataset.step) { i = Math.max(0, Math.min(jobs.length - 1, i + Number(b.dataset.step))); st.data = null; app.audio?.tick(); load(); return; }
    if (b.dataset.view) return set('view', b.dataset.view);
    if (b.dataset.total) return set('total', b.dataset.total);
    if (b.dataset.where) return set('where', b.dataset.where);
    if (b.dataset.by) return set('by', b.dataset.by);
    if (b.dataset.verified != null) return set('verified', b.dataset.verified === '1');
    if (b.hasAttribute('data-retry')) { load(); return; }
    if (b.hasAttribute('data-rename')) { const n = await askName(app, { now: app.board.name }); if (n) { app.board.flush(); load(); } return; }
    if (b.hasAttribute('data-signin')) { const u = await openSignIn({ game: 'girderfall', gameName: 'Girderfall' }); if (u) { app.board.flush(); load(); } }
  });
  load();
  return w;
}

/** The name for the leaderboard on this device: typed once, checked by the server (rude words, pretending to be
 *  someone, a signed-in player's name). Resolves the name, or null for Not now. */
export function askName(app, { now = '', why = '' } = {}) {
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (done) return; done = true; app.windows.find('boardname')?.close(); resolve(v); };
    const w = app.windows.open({
      id: 'boardname', title: 'Your name on the leaderboard', size: 'narrow', cls: 'gf-bname-win',
      onClose: () => finish(null),
      render(body) {
        body.innerHTML = `<form class="gf-bform" novalidate>
          <p>${esc(why || 'Shown next to your runs on every job. 3 to 20 letters or numbers; kept on this device.')}</p>
          <input class="gf-binput" name="name" type="text" maxlength="20" autocomplete="nickname" spellcheck="false" value="${esc(now)}" aria-label="Your name" placeholder="Your name">
          <p class="gf-berr" role="alert" aria-live="polite"></p>
          <div class="gf-result-row"><button type="button" class="gf-mid" data-cancel>${icon('x', 18)}<span>Not now</span></button><button type="submit" class="gf-mid gf-go">${icon('check', 18)}<span>Save</span></button></div>
          <p class="gf-bnote">${icon('verified', 15)} Signed-in players use their account name and get the verified mark.</p></form>`;
        const form = body.querySelector('form'), input = body.querySelector('input'), err = body.querySelector('.gf-berr');
        body.querySelector('[data-cancel]').onclick = () => finish(null);
        form.onsubmit = async ev => {
          ev.preventDefault(); const save = form.querySelector('[type="submit"]'); save.disabled = true; err.textContent = 'Checking…';
          const c = await app.board.checkName(input.value); save.disabled = false;
          if (!c.ok) { err.textContent = c.message; input.focus(); return; }
          app.board.setName(c.name); err.textContent = ''; finish(c.name);
        };
        setTimeout(() => input.focus(), 60);
      },
    });
    if (!w) finish(null);
  });
}
