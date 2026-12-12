// Farhaul — the piece menu over the tool belt while the Builder is in hand (H3): the groups (Base, Floor, Walls, Roof,
// Yard, Things), the pieces of the open group, and a card with the aimed piece's name, its cost (with what you have)
// and "Fits" or the reason it can't go there. Tap / click a piece to pick it; Z / C (d-pad left / right) step through
// them, T turns, X takes down (the key hints follow the device; on a touch screen Take down and Turn are buttons here,
// and the big Use button reads Place).
//
//   const bar = createBuildBar(app, builder)    bar.show(on) · bar.update() (every few frames: the card)
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { displayName } from '../sim/items.js';
import { count } from '../sim/bag.js';
import { MENU, MATERIALS } from '../play/build.js';

export function createBuildBar(app, builder) {
  const hud = () => document.getElementById('hud');
  let el = null, shown = false, lastSel = '', lastCard = '';
  const kbd = id => { const h = app.hint(id); return h ? `<kbd>${esc(h)}</kbd>` : ''; };
  const nameOf = id => app.data.pieces.pieces[id]?.label || app.data.recipes.fixtures[id]?.name || app.data.recipes.roads?.[id.replace(/^road-/, '')]?.name || id;
  const roadsOn = () => MENU.find(x => x.id === builder.selection.group)?.roads;
  const SHORT = { 'foundation-low': 'Foundation 0.5 m', 'foundation-mid': 'Foundation 1.5 m', 'foundation-tall': 'Foundation 3 m', 'wall-door': 'Doorway', 'wall-window': 'Window', 'wall-half': 'Half wall', 'wall-wide': 'Wide door', 'roof-flat': 'Flat roof', 'roof-slope': 'Sloped roof', 'roof-corner': 'Roof corner', kiln: 'Kiln', 'road-dirt': 'Dirt', 'road-gravel': 'Gravel', 'road-paved': 'Paved' };

  function build() {
    el = document.createElement('section');
    el.className = 'fa-buildbar'; el.setAttribute('aria-label', 'Pieces');
    hud().append(el);
    el.addEventListener('click', e => {
      const mt = e.target.closest('[data-mat]');
      if (mt) { mt.blur(); builder.setMaterial(mt.dataset.mat); draw(); return; }
      const a = e.target.closest('[data-act]');
      if (a) { a.blur(); if (a.dataset.act === 'remove') builder.remove(); else { builder.turn(); } return; }
      const t = e.target.closest('[data-group],[data-item]'); if (!t) return;
      t.blur();
      if (t.dataset.group) { const g = MENU.find(x => x.id === t.dataset.group); builder.pick(g.items[0]); }
      else builder.pick(t.dataset.item);
      draw();
    });
  }
  function draw() {
    if (!el) return;
    const s = builder.selection, g = MENU.find(x => x.id === s.group);
    lastSel = s.item + s.group + s.mat;
    el.innerHTML = `
      <div class="fa-bb-groups" role="tablist">${MENU.map(x => `<button type="button" role="tab" class="fa-bb-g ${x.id === s.group ? 'on' : ''}" aria-selected="${x.id === s.group}" data-group="${x.id}">${esc(x.label)}</button>`).join('')}</div>
      ${!g.things && !g.roads ? `<div class="fa-bb-mats" role="group" aria-label="Material">${MATERIALS.map(m => { const lock = builder.lockOf(app.data.recipes.materials?.[m] ?? 1) || builder.gateOf('material', m); return `<button type="button" class="fa-bb-m ${m === s.mat ? 'on' : ''} ${lock ? 'locked' : ''}" data-mat="${m}" aria-pressed="${m === s.mat}">${esc(m[0].toUpperCase() + m.slice(1))}${lock ? ' <small>locked</small>' : ''}</button>`; }).join('')}</div>` : ''}
      <div class="fa-bb-items">${g.items.map(id => `<button type="button" class="fa-bb-i ${id === s.item ? 'on' : ''}" data-item="${esc(id)}">${esc(SHORT[id] || nameOf(id))}</button>`).join('')}</div>
      <div class="fa-bb-card"><b></b><span class="fa-bb-cost"></span><span class="fa-bb-why"></span></div>
      ${app.input.device === 'touch' ? `<div class="fa-bb-acts"><button type="button" class="fa-bb-a" data-act="remove">${roadsOn() ? 'Take up' : 'Take down'}</button><button type="button" class="fa-bb-a" data-act="turn">${roadsOn() ? 'Stop' : 'Turn'}</button></div>`
        : roadsOn() ? `<div class="fa-bb-keys">${kbd('use')} start / end · ${kbd('buildRemove')} take up a road · ${kbd('buildTurn')} stop · ${kbd('buildPrev')}${kbd('buildNext')} surface</div>`
        : `<div class="fa-bb-keys">${kbd('use')} place · ${kbd('buildRemove')} take down · ${kbd('buildTurn')} turn · ${kbd('buildPrev')}${kbd('buildNext')} piece</div>`}`;
    lastCard = '';
    update();
  }
  function update() {
    if (!el || !shown) return;
    const s = builder.selection;
    if (s.item + s.group + s.mat !== lastSel) { draw(); return; }
    const A = builder.aim, me = app.link.view?.me;
    const cost = A?.cost || (app.data.recipes.fixtures[s.item]?.cost) || app.data.pieces.pieces[s.item]?.cost?.[s.mat] || app.data.recipes.roads?.[s.item.replace(/^road-/, '')]?.per10 || {};
    const costHtml = Object.entries(cost).map(([g, n]) => { const h = count(me?.bag || [], g); return `<span class="${h < n ? 'short' : ''}">${fmt(n)} ${esc(displayName(app.data, g, n))} <i>(${fmt(h)})</i></span>`; }).join(' · ');
    const why = !A ? (roadsOn() ? 'Aim at the ground where the road starts' : 'Aim at the ground or your base') : A.ok ? (A.okText || 'Fits') : (A.info ? `${A.reason} (${A.info})` : A.reason);
    const sig = s.item + costHtml + why + (A?.ok ? 1 : 0);
    if (sig === lastCard) return;
    lastCard = sig;
    el.querySelector('.fa-bb-card b').textContent = A?.label || nameOf(s.item);
    el.querySelector('.fa-bb-cost').innerHTML = costHtml;
    const w = el.querySelector('.fa-bb-why'); w.textContent = why; w.className = `fa-bb-why ${A?.ok ? 'ok' : 'no'}`;
  }
  return {
    show(on) {
      if (on === shown) return;
      shown = on;
      if (on) { if (!el || !el.isConnected) build(); el.hidden = false; draw(); } else if (el) el.hidden = true;
      document.body.classList.toggle('fa-building', on);
    },
    update, redraw: draw,
    get shown() { return shown; },
  };
}
