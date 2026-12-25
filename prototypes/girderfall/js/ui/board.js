// Girderfall's online leaderboard (R4, owner 12-25: "an online leaderboard with public names and a verified symbol if
// you were logged in with an account, and an option to show only verified ... include replays"). One board per job:
// rank, name (with the verified mark for a signed-in player), stars, money spent, date, and Watch for a run with a
// replay. Your own entry is highlighted (and shown under the list when it is below the top 50). A Verified only
// switch, a job switcher, the name you play under on this device, sign in. The server is shared/rgs-board.js.
import { fmt } from '../../../../shared/format.js';
import { openSignIn } from '../../../../shared/rgs-signin.js';
import { icon } from './icons.js';
import { levelHash } from '../rules/replaycodec.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = n => `$${fmt(Math.round(n), { decimals: 0 })}`;
const day = iso => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }) : ''; };
const starsRow = n => `<span class="gf-bstars" aria-label="${n} ${n === 1 ? 'star' : 'stars'}">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}">${icon('star', 14)}</i>`).join('')}</span>`;

/** Open the board on a job (any job id; the arrows walk through every job). */
export function openBoard(app, jobId) {
  app.windows.find('board')?.close();                                  // (one listener: a fresh window each time)
  const jobs = app.jobs; let i = Math.max(0, jobs.findIndex(j => j.id === jobId));
  const st = { verified: !!app.boardVerified, data: null, error: '', loading: true, user: undefined, ask: 0 };
  const load = async () => {
    const job = jobs[i], ask = ++st.ask; st.loading = true; st.error = ''; w.render();
    try { const [d, u] = await Promise.all([app.board.list(job.id, { verified: st.verified }), app.board.user()]); if (ask !== st.ask) return; st.data = d; st.user = u; }
    catch (e) { if (ask !== st.ask) return; st.data = null; st.error = e.code === 'network' ? "Couldn't reach the leaderboard. Check your connection and try again." : e.message || 'The leaderboard could not be loaded.'; st.user = await app.board.user(); }
    st.loading = false; if (app.windows.find('board')) w.render();
  };
  const row = (e, job, hash) => {
    const same = !e.hash || e.hash === hash, watch = e.replay && same ? `<button type="button" class="gf-bwatch" data-watch="${esc(e.id)}" aria-label="Watch ${esc(e.name)}'s run">${icon('watch', 18)}<span>Watch</span></button>`
      : e.replay ? '<em class="gf-bchanged">Job changed since</em>' : '<em class="gf-bnone">No replay</em>';
    return `<li class="gf-brow${e.mine ? ' mine' : ''}${e.rank && e.rank <= 3 ? ` top${e.rank}` : ''}">
      <b class="gf-brank">${e.rank ? `#${e.rank}` : '–'}</b>
      <span class="gf-bname"><b>${esc(e.name)}</b>${e.verified ? `<i class="gf-bver" aria-label="Verified account">${icon('verified', 16)}</i>` : ''}${e.mine ? '<small>You</small>' : ''}</span>
      ${starsRow(e.detail?.stars ?? e.score.a)}<span class="gf-bmoney">${money(e.detail?.spent ?? e.score.b)}</span><span class="gf-bdate">${esc(day(e.at))}</span>${watch}</li>`;
  };
  const w = app.windows.open({
    id: 'board', title: 'Leaderboard', size: 'wide', cls: 'gf-board',
    render(body) {
      const job = jobs[i], d = st.data, hash = levelHash(job), u = st.user, name = app.board.name, waiting = app.board.pending().length;
      const ch = app.chapters.find(c => c.id === job.chapter) || app.chapters[0], inCh = jobs.filter(j => j.chapter === job.chapter);
      const list = d?.entries || [], meOut = d?.me && !list.some(e => e.mine) ? d.me : null;
      body.innerHTML = `
        <div class="gf-bjob"><button type="button" class="gf-round" data-step="-1" aria-label="Previous job" ${i ? '' : 'disabled'}>${icon('back', 20)}</button>
          <div><small>${esc(ch.name)} · job ${inCh.indexOf(job) + 1}</small><b>${esc(job.name)}</b></div>
          <button type="button" class="gf-round" data-step="1" aria-label="Next job" ${i < jobs.length - 1 ? '' : 'disabled'}>${icon('next', 20)}</button></div>
        <div class="gf-seg gf-bfilter" role="group" aria-label="Who to show"><button type="button" data-verified="0" aria-pressed="${!st.verified}">Everyone${d ? ` <i>${d.total}</i>` : ''}</button><button type="button" data-verified="1" aria-pressed="${st.verified}">${icon('verified', 16)} Verified only${d ? ` <i>${d.totalVerified}</i>` : ''}</button></div>
        <div class="gf-byou">${u
    ? `<span>${icon('verified', 18)}<span>Signed in as <b>${esc(u.username || u.name)}</b>: your runs show the verified mark.</span></span>`
    : `<span>${icon('user', 18)}<span>${name ? `On this device you are <b>${esc(name)}</b>.` : 'Finish a job to put your name here.'}</span></span><span class="gf-byou-btns">${name ? '<button type="button" class="gf-mini" data-rename>Change name</button>' : ''}<button type="button" class="gf-mini gf-mini-on" data-signin>${icon('verified', 15)}Sign in</button></span>`}</div>
        ${waiting ? `<p class="gf-bwait">${icon('replay', 16)}${waiting === 1 ? 'One run is' : `${waiting} runs are`} waiting to be sent: they go up when the leaderboard can be reached.</p>` : ''}
        ${st.loading && !d ? '<p class="gf-bempty">Loading the leaderboard…</p>'
    : st.error ? `<div class="gf-bempty"><p>${esc(st.error)}</p><button type="button" class="gf-mid" data-retry>${icon('restart', 18)}<span>Try again</span></button></div>`
      : !list.length ? `<p class="gf-bempty">${st.verified ? 'No verified runs yet. Sign in and finish this job to be the first.' : 'No runs yet. Finish this job to be the first on the board.'}</p>`
        : `<ol class="gf-blist" aria-label="Best runs on ${esc(job.name)}">${list.map(e => row(e, job, hash)).join('')}${meOut ? `<li class="gf-bgap" aria-hidden="true">…</li>${row(meOut, job, hash)}` : ''}</ol>`}
        ${d?.me && st.verified && !d.me.verified ? '<p class="gf-bnote">Your own run is not verified: sign in before your next run to get the mark.</p>' : ''}
        <p class="gf-bnote">Ranked by stars, then the least money spent, then whoever did it first. One best run each.</p>`;
    },
  });
  w.el.addEventListener('click', async e => {                         // (on the window: its body is made anew at every redraw)
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.step) { i = Math.max(0, Math.min(jobs.length - 1, i + Number(b.dataset.step))); st.data = null; app.audio?.tick(); load(); return; }
    if (b.dataset.verified != null) { st.verified = b.dataset.verified === '1'; app.boardVerified = st.verified; app.audio?.tick(); load(); return; }
    if (b.hasAttribute('data-retry')) { load(); return; }
    if (b.hasAttribute('data-rename')) { const n = await askName(app, { now: app.board.name }); if (n) { app.board.flush(); load(); } return; }
    if (b.hasAttribute('data-signin')) { const u = await openSignIn({ game: 'girderfall', gameName: 'Girderfall' }); if (u) { app.board.flush(); load(); } return; }
    if (b.dataset.watch) {
      const entry = st.data?.entries.find(x => x.id === b.dataset.watch) || (st.data?.me?.id === b.dataset.watch ? st.data.me : null); if (!entry) return;
      b.disabled = true; b.querySelector('span').textContent = 'Loading…';
      const ok = await app.watchRun(jobs[i], entry);
      if (!ok && app.windows.find('board')) { b.disabled = false; b.querySelector('span').textContent = 'Watch'; }
    }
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
