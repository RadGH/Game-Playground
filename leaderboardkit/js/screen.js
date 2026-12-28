// Leaderboard Kit — the board screen, generalised from Girderfall's (prototypes/girderfall/js/ui/board.js, R4-R5) and
// Tower City's. One window (UI Kit windows) any game opens with its own boards, measures and columns:
//   a board switcher (arrows, optional groups such as Jobs / Totals or Daily / Level and seed, the game's own buttons)
//   Global / This device · the measure ("rank by") · Everyone / Verified only (with counts)
//   you: signed in (verified mark) or your name on this device, Change name, Sign in — or, not joined, Join + what's shared
//   the top 50 with your row highlighted (and under the list when below), "beat X by N to move up", runs waiting
// Everything is a <button>: controller (UI Kit pad nav), keys and touch work the same.
//
//   openBoardScreen(lb, ui, {
//     id: 'crown',                                         // the board to open on
//     nav: { label: id => ({ small, big }), step: (id, n) => id | null, groups: [[group, label]], groupOf: id => group, enter: (group, id) => id },
//     measures: id => [{ id: 'time', label: 'Time', ranked: 'Ranked by …', beat: (up, me) => html }],   // [] = no choice (a sum board)
//     columns: id => [{ label: 'Time', cell: e => html, width: '70px', narrow: true, sub: true }],     // narrow: hidden on a phone;
//                                                          // sub: on a phone, shown small under the name instead
//                                                          // (sub: 'people' adds that word after the number there)
//     device: id => html,                                  // This device: the game's own runs
//     empty: (id, { verified }) => text, note: (id, by) => text,
//     actions: id => [{ id: 'play', label: 'Play it', icon: 'next', primary: true }], onAction: (action, id, ctl) => {},
//     prefs: {}                                            // kept between openings (where, by, verified, group)
//   })   -> the window (ctl.go(id) switches board, ctl.reload(), ctl.close())
import { openSignIn } from '../../shared/rgs-signin.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const day = iso => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }) : ''; };
const asList = (v, id) => (typeof v === 'function' ? v(id) : v) || [];

/** The grid columns for a row: rank, name, the game's columns, date. `narrow` = the phone's (narrow columns left out). */
export function gridColumns(cols, { narrow = false, date = true } = {}) {
  return ['40px', 'minmax(0, 1fr)', ...cols.filter(c => !(narrow && (c.narrow || c.sub))).map(c => c.width || '64px'), ...(date && !narrow ? ['64px'] : [])].join(' ');
}

