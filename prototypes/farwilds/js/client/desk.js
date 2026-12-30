// Far Wilds C5 — the computer's HUD (owner 12-28: "improve desktop UI elements"; phone stays first, so none of this
// shows on a phone or a touch screen: the body class fw-desk is on only with keys + mouse or a controller on a screen at
// least DESK_W wide). What it adds:
//   * the action bar along the bottom: Attack, Skill, Dodge, Ultimate, Use, Drink — then Bag, Map, Menu — each with its
//     icon (the spell it casts for Skill / Ultimate), its word for the moment (Mine, Chop, Climb, Glide, "Talk: Bram"),
//     the key or controller button that does it (the player's own bindings, read live: rebinding shows at once), the
//     Skill's wait as a sweep, the Ultimate's charge as a fill, combo pips on Attack;
//   * hover tooltips in a designed panel just above the slot (never a browser title tooltip, never over the middle of the
//     view): what it does, the spell's name, the keys and buttons;
//   * a bigger corner map, a wider frame, and windows as a side panel on the right (css: body.fw-desk);
//   * hints by the device in hand: the bar shows keys with keys + mouse, controller buttons with a controller.
//
//   const desk = createDesk(app)   desk.update(dt)   desk.on   desk.state()
import { keyName, padName } from '../../../../uikit/js/bindings.js';
import { esc } from '../../../../uikit/js/windows.js';
import { spellIcon } from '../../../oathwild/js/client/ui/icons.js';
import { fmt } from '../../../../shared/format.js';
import { icon } from './icons.js';
import { PLAY_KEYS } from './controls.js';

export const DESK_W = 900;
const SLOTS = [
  { id: 'attack', name: 'Attack', ico: 'attack', tip: 'Tap: a swing. Every third swing in a row is your class finisher. Hold: a heavy blow. With nothing to fight it gathers: mine, chop, pick, skin.' },
  { id: 'skill', name: 'Skill', ico: 'skill', tip: 'Tap: your quick spell at the nearest foe. Hold: aim your big spell, let go to cast.' },
  { id: 'hold', name: 'Hold', ico: 'skill', tip: 'Hold the Skill button to aim this one, let go to cast. It lands where you put the mark.' },
  { id: 'jump', name: 'Jump', ico: 'jump', tip: 'Jump. In the air: open the glider. At a wall: climb.' },
  { id: 'dodge', name: 'Dodge', ico: 'dodge', tip: 'A quick dodge in your class style: nothing can hit you.' },
  { id: 'ult', name: 'Ultimate', ico: 'ult', tip: 'Fills from hits, kills and hurts. When the bar is full, it is ready.' },
  { id: 'use', name: 'Use', ico: 'talk', tip: 'Talk, trade, read the board, rest, light a waystone, feed or ride an animal, take a boat.' },
  { id: 'mount', name: 'Mount', ico: 'ride', tip: 'Call your mount and ride, wherever you are. Again: get off. A stable master sells you a horse.' },
  { id: 'portal', name: 'Home', ico: 'portal', tip: 'A portal to your base (Hearthstead without one), and back to where you were.', act: 'portal' },
  { id: 'potion', name: 'Drink', ico: 'flask', tip: 'Drink the best draught of the chosen kind from your belt.' },
  { sep: true },
  { id: 'bag', name: 'Bag', ico: 'bag', tip: 'Your gear and your bag.', act: 'bag' },
  { id: 'map', name: 'Map', ico: 'map', tip: 'The map: towns, waystones, bounties, dungeons and world events.', act: 'map' },
  { id: 'menu', name: 'Menu', ico: 'menu', tip: 'Settings, Graphics, Controls, What’s new and more.', act: 'menu' },
];

