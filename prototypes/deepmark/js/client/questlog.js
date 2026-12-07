// Deepmark — the quest log (round D5; J, the menu, the world map). One window: the quests you can hand in, the ones under
// way, the ones you could take, and the finished ones on the left; the chosen quest on the right — who gave it and where,
// the goal with a tick when it is met, where to go (its place, levels and whether the way is open), who to tell, and the
// reward (choose one of N pieces made for your class, or the plain option, plus gold and experience). "Show on the map"
// opens the world map, where the same marks stand on each place. Data: js/rules/quests.js questLog.
//
//   const L = createQuestLog(app)   L.open(questId?)
import { fmt } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { questLog } from '../rules/quests.js';
import { placeOf, zoneState } from '../rules/zones.js';

const GROUPS = [
  { state: 'done', title: 'Ready to hand in' },
  { state: 'active', title: 'Under way' },
  { state: 'available', title: 'Offered' },
  { state: 'rewarded', title: 'Finished' },
];
const CHIP = { done: 'Hand in', active: 'Under way', available: 'Offered', rewarded: 'Finished' };
const KIND = { clear: 'Clear a dungeon', slay: 'Slay a named foe', item: 'Recover an item', free: 'Free a captive' };

export function createQuestLog(app) {
  let sel = null;
  const placeName = id => placeOf(app.D, id)?.name || id;
  const who = id => app.talkData?.[id]?.name || id;
  function detail(r) {
    const q = r.q, char = app.play?.char || app.char;
    const P = placeOf(app.D, q.target?.zone);
    const st = q.target?.zone ? zoneState(app.D, char, q.target.zone) : { state: 'open' };
    const lv = P?.levels ? (P.levels[0] === P.levels[1] ? `level ${fmt(P.levels[0])}` : `levels ${fmt(P.levels[0])}-${fmt(P.levels[1])}`) : '';
    const met = r.state === 'done' || r.state === 'rewarded';
    const R = q.reward;
    return `<article class="dm-ql-card">
      <header><p class="dm-ql-kind">${esc(KIND[q.kind] || 'Task')}</p><h3>${esc(q.name)}</h3>
        <p class="dm-ql-from">From <b>${esc(who(q.giver))}</b>, ${esc(placeName(q.place))}</p></header>
      <section class="dm-ql-goal${met ? ' dm-ql-met' : ''}"><span class="dm-ql-tick" aria-hidden="true"></span><p>${esc(q.goal)}</p></section>
      <dl class="dm-ql-facts">
        ${P ? `<dt>Where</dt><dd>${esc(P.name)}${lv ? ` · ${esc(lv)}` : ''}${st.state !== 'open' ? `<small>${esc(st.why || 'Not open yet.')}</small>` : ''}</dd>` : ''}
        <dt>${r.state === 'rewarded' ? 'Handed in to' : 'Hand in to'}</dt><dd>${esc(who(r.handTo))}, ${esc(placeName(r.handPlace || q.place))}</dd>
        <dt>Reward</dt><dd>Choose one of ${fmt(R.choices)} pieces made for your class (or a plain reward)<small>${fmt(R.gold)} gold and ${fmt(R.xp)} experience besides</small></dd>
      </dl>
      <p class="dm-ql-state dm-ql-${esc(r.state)}">${esc(r.state === 'done' ? `Done — go back to ${who(r.handTo)}.` : r.state === 'active' ? 'Not done yet.' : r.state === 'available' ? `Talk to ${who(q.giver)} to take it.` : 'Finished.')}</p>
    </article>`;
  }
  function open(id = null) {
    if (id) sel = id;
    app.windows.open({
      id: 'quests', title: 'Quests', size: 'wide', cls: 'dm-questwin', foot: () => {},
      render(body, t, w) {
        const rows = questLog(app.D, app.TOWN, app.play?.char || app.char);
        if (!rows.some(r => r.q.id === sel)) sel = (rows.find(r => r.state === 'done') || rows.find(r => r.state === 'active') || rows[0])?.q.id || null;
        const cur = rows.find(r => r.q.id === sel);
        const list = GROUPS.map(g => { const rs = rows.filter(r => r.state === g.state); return rs.length ? `<h4 class="dm-ql-group">${esc(g.title)}</h4>${rs.map(r => `<button type="button" class="dm-ql-row dm-ql-${esc(r.state)}${r.q.id === sel ? ' dm-sel' : ''}" data-ql="${esc(r.q.id)}"><span class="dm-ql-mark" aria-hidden="true">${r.state === 'done' ? '?' : r.state === 'available' ? '!' : ''}</span><span class="dm-ql-name">${esc(r.q.name)}<small>${esc(placeName(r.q.target?.zone || r.q.place))}</small></span><em>${esc(CHIP[r.state])}</em></button>`).join('')}` : ''; }).join('');
        body.innerHTML = `<div class="dm-ql">${rows.length ? `<section class="dm-ql-list">${list}</section><section class="dm-ql-side">${cur ? detail(cur) : ''}</section>` : '<p class="dm-empty-note">No quests yet. Reeve Aldous by the well in Millbridge has work for you.</p>'}</div>`;
        if (w.footEl) w.footEl.innerHTML = '<button type="button" class="dm-btn" data-qlmap>Show on the map</button>';
      },
    });
  }
  document.addEventListener('click', e => {
    const r = e.target.closest('.dm-questwin [data-ql]');
    if (r) { sel = r.dataset.ql; const w = app.windows.find('quests'); w?.render(); if (innerWidth <= 700) w?.body?.querySelector('.dm-ql-side')?.scrollIntoView?.({ block: 'nearest' }); return; }
    if (e.target.closest('.dm-questwin [data-qlmap]')) { app.windows.find('quests')?.close(); app.map?.(); }
  });
  return { open };
}