export function openBoardScreen(lb, ui, o) {
  const { windows } = ui, icon = ui.icon;
  windows.find('lb-board')?.close();                                   // (one listener: a fresh window each time)
  let id = o.id;
  const nav = o.nav || {}, pref = o.prefs || (lb.boardPrefs ||= {});
  pref.where ||= 'global'; pref.verified ??= false;
  const st = { data: null, error: '', loading: true, user: undefined, ask: 0, busy: '' };
  const measures = () => asList(o.measures, id);
  const by = () => { const m = measures(); if (!m.length) return 'score'; if (!m.some(x => x.id === pref.by)) pref.by = m[0].id; return pref.by; };
  const alive = () => !!windows.find('lb-board');
  const load = async () => {
    const ask = ++st.ask; st.loading = true; st.error = ''; w.render();
    if (pref.where === 'device') { st.loading = false; st.user = await lb.user(); if (ask === st.ask && alive()) w.render(); return; }
    try { const [d, u] = await Promise.all([lb.list(id, { verified: pref.verified, by: by() }), lb.user()]); if (ask !== st.ask) return; st.data = d; st.user = u; }
    catch (e) { if (ask !== st.ask) return; st.data = null; st.error = e.code === 'network' ? "Couldn't reach the leaderboard. Check your connection and try again." : e.message || 'The leaderboard could not be loaded.'; st.user = await lb.user(); }
    st.loading = false; if (alive()) w.render();
  };
  const seg = (attr, list, now, label) => `<div class="lb-seg" role="group" aria-label="${esc(label)}">${list.map(([v, t]) => `<button type="button" ${attr}="${esc(v)}" aria-pressed="${String(v) === String(now)}">${t}</button>`).join('')}</div>`;
  const cols = () => asList(o.columns, id);
  const rowHtml = e => `<li class="lb-row${e.mine ? ' mine' : ''}${e.rank && e.rank <= 3 ? ` top${e.rank}` : ''}">
      <b class="lb-rank">${e.rank || '–'}</b>
      <span class="lb-name"><span class="lb-nm"><b>${esc(e.name)}</b>${e.verified ? `<i class="lb-ver" aria-label="Verified account">${icon('verified', 15)}</i>` : ''}${e.mine ? '<small>You</small>' : ''}</span>${cols().some(c => c.sub) ? `<span class="lb-sub">${cols().filter(c => c.sub).map(c => `<span>${c.cell(e)}${typeof c.sub === 'string' ? `&nbsp;${esc(c.sub)}` : ''}</span>`).join('')}</span>` : ''}</span>
      ${cols().map(c => `<span class="lb-cell${c.narrow || c.sub ? ' lb-wide-only' : ''}${c.cls ? ` ${c.cls}` : ''}">${c.cell(e)}</span>`).join('')}<span class="lb-cell lb-date lb-wide-only">${esc(day(e.at))}</span></li>`;
  const head = () => `<li class="lb-row lb-head" aria-hidden="true"><b class="lb-rank">#</b><span class="lb-name">Name</span>${cols().map(c => `<span class="lb-cell${c.narrow || c.sub ? ' lb-wide-only' : ''}${c.cls ? ` ${c.cls}` : ''}">${esc(c.label)}</span>`).join('')}<span class="lb-cell lb-date lb-wide-only">Date</span></li>`;

  const you = () => {
    const u = st.user, name = lb.name;
    if (!lb.joined) {
      const waiting = lb.pending().length;
      return `<div class="lb-joinbar"><span>${icon('shield', 20)}<span><b>You are not on the leaderboard.</b> ${waiting ? `${waiting === 1 ? 'One run is' : `${waiting} runs are`} kept on this device` : 'Your runs stay on this device'} until you join. Nothing is shared before then.</span></span>
        <span class="lb-btns"><button type="button" class="lb-mini" data-lb="privacy">${icon('info', 15)}What's shared</button><button type="button" class="lb-mini lb-on" data-lb="join">${icon('check', 15)}Join</button></span></div>`;
    }
    return `<div class="lb-you">${u
      ? `<span>${icon('verified', 18)}<span>Signed in as <b>${esc(u.username || u.name)}</b>: your runs show the verified mark.</span></span>`
      : `<span>${icon('user', 18)}<span>${name ? `On this device you are <b>${esc(name)}</b>.` : 'Finish a run to put your name here.'}</span></span><span class="lb-btns">${name ? `<button type="button" class="lb-mini" data-lb="rename">${icon('pencil', 15)}Change name</button>` : ''}<button type="button" class="lb-mini lb-on" data-lb="signin">${icon('verified', 15)}Sign in</button></span>`}</div>`;
  };
  const switcher = () => {
    const L = nav.label ? nav.label(id) : { small: '', big: id }, prev = nav.step?.(id, -1), next = nav.step?.(id, 1), acts = asList(o.actions, id);
    return `${nav.groups?.length ? seg('data-lb-group', nav.groups, nav.groupOf?.(id), 'Which boards') : ''}
      <div class="lb-pick">${nav.step ? `<button type="button" class="lb-round" data-lb-step="-1" aria-label="Previous board" ${prev ? '' : 'disabled'}>${icon('back', 20)}</button>` : ''}
        <div><small>${esc(L.small || '')}</small><b>${esc(L.big || '')}</b></div>
        ${nav.step ? `<button type="button" class="lb-round" data-lb-step="1" aria-label="Next board" ${next ? '' : 'disabled'}>${icon('next', 20)}</button>` : ''}</div>
      ${acts.length ? `<div class="lb-acts">${acts.map(a => `<button type="button" class="lb-mini${a.primary ? ' lb-on' : ''}" data-lb-act="${esc(a.id)}">${a.icon ? icon(a.icon, 15) : ''}${esc(a.label)}</button>`).join('')}</div>` : ''}`;
  };
  const global = () => {
    const d = st.data, list = d?.entries || [], meOut = d?.me && !list.some(e => e.mine) ? d.me : null, ms = measures(), m = ms.find(x => x.id === by());
    const waiting = lb.joined ? lb.pending().length : 0;
    const c = cols(), style = `--lb-cols: ${gridColumns(c)}; --lb-cols-n: ${gridColumns(c, { narrow: true })}`;
    return `${ms.length > 1 ? seg('data-lb-by', ms.map(x => [x.id, esc(x.label)]), by(), 'Rank by') : ''}
      <div class="lb-seg" role="group" aria-label="Who to show"><button type="button" data-lb-verified="0" aria-pressed="${!pref.verified}">Everyone${d ? ` <i>${d.total}</i>` : ''}</button><button type="button" data-lb-verified="1" aria-pressed="${pref.verified}">${icon('verified', 16)} Verified only${d ? ` <i>${d.totalVerified}</i>` : ''}</button></div>
      ${you()}
      ${waiting ? `<p class="lb-wait">${icon('wait', 16)}${waiting === 1 ? 'One run is' : `${waiting} runs are`} waiting to be sent: they go up when the leaderboard can be reached.</p>` : ''}
      ${st.loading && !d ? '<p class="lb-empty">Loading the leaderboard…</p>'
    : st.error ? `<div class="lb-empty"><p>${esc(st.error)}</p><button type="button" class="lb-mid" data-lb="retry">${icon('restart', 18)}<span>Try again</span></button></div>`
      : !list.length ? `<p class="lb-empty">${esc(o.empty ? o.empty(id, { verified: pref.verified }) : pref.verified ? 'No verified runs yet. Sign in and finish a run to be the first.' : 'No runs yet. Be the first on this board.')}</p>`
        : `<ol class="lb-list" aria-label="Best runs" style="${style}">${head()}${list.map(rowHtml).join('')}${meOut ? `<li class="lb-gap" aria-hidden="true">…</li>${rowHtml(meOut)}` : ''}</ol>`}
      ${d?.above && d?.me && m?.beat ? (t => (t ? `<p class="lb-up">${icon('trophy', 15)}<span>${t}</span></p>` : ''))(m.beat(d.above, d.me)) : ''}
      ${d?.me && pref.verified && !d.me.verified ? '<p class="lb-note">Your own run is not verified: sign in before your next run to get the mark.</p>' : ''}
      <p class="lb-note">${esc(o.note ? o.note(id, by()) : `${m?.ranked || ''} One best run each.`.trim())}</p>`;
  };
  const w = windows.open({
    id: 'lb-board', title: o.title || 'Leaderboard', size: 'wide', cls: `lb-board${o.cls ? ` ${o.cls}` : ''}`,
    render(body) {
      body.innerHTML = `${switcher()}
        ${seg('data-lb-where', [['global', `${icon('globe', 15)} Global`], ['device', `${icon('device', 15)} This device`]], pref.where, 'Whose runs')}
        ${pref.where === 'global' ? global() : `<div class="lb-device">${o.device ? o.device(id) : '<p class="lb-empty">No runs on this device yet.</p>'}</div>`}`;
    },
    onClose: () => { off(); o.onClose?.(); },
  });
  const off = lb.onChange(() => { if (alive()) { st.data = null; load(); } });
  const ctl = {
    get id() { return id; }, window: w,
    go(n) { if (!n || n === id) return; id = n; st.data = null; load(); },
    reload: () => load(),
    close: () => w.close(),
  };
  w.el.addEventListener('click', async e => {                          // (on the window: its body is made anew at every redraw)
    const b = e.target.closest('button'); if (!b || b.disabled || !w.el.contains(b)) return;
    const set = (k, v) => { pref[k] = v; st.data = null; ui.tick?.(); load(); };
    if (b.dataset.lbStep) { const n = nav.step?.(id, Number(b.dataset.lbStep)); if (n) { ui.tick?.(); ctl.go(n); } return; }
    if (b.dataset.lbGroup) { const n = nav.enter?.(b.dataset.lbGroup, id); if (n) { ui.tick?.(); ctl.go(n); } return; }
    if (b.dataset.lbWhere) return set('where', b.dataset.lbWhere);
    if (b.dataset.lbBy) return set('by', b.dataset.lbBy);
    if (b.dataset.lbVerified != null) return set('verified', b.dataset.lbVerified === '1');
    if (b.dataset.lbAct) { o.onAction?.(b.dataset.lbAct, id, ctl); return; }
    switch (b.dataset.lb) {
      case 'retry': load(); return;
      case 'join': { const r = await lb.join({ from: 'board' }); if (r.ok) ui.joined?.(r); load(); return; }
      case 'privacy': ui.openPrivacy?.(); return;
      case 'rename': { const n = await ui.askName({ now: lb.name }); if (n) load(); return; }
      case 'signin': { const u = await (ui.signIn ? ui.signIn() : openSignIn({ game: lb.game, gameName: lb.gameName })); if (u) { await lb.signedIn(); load(); } return; }
      default: o.onClick?.(b, id, ctl);
    }
  });
  load();
  return Object.assign(w, { ctl });
}
