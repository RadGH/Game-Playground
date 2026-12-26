// Tower City leaderboards (shared/rgs-board.js; the server's rule in rads-game-server api/src/boards.js "towercity").
// One board per level and seed ("r1-plain-sunny42") and one per day's challenge ("r1-daily-20261226"); the "r1-" is the
// rules' round (queue.js BOARD_ROUND): R1 widened the levels, so its runs start fresh boards. Ranked by Height (the
// headline: the tallest tower standing at the end), People, Score or Least damage; Everyone or Verified only (signed-in
// players carry the mark); Global or This device. Free play (a random seed) has no board: its runs are on This device.
import { fmt } from '../../../../shared/format.js';
import { openSignIn } from '../../../../shared/rgs-signin.js';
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

export function openBoard(app, boardId) {
  app.windows.find('board')?.close();
  const pref = app.boardPrefs ||= { where: 'global', by: 'height', verified: false };
  let id = boardId || app.daily.key;
  const st = { data: null, error: '', loading: true, user: undefined, ask: 0 };
  const load = async () => {
    const ask = ++st.ask; st.loading = true; st.error = ''; w.render();
    if (pref.where === 'device') { st.loading = false; st.user = await app.board.user(); if (ask === st.ask) w.render(); return; }
    try { const [d, u] = await Promise.all([app.board.list(id, { verified: pref.verified, by: pref.by }), app.board.user()]); if (ask !== st.ask) return; st.data = d; st.user = u; }
    catch (e) { if (ask !== st.ask) return; st.data = null; st.error = e.code === 'network' ? "Couldn't reach the leaderboard. Check your connection and try again." : e.message || 'The leaderboard could not be loaded.'; st.user = await app.board.user(); }
    st.loading = false; if (app.windows.find('board')) w.render();
  };
  const seg = (attr, list, now, label) => `<div class="ll-seg ll-bfilter" role="group" aria-label="${label}">${list.map(([v, t]) => `<button type="button" ${attr}="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;
  const head = () => `<li class="ll-brow ll-bhead" aria-hidden="true"><b class="ll-brank">#</b><span class="ll-bname">Name</span><span class="ll-bh">Height</span><span class="ll-bp">People</span><span class="ll-bs">Score</span><span class="ll-bd">Damage</span><span class="ll-bdate">Date</span></li>`;
  const row = e => `<li class="ll-brow${e.mine ? ' mine' : ''}${e.rank && e.rank <= 3 ? ` top${e.rank}` : ''}"><b class="ll-brank">${e.rank || '–'}</b>
      <span class="ll-bname"><b>${esc(e.name)}</b>${e.verified ? `<i class="ll-bver" aria-label="Verified account">${icon('verified', 15)}</i>` : ''}${e.mine ? '<small>You</small>' : ''}</span>
      <span class="ll-bh">${m1(e.detail?.height)}</span><span class="ll-bp">${n0(e.detail?.pop)}</span><span class="ll-bs">${n0(e.detail?.points)}</span><span class="ll-bd">${n0(e.detail?.damage)}</span><span class="ll-bdate">${esc(day(e.at))}</span></li>`;
  const device = () => {
    const b = app.save.best[id] || {}, card = (m, label, val) => `<li><small>Best ${label}</small><b>${b[m] ? val(b[m]) : '–'}</b>${b[m] ? `<em>${esc(day(new Date(b[m].at).toISOString()))}</em>` : ''}</li>`;
    return Object.keys(b).length ? `<ul class="ll-bdev">${card('height', 'height', r => m1(r.height))}${card('pop', 'people', r => n0(r.pop))}${card('score', 'score', r => n0(r.points))}${card('damage', 'least damage', r => n0(r.damage))}</ul>` : '<p class="ll-bempty">No runs on this board on this device yet.</p>';
  };
  const w = app.windows.open({
    id: 'board', title: 'Leaderboards', size: 'wide', cls: 'll-board',
    render(body) {
      const B = parseBoard(id) || { kind: 'daily', date: app.daily.date }, d = st.data, u = st.user, name = app.board.name, waiting = app.board.pending().length;
      const lv = B.kind === 'daily' ? app.book.levels.find(l => l.id === app.dailyLevel(B.date)) : app.book.levels.find(l => l.id === B.level);
      const list = d?.entries || [], meOut = d?.me && !list.some(e => e.mine) ? d.me : null;
      body.innerHTML = `
        ${seg('data-kind', [['daily', `${icon('calendar', 15)} Daily`], ['seed', `${icon('seed', 15)} Level and seed`]], B.kind, 'Which boards')}
        <div class="ll-bpick">
          <button type="button" class="ll-round" data-step="-1" aria-label="${B.kind === 'daily' ? 'The day before' : 'The level before'}" ${B.kind === 'daily' || app.book.levels.indexOf(lv) > 0 ? '' : 'disabled'}>${icon('back', 20)}</button>
          <div><small>${B.kind === 'daily' ? `Daily challenge · ${esc(dateName(B.date))}` : `Seed “${esc(B.key)}”`}</small><b>${esc(lv?.name || '')}</b></div>
          <button type="button" class="ll-round" data-step="1" aria-label="${B.kind === 'daily' ? 'The day after' : 'The next level'}" ${B.kind === 'daily' ? (B.date < app.daily.date ? '' : 'disabled') : (app.book.levels.indexOf(lv) < app.book.levels.length - 1 ? '' : 'disabled')}>${icon('next', 20)}</button>
          ${B.kind === 'seed' ? `<button type="button" class="ll-mini" data-seed>${icon('seed', 15)}Seed</button>` : ''}
          <button type="button" class="ll-mini ll-mini-on" data-play>${icon('play', 15)}Play it</button>
        </div>
        ${seg('data-where', [['global', `${icon('globe', 15)} Global`], ['device', `${icon('device', 15)} This device`]], pref.where, 'Whose runs')}
        ${pref.where === 'global' ? `${seg('data-by', BY, pref.by, 'Rank by')}
          <div class="ll-seg ll-bfilter" role="group" aria-label="Who to show"><button type="button" data-verified="0" aria-pressed="${!pref.verified}">Everyone${d ? ` <i>${n0(d.total)}</i>` : ''}</button><button type="button" data-verified="1" aria-pressed="${pref.verified}">${icon('verified', 16)} Verified only${d ? ` <i>${n0(d.totalVerified)}</i>` : ''}</button></div>
          <div class="ll-byou">${u ? `<span>${icon('verified', 18)}<span>Signed in as <b>${esc(u.username || u.name)}</b>: your runs carry the verified mark.</span></span>`
    : `<span>${icon('user', 18)}<span>${name ? `On this device you are <b>${esc(name)}</b>.` : 'Finish a run on a seed or the daily challenge to put your name here.'}</span></span><span class="ll-byou-btns">${name ? '<button type="button" class="ll-mini" data-rename>Change name</button>' : ''}<button type="button" class="ll-mini ll-mini-on" data-signin>${icon('verified', 15)}Sign in</button></span>`}</div>
          ${waiting ? `<p class="ll-bwait">${icon('globe', 16)}${waiting === 1 ? 'One run is' : `${n0(waiting)} runs are`} waiting to be sent: they go up when the leaderboard can be reached.</p>` : ''}
          ${st.loading && !d ? '<p class="ll-bempty">Loading the leaderboard…</p>'
    : st.error ? `<div class="ll-bempty"><p>${esc(st.error)}</p><button type="button" class="ll-mid" data-retry>${icon('restart', 18)}<span>Try again</span></button></div>`
      : !list.length ? `<p class="ll-bempty">${pref.verified ? 'No verified runs yet. Sign in and finish a run to be the first.' : 'No runs yet. Play it to be the first on this board.'}</p>`
        : `<ol class="ll-blist" aria-label="Best runs">${head()}${list.map(row).join('')}${meOut ? `<li class="ll-bgap" aria-hidden="true">…</li>${row(meOut)}` : ''}</ol>`}
          ${d?.above && d?.me ? `<p class="ll-bup">${icon('trophy', 15)}<span>Beat <b>${esc(d.above.name)}</b>${pref.by === 'height' ? ` (${m1(d.above.detail?.height)})` : pref.by === 'pop' ? ` (${n0(d.above.detail?.pop)} people)` : pref.by === 'score' ? ` (${n0(d.above.detail?.points)} points)` : ` (${n0(d.above.detail?.damage)} damage)`} to move up.</span></p>` : ''}
          <p class="ll-bnote">${RANKED[pref.by]} One best run each.</p>` : device()}`;
    },
  });
  w.el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const set = (k, v) => { pref[k] = v; st.data = null; app.audio?.tick(); load(); };
    const B = parseBoard(id) || { kind: 'daily', date: app.daily.date };
    if (b.dataset.kind) { id = b.dataset.kind === 'daily' ? app.daily.key : boardId(app.save.last.level || 'plain', app.save.last.seed || 'open'); st.data = null; load(); return; }
    if (b.dataset.step) { const n = Number(b.dataset.step); if (B.kind === 'daily') id = boardId('daily', shiftDay(B.date, n)); else { const i = app.book.levels.findIndex(l => l.id === B.level), nx = app.book.levels[Math.max(0, Math.min(app.book.levels.length - 1, i + n))]; id = boardId(nx.id, B.key); } st.data = null; app.audio?.tick(); load(); return; }
    if (b.hasAttribute('data-seed')) { const t = await askText({ title: 'Which seed?', text: 'Letters and numbers, up to 12. Everyone on the same level and seed gets the same pieces and wind.', value: B.key, placeholder: 'e.g. sunny42', maxLength: 24 }); const c = cleanSeed(t); if (c) { id = boardId(B.level, c.key); st.data = null; load(); } return; }
    if (b.hasAttribute('data-play')) { app.windows.closeAll(); if (B.kind === 'daily') { if (B.date === app.daily.date) app.act('daily'); else app.startRun({ level: app.dailyLevel(B.date), seed: app.dailySeed(B.date), mode: 'daily', key: boardId('daily', B.date), board: boardId('daily', B.date) }); } else app.startRun({ level: B.level, seedKey: B.key, mode: 'seed' }); return; }
    if (b.dataset.where) return set('where', b.dataset.where);
    if (b.dataset.by) return set('by', b.dataset.by);
    if (b.dataset.verified != null) return set('verified', b.dataset.verified === '1');
    if (b.hasAttribute('data-retry')) { load(); return; }
    if (b.hasAttribute('data-rename')) { const n = await askName(app, { now: app.board.name }); if (n) { app.board.flush(); load(); } return; }
    if (b.hasAttribute('data-signin')) { const u = await openSignIn({ game: 'towercity', gameName: 'Tower City' }); if (u) { app.user = u; app.board.flush(); load(); } }
  });
  load();
  return w;
}

