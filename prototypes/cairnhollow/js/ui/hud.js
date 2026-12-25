// Cairnhollow — the play screen's frame: name and calendar, speed, the stores at a glance, the goal, alerts, the level
// picker, the bottom bar and its drawers (Dig, Rooms, Build), the confirm bar for a marked box, the hint line.
import { fmt } from '../../../../shared/format.js';
import { H, GROUND, SEASONS, levelName } from '../sim/consts.js';
import { icon } from './icons.js';
import { TOOLS } from '../client/tools.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const moodColour = m => m >= 70 ? '#82d68f' : m >= 50 ? '#d8d070' : m >= 32 ? '#ffb05a' : '#ff6a55';
export const moodWord = m => m >= 80 ? 'Delighted' : m >= 65 ? 'Happy' : m >= 50 ? 'Content' : m >= 35 ? 'Unhappy' : m >= 20 ? 'Miserable' : 'Breaking';
export function clock(day) { const d = Math.floor(day), h = (day % 1) * 24, hh = Math.floor(h), mm = Math.floor((h - hh) * 6) * 10; return { day: d, season: SEASONS[Math.floor(d / 6) % 4], text: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, dayOfSeason: (d % 6) + 1, year: Math.floor(d / 24) + 1 }; }

const BAR = [
  { id: 'dig', name: 'Dig', icon: 'pickaxe', key: 'G' }, { id: 'rooms', name: 'Rooms', icon: 'layers', key: 'T' }, { id: 'build', name: 'Build', icon: 'hammer', key: 'B' },
  { id: 'people', name: 'People', icon: 'users', key: 'P' }, { id: 'defend', name: 'Defend', icon: 'shield', key: 'V' }, { id: 'town', name: 'Town', icon: 'landmark', key: 'N' },
];
const KEYMAP = { KeyG: 'dig', KeyT: 'rooms', KeyB: 'build', KeyP: 'people', KeyV: 'defend', KeyN: 'town' };