export function createDesk(app) {
  const root = document.getElementById('hud');
  const bar = document.createElement('div');
  bar.className = 'fw-abar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Actions');
  bar.innerHTML = SLOTS.map(s => (s.sep ? '<i class="fw-ab-sep"></i>' : `<button type="button" class="fw-ab fw-ab-${s.id}" data-ab="${s.id}" aria-label="${esc(s.name)}">
      <span class="fw-ab-ico" data-abico>${icon(s.ico, 26)}</span><em class="fw-ab-key" data-abkey></em><span class="fw-ab-word" data-abword>${esc(s.name)}</span>
      ${s.id === 'skill' || s.id === 'hold' ? '<i class="fw-ab-cd" data-abcd></i><small class="fw-ab-mp" data-abmp></small>' : ''}${s.id === 'ult' ? '<i class="fw-ab-fill" data-abfill></i>' : ''}${s.id === 'attack' ? '<i class="fw-ab-pips" data-abpips></i>' : ''}${s.id === 'potion' ? '<b class="fw-ab-n" data-abn></b>' : ''}</button>`)).join('');
  root.append(bar);
  const tip = document.createElement('div');
  tip.className = 'fw-tip'; tip.hidden = true; tip.setAttribute('role', 'tooltip');
  root.append(tip);
  const slot = id => bar.querySelector(`[data-ab="${id}"]`);
  const FIGHT = new Set(['attack', 'skill', 'jump', 'dodge', 'ult']);

  // clicks: the fight slots act like their key (down on press, up on release); the rest open what they name
  bar.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-ab]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const id = b.dataset.ab;
    if (id === 'hold') { app.play?.castHold?.(); return; }
    if (FIGHT.has(id)) { app.play?.act(id, 'down'); const up = () => { app.play?.act(id, 'up'); removeEventListener('pointerup', up); }; addEventListener('pointerup', up); }
    else app.act(id);
  });

  // ---------------------------------------------------------------- tooltips (designed panel above the slot)
  let tipFor = null;
  function keysOf(id) {
    const b = app.controls.bindings?.[id === 'hold' ? 'skill' : id] || {};
    const pad = app.controls.state.device === 'pad';
    return pad ? (b.pad || []).map(padName) : (b.keys || []).map(keyName);
  }
  function spellName(id) { return id ? app.rules?.spells?.[id]?.base?.name || null : null; }
  /** #354: what a spell costs and how long it takes (js/rules/casting.js) — a wait only where a spell still has one. */
  function costRows(id) {
    const r = app.play?.rowOf(id, 'hero'); if (!r) return [];
    const out = [['Mana', fmt(r.mp || 0)], ['Cast time', r.cast ? `${fmt(r.cast, { decimals: 2 })} s` : 'At once']];
    if (r.cooldown > 1) out.push(['Wait', `${fmt(r.cooldown, { decimals: 1 })} s`]);
    return out;
  }
  function tipHtml(id) {
    const s = SLOTS.find(x => x.id === id); if (!s) return '';
    const L = app.play?.loadout || {}, extra = [];
    if (id === 'attack' && L.finisher) extra.push(['Third hit', spellName(L.finisher)]);
    if (id === 'skill' && L.tap) extra.push(['Tap', spellName(L.tap)], ...costRows(L.tap));
    if (id === 'hold' && L.hold) extra.push(['Hold', spellName(L.hold)], ...costRows(L.hold));
    if (id === 'ult' && L.ult) extra.push(['Ultimate', spellName(L.ult)]);
    if (id === 'use' && app.controls.state.use) extra.push(['Here', app.controls.state.use]);
    const keys = keysOf(id), dev = app.controls.state.device === 'pad' ? 'Controller' : 'Keys';
    const name = PLAY_KEYS.find(k => k.id === id)?.name.split(' (')[0] || s.name;
    return `<b class="fw-tip-h">${esc(name)}</b>${extra.map(([k, v]) => v ? `<p class="fw-tip-row"><span>${esc(k)}</span><b>${esc(v)}</b></p>` : '').join('')}
      <p class="fw-tip-t">${esc(s.tip)}</p>${keys.length ? `<p class="fw-tip-k"><span>${dev}</span>${keys.map(k => `<kbd>${esc(k)}</kbd>`).join('')}</p>` : ''}`;
  }
  function placeTip(b) {
    // above the bar (its own top, not the slot's), centred on the slot, kept on screen
    const r = b.getBoundingClientRect(), top = bar.getBoundingClientRect().top, w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${Math.round(Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)))}px`;
    tip.style.top = `${Math.round(top - h - 10)}px`;
  }
  function showTip(b) { tipFor = b.dataset.ab; tip.innerHTML = tipHtml(tipFor); tip.hidden = false; placeTip(b); }
  bar.addEventListener('pointerover', e => { const b = e.target.closest('[data-ab]'); if (b && e.pointerType === 'mouse') showTip(b); });
  bar.addEventListener('pointerout', e => { const b = e.target.closest('[data-ab]'); if (b && !b.contains(e.relatedTarget)) { tip.hidden = true; tipFor = null; } });

  // ---------------------------------------------------------------- the frame's own tooltips (bars) — same panel
  const frameTips = [['.fw-hp', 'Health', 'Comes back by itself out of a fight, at an inn, or from a healing draught.'], ['.fw-mp', 'Mana', 'Spells cost mana. Every blow with your weapon gives some back, a kill gives more, and it comes back by itself.'],
    ['.fw-xp', 'Experience', 'Beat monsters, finish bounties and explore to level up. There is no top level.'], ['.fw-ult-row', 'Ultimate', 'Fills from hits, kills and hurts. Full: the Ultimate is ready.'],
    ['.fw-where', 'Where you are', 'The land you are in and the level of its monsters. The further from Hearthstead, the stronger they get.']];
  for (const [sel, h, t] of frameTips) {
    const el = root.querySelector(sel); if (!el) continue;
    el.classList.add('fw-hastip');
    el.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse' || !on) return;
      tip.innerHTML = `<b class="fw-tip-h">${esc(h)}</b><p class="fw-tip-t">${esc(t)}</p>`; tip.hidden = false;
      const r = el.getBoundingClientRect();
      tip.style.left = `${Math.round(r.right + 10)}px`; tip.style.top = `${Math.round(r.top + r.height / 2 - tip.offsetHeight / 2)}px`; tipFor = sel;
    });
    el.addEventListener('pointerleave', () => { if (tipFor === sel) { tip.hidden = true; tipFor = null; } });
  }

  // ---------------------------------------------------------------- each frame
  const cost = { skill: null, hold: null };
  let on = false, keyKey = '', loadKey = '', slowT = 0;
  function want() { const st = app.controls.state; return app.mode === 'play' && st.device !== 'touch' && !matchMedia('(pointer: coarse)').matches && innerWidth >= DESK_W && innerHeight >= 560; }
  function update(dt) {
    if ((slowT -= dt) > 0 && on) return fast();
    slowT = 0.25;
    const w = want();
    if (w !== on) { on = w; document.body.classList.toggle('fw-desk', on); if (!on) tip.hidden = true; keyKey = ''; }
    if (!on) return;
    // the keys / buttons (the player's bindings, by the device in hand)
    const dev = app.controls.state.device, kk = dev + JSON.stringify(app.controls.bindings);
    if (kk !== keyKey) {
      keyKey = kk;
      for (const s of SLOTS) { if (s.sep) continue; const k = keysOf(s.id).filter(x => !/click/.test(x) || keysOf(s.id).length === 1)[0] || keysOf(s.id)[0] || ''; const el = slot(s.id).querySelector('[data-abkey]'); el.textContent = k; el.hidden = !k; }
      bar.dataset.device = dev;
    }
    // the spells on Skill / Ultimate / the finisher as their own icons
    const L = app.play?.loadout || {}, lk = `${L.tap}|${L.hold}|${L.ult}|${L.finisher}`;
    if (lk !== loadKey) {
      loadKey = lk;
      const put = (id, spell, fallback) => { const el = slot(id).querySelector('[data-abico]'); const h = spell ? spellIcon(spell, 34) : ''; el.innerHTML = h || icon(fallback, 26); el.classList.toggle('fw-ab-spell', !!h); };
      put('skill', L.tap, 'skill'); put('hold', L.hold, 'skill'); put('ult', L.ult, 'ult');
    }
    // the moment's words
    const st = app.controls.state, tl = app.controls.el;
    const setW = (id, w) => { const el = slot(id).querySelector('[data-abword]'); if (el.textContent !== w) el.textContent = w; };
    setW('attack', tl.querySelector('[data-attacklabel]')?.textContent || 'Attack');
    setW('jump', st.jumpWord || 'Jump');
    setW('mount', st.mountWord || 'Mount'); slot('mount').classList.toggle('fw-ab-off', !st.mountWord);
    // #354: each spell's mana on its slot; the slot dims while the mana is short
    for (const [id, sp] of [['skill', L.tap], ['hold', L.hold]]) {
      const r = sp && app.play?.rowOf(sp, 'hero'), mp = Math.round(r?.mp || 0), m = slot(id).querySelector('[data-abmp]'), w = mp ? fmt(mp) : '';
      if (m.textContent !== w) m.textContent = w;
      cost[id] = { mp, wait: r?.cooldown || 0, spell: sp };
    }
    setW('use', st.use || 'Use');
    slot('use').classList.toggle('fw-ab-off', !st.use);
    // the belt
    const belt = root.querySelector('[data-belt]');
    const n = root.querySelector('[data-beltn]')?.textContent || '';
    slot('potion').querySelector('[data-abn]').textContent = belt && !belt.hidden ? n : '';
    slot('potion').classList.toggle('fw-ab-off', !belt || belt.hidden || belt.classList.contains('fw-empty'));
    slot('potion').classList.toggle('fw-ab-wait', !!belt?.classList.contains('fw-wait'));
    if (tipFor && !tip.hidden && SLOTS.some(s => s.id === tipFor)) { const h = tipHtml(tipFor); if (tip.innerHTML !== h) { tip.innerHTML = h; placeTip(slot(tipFor)); } }
    fast();
  }
  function fast() {
    if (!on || !app.play) return;
    const P = app.play, ult = P.charge?.value || 0;
    const fill = slot('ult').querySelector('[data-abfill]'); const fh = `${Math.round(ult * 100)}%`; if (fill.style.height !== fh) fill.style.height = fh;
    slot('ult').classList.toggle('fw-ab-ready', ult >= 1);
    for (const id of ['skill', 'hold']) {
      const c = cost[id]; if (!c) continue;
      const left = P.S.cooldowns[c.spell] || 0, cd = c.wait > 1 && left > 0 ? `${Math.round(left / c.wait * 360)}deg` : '0deg';
      const sw = slot(id).querySelector('[data-abcd]'); if (sw.style.getPropertyValue('--cd') !== cd) sw.style.setProperty('--cd', cd);
      slot(id).classList.toggle('fw-ab-nomp', c.mp > 0 && (P.hero.mp || 0) < c.mp);
    }
    const pips = app.controls.el.querySelector('[data-combo]')?.dataset.n || '0'; const pe = slot('attack').querySelector('[data-abpips]'); if (pe.dataset.n !== pips) pe.dataset.n = pips;
    for (const id of FIGHT) slot(id).classList.toggle('fw-ab-held', app.controls.keys.has(id));
  }
  return { update, get on() { return on; }, state: () => ({ on, device: app.controls.state.device, slots: SLOTS.filter(s => !s.sep).map(s => ({ id: s.id, key: slot(s.id).querySelector('[data-abkey]').textContent, word: slot(s.id).querySelector('[data-abword]').textContent })) }) };
}