/** The name for the leaderboard on this device: typed once, checked by the server. Resolves the name or null. */
export function askName(app, { now = '', why = '' } = {}) {
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (done) return; done = true; app.windows.find('boardname')?.close(); resolve(v); };
    const w = app.windows.open({
      id: 'boardname', title: 'Your name on the leaderboard', size: 'narrow', cls: 'll-bname-win', onClose: () => finish(null),
      render(body) {
        body.innerHTML = `<form class="ll-bform" novalidate><p>${esc(why || 'Shown next to your runs. 3 to 20 letters or numbers; kept on this device.')}</p>
          <input class="uk-input" name="name" type="text" maxlength="20" autocomplete="nickname" spellcheck="false" value="${esc(now)}" aria-label="Your name" placeholder="Your name">
          <p class="ll-berr" role="alert" aria-live="polite"></p>
          <div class="ll-rbtns"><button type="button" class="ll-mid" data-cancel>${icon('x', 18)}<span>Not now</span></button><button type="submit" class="ll-mid ll-go-btn">${icon('check', 18)}<span>Save</span></button></div>
          <p class="ll-bnote">${icon('verified', 15)} Signed-in players use their account name and get the verified mark.</p></form>`;
        const form = body.querySelector('form'), input = body.querySelector('input'), err = body.querySelector('.ll-berr');
        body.querySelector('[data-cancel]').onclick = () => finish(null);
        form.onsubmit = async ev => { ev.preventDefault(); err.textContent = 'Checking…'; const c = await app.board.checkName(input.value); if (!c.ok) { err.textContent = c.message; input.focus(); return; } app.board.setName(c.name); finish(c.name); };
        setTimeout(() => input.focus(), 60);
      },
    });
    if (!w) finish(null);
  });
}