export function createHud(app) {
  const M = app.mirror, root = document.getElementById('ui');
  root.innerHTML = `
    <div class="ch-top" data-top>
      <div class="ch-plate"><div class="ch-name"><b data-name></b><span data-cal></span></div>
        <div class="ch-speed" data-speed>
          <button data-s="0" aria-label="Pause">${icon('pause', 18)}</button><button data-s="1" aria-label="Normal speed">1×</button><button data-s="2" aria-label="Twice as fast">2×</button><button data-s="4" aria-label="Four times as fast">4×</button>
        </div></div>
      <div class="ch-chips" data-chips></div>
      <button class="ch-btn ch-icon ch-menu-btn" data-menu aria-label="Menu">${icon('menu', 22)}</button>
    </div>
    <button class="ch-goal" data-goal hidden></button>
    <button class="ch-alert" data-alert hidden></button>
    <div class="ch-levels" data-levels>
      <button data-lv="1" aria-label="Up a level">${icon('chevron-up', 24)}</button>
      <div class="lv" data-lvname></div><div class="dots" data-dots></div>
      <button data-lv="-1" aria-label="Down a level">${icon('chevron-down', 24)}</button>
    </div>
    <div class="ch-drawer" data-drawer hidden></div>
    <div class="ch-confirm" data-confirm hidden></div>
    <div class="ch-hintline" data-hint hidden></div>
    <nav class="ch-bar" data-bar>${BAR.map(b => `<button data-bar="${b.id}" aria-pressed="false"><kbd>${b.key}</kbd>${icon(b.icon, 24)}<span>${b.name}</span></button>`).join('')}</nav>`;
  const $ = s => root.querySelector(s);
  const top = $('[data-top]');
  let drawer = null;
  // the goal and alert sit under the top bar, placed from its measured height (lessons rule 14)
  const placeUnder = () => { const h = top.getBoundingClientRect().bottom + 6, gh = $('[data-goal]').hidden ? 0 : $('[data-goal]').offsetHeight + 6, ah = $('[data-alert]').hidden ? 0 : $('[data-alert]').offsetHeight + 6; $('[data-goal]').style.top = `${h}px`; $('[data-alert]').style.top = `${h + gh}px`; document.body.style.setProperty('--toast-top', `${h + gh + ah}px`); };
  new ResizeObserver(placeUnder).observe(top);
  // hint line style (kept here: small and only while a tool is on)
  Object.assign($('[data-hint]').style, { position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: `calc(var(--safe-b) + var(--bar-h) + 22px)`, padding: '6px 12px', borderRadius: '10px', background: 'rgba(20,16,12,.85)', color: '#eadcc0', fontSize: '13px', maxWidth: 'calc(100vw - 24px)', textAlign: 'center', pointerEvents: 'none' });

  root.addEventListener('click', (e) => {
    const s = e.target.closest('[data-s]'); if (s) { app.setSpeed(+s.dataset.s); app.audio.play('ui.click'); return; }
    if (e.target.closest('[data-menu]')) { app.gw.menu(); return; }
    const lv = e.target.closest('[data-lv]'); if (lv) { app.setLevel(app.level + +lv.dataset.lv); app.audio.play('ui.tab'); return; }
    const b = e.target.closest('[data-bar]'); if (b) { barPress(b.dataset.bar); return; }
    if (e.target.closest('[data-goal]')) { app.gw.goals(); return; }
    if (e.target.closest('[data-alert]')) { if (M.caravan && !M.people.some(p => (p.kind === 'raider' || p.kind === 'lurker' || p.kind === 'beast') && !p.gone) && !M.pendingRaid) app.gw.market(); else app.gw.defend(); return; }
    const ch = e.target.closest('[data-chip]'); if (ch) { ch.dataset.chip === 'people' ? app.gw.people() : app.gw.town(); return; }
    if (e.target.closest('[data-monuments]')) { app.gw.monuments(); return; }
    const t = e.target.closest('[data-tool]'); if (t) { pickTool(t.dataset.tool); return; }
    if (e.target.closest('[data-closedrawer]')) { openDrawer(null); return; }
  });
  function barPress(id) {
    app.audio.play('ui.click');
    if (id === 'dig' || id === 'rooms' || id === 'build') { openDrawer(drawer === id ? null : id); return; }
    openDrawer(null); app.tools.set(null);
    if (id === 'people') app.gw.people(); else if (id === 'defend') app.gw.defend(); else app.gw.town();
  }
  function pickTool(id) {
    if (id.startsWith('room:')) app.tools.room(id.slice(5));
    else if (id.startsWith('place:')) app.tools.place(id.slice(6));
    else app.tools.set(TOOLS[id]);
    openDrawer(null);
  }
  function openDrawer(id) {
    drawer = id;
    const el = $('[data-drawer]');
    el.hidden = !id;
    for (const b of root.querySelectorAll('[data-bar]')) b.setAttribute('aria-pressed', String(b.dataset.bar === id || (!id && isToolOf(b.dataset.bar))));
    if (!id) return;
    const head = (t) => `<h3>${t}<button class="ch-btn ch-icon ch-small" data-closedrawer aria-label="Close">${icon('x', 18)}</button></h3>`;
    const cur = app.tools.current()?.id;
    const tool = (tid, name, ic, sub, sw = '') => `<button class="ch-tool" data-tool="${tid}" aria-pressed="${cur === tid}">${sw ? `<i class="sw" style="background:${sw}"></i>` : icon(ic, 22)}<span class="t"><b>${esc(name)}</b><span>${esc(sub)}</span></span></button>`;
    if (id === 'dig') el.innerHTML = head('Dig') + `<div class="ch-tools">${['dig', 'stairs', 'cut', 'remove'].map(k => tool(k, TOOLS[k].name, TOOLS[k].icon, TOOLS[k].hint)).join('')}</div>`;
    if (id === 'rooms') el.innerHTML = head('Rooms') + `<div class="ch-tools">${Object.entries(app.data.rooms.kinds).map(([k, K]) => tool('room:' + k, K.name, K.icon, K.blurb, K.colour)).join('')}</div>`;
    if (id === 'build') {
      const F = app.data.furniture.items;
      const cost = c => Object.entries(c).map(([k, v]) => `${v} ${({ wood: 'wood', stone: 'stone', ore: 'ore', gold: 'gold', goods: 'goods', crops: 'crops' })[k]}`).join(', ');
      el.innerHTML = head('Build') + `<div class="ch-tools">${['wall', 'door', 'gate', 'floodgate', 'station'].map(k => tool(k, TOOLS[k].name, TOOLS[k].icon, TOOLS[k].hint)).join('')}</div>
        <h3 style="margin-top:12px">Monuments</h3><div class="ch-tools"><button class="ch-tool" data-monuments>${icon('landmark', 22)}<span class="t"><b>Raise a monument</b><span>Remember a founding, a battle, a wedding, someone gone</span></span></button></div>
        <h3 style="margin-top:12px">Furniture</h3><div class="ch-tools">${Object.entries(F).filter(([, f]) => !f.monument && !f.found).map(([k, f]) => tool('place:' + k, f.name, 'sofa', cost(f.cost))).join('')}</div>`;
    }
  }
  const isToolOf = (bar) => { const t = app.tools.current(); if (!t) return false; if (bar === 'rooms') return !!t.room; if (bar === 'build') return !!t.place || ['wall', 'door', 'gate', 'floodgate', 'station'].includes(t.id); if (bar === 'dig') return ['dig', 'stairs', 'cut', 'remove'].includes(t.id); return false; };

  let lastSig = '';
  function refresh() {
    if (!M.ready) return;
    const c = clock(M.day);
    $('[data-name]').textContent = M.name;
    $('[data-cal]').innerHTML = `${c.year > 1 ? `Year ${c.year}, ` : ''}${c.season}, day ${c.dayOfSeason} · ${c.text}${M.weather === 'storm' ? ' · Storm' : ''}`;
    for (const b of root.querySelectorAll('[data-s]')) b.setAttribute('aria-pressed', String(+b.dataset.s === app.speed));
    const cit = M.citizens(), pop = cit.length, mood = pop ? Math.round(cit.reduce((a, p) => a + (p.mood || 50), 0) / pop) : 0, st = M.stock;
    const food = (st.meals || 0) + (st.crops || 0);
    const chips = [
      ['people', 'users', `${pop}`, false, `People: ${pop} citizens, ${M.visitors().length} visitors. Mood ${mood} (${moodWord(mood)})`, moodColour(mood)],
      ['food', 'wheat', fmt(food), food < pop * 2, `Food: ${fmt(st.meals)} meals and ${fmt(st.crops)} mushrooms and grain`],
      ['drink', 'beer', fmt(st.drink), st.drink < pop * 2, `Ale: ${fmt(st.drink)}`],
      ['wood', 'tree-pine', fmt(st.wood), st.wood < 4, `Wood: ${fmt(st.wood)}`],
      ['stone', 'mountain', fmt(st.stone), false, `Stone: ${fmt(st.stone)}`],
      ['coins', 'coins', fmt(st.coins), false, `Coins: ${fmt(st.coins)}`],
    ];
    const sig = JSON.stringify(chips) + M.fame;
    if (sig !== lastSig) {
      lastSig = sig;
      $('[data-chips]').innerHTML = chips.map(([k, ic, v, low, tipText, col]) => `<button class="ch-chip${low ? ' low' : ''}" data-chip="${k}" data-tip="${esc(tipText)}">${icon(ic, 16)}${v}${col ? `<i class="ch-moodpip" style="background:${col}"></i>` : ''}</button>`).join('');
    }
    // the goal
    const g = M.goal, ge = $('[data-goal]');
    if (g) { ge.hidden = false; ge.innerHTML = `${icon('goal', 22)}<span><span class="n">Goal ${g.n} of ${g.of}</span><b>${esc(g.text)}</b>${g.target > 1 ? `<div class="bar"><i style="width:${Math.round(g.have / g.target * 100)}%"></i></div>` : ''}</span>`; }
    else ge.hidden = true;
    // alerts
    const al = $('[data-alert]');
    const foes = M.people.filter(p => (p.kind === 'raider' || p.kind === 'lurker') && !p.gone).length;
    const msg = !foes && !M.pendingRaid && M.caravan ? `${icon('store', 18)} A caravan from ${esc(M.caravan.from)} is trading` : foes ? `${icon('swords', 18)} ${foes} enemies in the valley` : M.pendingRaid ? `${icon('shield-alert', 18)} Raiders come at first light` : M.flood > 0 ? `${icon('waves', 18)} The river is flooding` : M.weather === 'storm' ? `${icon('cloud-lightning', 18)} Storm` : '';
    al.hidden = !msg; if (msg) al.innerHTML = msg;
    // levels
    $('[data-lvname]').innerHTML = app.level >= H - 1 ? 'Surface<small>all</small>' : `${levelName(app.level)}<small>${app.level < GROUND ? 'below' : app.level === GROUND ? 'valley' : 'above'}</small>`;
    $('[data-dots]').innerHTML = Array.from({ length: H }, (_, i) => H - 1 - i).map(y => `<i class="${y === app.level ? 'on' : ''}${y === GROUND ? ' ground' : ''}"></i>`).join('');
    placeUnder();
  }
  setInterval(refresh, 250);

  const api = {
    show() { refresh(); },
    refresh,
    toolChanged() { for (const b of root.querySelectorAll('[data-bar]')) b.setAttribute('aria-pressed', String(b.dataset.bar === drawer || isToolOf(b.dataset.bar))); },
    hint(t) { const el = $('[data-hint]'); el.hidden = !t || !$('[data-confirm]').hidden; el.textContent = t || ''; },
    askBar(c) {
      const el = $('[data-confirm]');
      if (!c) { el.hidden = true; $('[data-hint]').hidden = !$('[data-hint]').textContent || !app.tools.current(); return; }
      $('[data-hint]').hidden = true;
      el.hidden = false;
      el.innerHTML = `<div class="txt">${esc(c.text)}${c.sub ? `<small>${esc(c.sub)}</small>` : ''}</div>
        ${c.alt ? `<button class="ch-btn ch-small" data-calt ${c.ok ? '' : 'disabled'}>${esc(c.alt)}</button>` : ''}
        <button class="ch-btn ch-small ch-primary" data-cok ${c.ok ? '' : 'disabled'}>${icon('check', 18)}${esc(c.okLabel)}</button>
        <button class="ch-btn ch-small ch-icon" data-cno aria-label="Cancel">${icon('x', 18)}</button>`;
      el.querySelector('[data-cok]').onclick = c.onOk; el.querySelector('[data-cno]').onclick = c.onCancel;
      if (c.alt) el.querySelector('[data-calt]').onclick = c.onAlt;
    },
    onLog(l) {
      if (app.mode !== 'play') return;
      if (['bad', 'fight', 'goal', 'warn', 'good'].includes(l.kind)) app.toast(l.text, l.kind === 'bad' || l.kind === 'fight' ? 'bad' : l.kind === 'goal' || l.kind === 'good' ? 'good' : 'info', 4200);
    },
    key(e) {
      if (KEYMAP[e.code]) { barPress(KEYMAP[e.code]); return; }
      if (e.code === 'Space') { e.preventDefault(); app.setSpeed(app.speed ? 0 : 1); }
      else if (e.code === 'Digit1') app.setSpeed(1); else if (e.code === 'Digit2') app.setSpeed(2); else if (e.code === 'Digit3') app.setSpeed(4);
      else if (e.code === 'KeyR' || e.code === 'PageUp') app.setLevel(app.level + 1);
      else if (e.code === 'KeyF' || e.code === 'PageDown') app.setLevel(app.level - 1);
      else if (e.code === 'Escape') { if (!app.tools.escape()) { if (drawer) openDrawer(null); else app.gw.menu(); } }
    },
    closeDrawer: () => openDrawer(null),
  };
  return api;
}
