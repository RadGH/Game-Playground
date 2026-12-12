// Farhaul — the bag window (design §5.4): the 20-slot grid (5 × 4), the tool belt above it, the picked slot's card below,
// Sort in the footer. UI Kit window (uikit/js/windows.js). Every change is a sim command (bagMove, bagSplit, bagSort,
// bagDrop, beltSwap, beltSelect); the window draws the view that comes back. Built after Thousandvale's bag
// (thousandvale/js/client/bag.js: drag between squares, split a stack, the card under the grid), re-done for stacked
// slot goods and for touch + controller, which that one lacked.
//
// Ways to move things (every device):
//   mouse / touch   drag a stack onto another slot (merge, or swap); drag a tool onto the belt; tap = pick the slot
//                   (its card shows), a second tap on another slot while one is "lifted" moves it there
//   hold            press and hold a stack ~½ s = split it in half
//   controller/keys A (Enter) on a stack lifts it, A on another slot puts it there, B puts it back; the card's buttons
//                   (Split half, Split one, Drop, Put on the belt) are reachable with the d-pad
//   Shift-click     split in half (desktop)
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { itemOf, displayName, stackMax } from '../sim/items.js';
import { reasonText } from '../sim/text.js';
import { itemIcon, beltIcon } from './icons.js';
import { BELT } from '../keys.js';

const KIND_TEXT = { raw: 'Raw goods', refined: 'Refined goods', part: 'Part', rare: 'Rare goods', ammo: 'Ammo', tool: 'Tool', weapon: 'Weapon', outfit: 'Outfit', chip: 'Upgrade chip' };
const BELT_NAME = { axe: 'Axe', pick: 'Pick', scanner: 'Scanner', builder: 'Builder', repair: 'Repair kit' };
const HOLD_MS = 520, DRAG_PX = 8;

export function createBag(app) {
  const { windows, link, data, toast } = app;
  let sel = null, lifted = null, win = null;
  let pressing = false, redrawLater = false;   // a redraw while a finger or the mouse is down waits for the release (goods flying in mid-drag)
  let suppressUntil = 0;                       // the click that follows a tap (kept across redraws: a tap redraws before its click arrives)

  const send = async (type, fields) => {
    const ev = await link.send(type, fields);
    const r = ev.find(e => e.type === 'refused');
    if (r) toast(reasonText(r.reason), 'warn');
    if (type === 'bagDrop') app.drops?.hold(ev.filter(e => e.type === 'dropped').map(e => e.drop.id));
    return ev;
  };
  const me = () => link.view?.me;

  function slotHtml(s, i) {
    const it = s ? itemOf(data, s.item) : null;
    const cls = ['fa-slot', s ? 'full' : 'empty', i === sel ? 'sel' : '', i === lifted ? 'lifted' : ''].filter(Boolean).join(' ');
    const label = s ? `${displayName(data, s.item, s.n)}${s.n > 1 ? `, ${fmt(s.n)}` : ''}` : 'Empty slot';
    return `<button type="button" class="${cls}" data-i="${i}" aria-label="${esc(label)}">${s ? `${itemIcon(s.item, it?.kind)}${s.n > 1 ? `<b class="fa-n">${fmt(s.n)}</b>` : ''}` : ''}</button>`;
  }
  function beltHtml(p) {
    return BELT.map((slot, k) => {
      const id = p.belt[slot], it = id ? itemOf(data, id) : null;
      return `<button type="button" class="fa-belt-slot ${p.held === slot ? 'on' : ''} ${id ? 'full' : 'empty'}" data-belt="${slot}" aria-label="${esc(BELT_NAME[slot])}: ${esc(id ? displayName(data, id) : 'empty')}">
        ${id ? itemIcon(id, it?.kind) : beltIcon(slot)}<span>${esc(BELT_NAME[slot])}</span>${app.hint(`belt${k + 1}`) ? `<kbd>${esc(app.hint(`belt${k + 1}`))}</kbd>` : ''}</button>`;
    }).join('');
  }
  function cardHtml(p) {
    const s = sel != null ? p.bag[sel] : null;
    if (!s) return `<div class="fa-card fa-card-empty"><p>${lifted != null ? 'Pick a slot to put it in.' : 'Pick a stack to see it here.'}</p></div>`;
    const it = itemOf(data, s.item), max = stackMax(data, s.item);
    const btns = [];
    if (lifted == null) btns.push(`<button type="button" class="uk-btn uk-small" data-act="lift">Move</button>`);
    if (s.n > 1) btns.push(`<button type="button" class="uk-btn uk-small" data-act="half">Split half</button><button type="button" class="uk-btn uk-small" data-act="one">Split one</button>`);
    if (it?.belt) btns.push(`<button type="button" class="uk-btn uk-small" data-act="belt">Put on the belt</button>`);
    btns.push(`<button type="button" class="uk-btn uk-small uk-ghost" data-act="drop">${s.n > 1 ? 'Drop all' : 'Drop'}</button>`);
    return `<div class="fa-card"><div class="fa-card-pic">${itemIcon(s.item, it?.kind)}</div>
      <div class="fa-card-t"><b>${esc(displayName(data, s.item, s.n))}</b><span>${s.n > 1 ? `${fmt(s.n)} of ${fmt(max)} in this stack` : esc(KIND_TEXT[it?.kind] || '')}</span>
      <span class="fa-dim">${esc(KIND_TEXT[it?.kind] || '')}${max > 1 ? ` · stacks to ${fmt(max)}` : ''}</span></div>
      <div class="fa-card-b">${btns.join('')}</div></div>`;
  }

  function render(body) {
    const p = me(); if (!p) return '';
    body.innerHTML = `
      <section class="fa-belt" aria-label="Tool belt"><h3>Tool belt</h3><div class="fa-belt-row">${beltHtml(p)}</div></section>
      <section class="fa-grid" aria-label="Bag slots">${p.bag.map(slotHtml).join('')}</section>
      ${cardHtml(p)}`;
    wire(body);
  }

  function wire(body) {
    const grid = body.querySelector('.fa-grid');
    let press = null, ghost = null;
    const slotAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('[data-i],[data-belt]');
    grid.addEventListener('pointerdown', e => {
      const b = e.target.closest('[data-i]'); if (!b) return;
      const i = +b.dataset.i;
      press = { i, x: e.clientX, y: e.clientY, drag: false, held: false, id: e.pointerId }; pressing = true;
      if (me()?.bag[i]) press.timer = setTimeout(() => { if (press && !press.drag) { press.held = true; split(i, null); } }, HOLD_MS);
    });
    addEventListener('pointermove', onMove);
    function onMove(e) {
      if (!press || e.pointerId !== press.id) return;
      if (!press.drag && Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG_PX && me()?.bag[press.i] && !press.held) {
        press.drag = true; clearTimeout(press.timer);
        const s = me().bag[press.i];
        ghost = document.createElement('div'); ghost.className = 'fa-ghost'; ghost.innerHTML = itemIcon(s.item, itemOf(data, s.item)?.kind) + (s.n > 1 ? `<b class="fa-n">${fmt(s.n)}</b>` : '');
        document.body.append(ghost);
      }
      if (ghost) { ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; }
    }
    const up = e => {
      if (!press || e.pointerId !== press.id) return;
      clearTimeout(press.timer);
      const pr = press; press = null; pressing = false; suppressUntil = performance.now() + 450;   // the click a tap makes afterwards (later on touch screens) is the same press
      if (redrawLater) { redrawLater = false; setTimeout(redraw, 0); }
      ghost?.remove(); ghost = null;
      if (pr.held) return;
      if (pr.drag) { const t = slotAt(e.clientX, e.clientY); if (t) dropOn(pr.i, t); return; }
      if (e.shiftKey && me()?.bag[pr.i]?.n > 1) { split(pr.i, null); return; }
      tapSlot(pr.i, true);
    };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    // keys and the controller press a slot with .click(): lift and put
    grid.addEventListener('click', e => {
      if (performance.now() < suppressUntil) return;
      const b = e.target.closest('[data-i]'); if (b) tapSlot(+b.dataset.i);
    });
    body.querySelectorAll('[data-belt]').forEach(b => b.addEventListener('click', () => {
      if (lifted != null) { const s = me().bag[lifted]; if (s && itemOf(data, s.item)?.belt === b.dataset.belt) { const i = lifted; lifted = null; send('beltSwap', { i }); return; } }
      send('beltSelect', { slot: b.dataset.belt });
    }));
    const act = { lift: () => { lifted = sel; redraw(); }, half: () => split(sel, null), one: () => split(sel, 1), belt: () => send('beltSwap', { i: sel }), drop: () => send('bagDrop', { i: sel }) };
    body.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => act[b.dataset.act]?.()));
    // the window keeps its own listeners only while it is open
    const off = () => { removeEventListener('pointermove', onMove); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    cleanups.push(off);
  }
  const cleanups = [];

  function tapSlot(i, pointer = false) {
    const p = me(); if (!p) return;
    if (lifted != null && lifted !== i) { const from = lifted; lifted = null; sel = i; move(from, i); return; }
    if (lifted === i) { lifted = null; redraw(); return; }
    if (!pointer && sel === i && p.bag[i]) { lifted = i; redraw(); return; }   // A twice = lift (controller / keys; a mouse drags, a finger uses Move)
    sel = i; redraw();
  }
  function dropOn(from, target) {
    if (target.dataset.belt) { const s = me().bag[from]; if (s && itemOf(data, s.item)?.belt) send('beltSwap', { i: from }); else toast(reasonText('notATool'), 'warn'); return; }
    const to = +target.dataset.i; if (to === from) return;
    sel = to; move(from, to);
  }
  const move = (from, to) => send('bagMove', { from: { c: 'bag', i: from }, to: { c: 'bag', i: to } });
  const split = (i, n) => send('bagSplit', { c: 'bag', i, ...(n ? { n } : {}) });

  const subText = () => { const p = me(); return p ? `${fmt(p.bag.filter(Boolean).length)} of ${fmt(p.bag.length)} slots used` : ''; };
  function redraw() { if (win?.open) { win.sub = subText(); win.render(); } }

  return {
    open() {
      if (win?.open) { win.close(); return; }
      sel = null; lifted = null;
      win = windows.open({
        id: 'bag', title: 'Bag', sub: subText(), cls: 'fa-bag-win', size: 'narrow',
        render: body => { for (const f of cleanups.splice(0)) f(); render(body); },
        foot: () => `<button type="button" class="uk-btn" data-sort>Sort</button><span class="fa-dim fa-bag-tip">${esc(app.input.device === 'pad' ? 'A lifts a stack, A again puts it down · B puts it back' : app.input.device === 'touch' ? 'Drag to move · hold to split' : 'Drag to move · Shift-click or hold to split')}</span>`,
        onClose: () => { for (const f of cleanups.splice(0)) f(); win = null; lifted = null; },
      });
      win.el.addEventListener('click', e => { if (e.target.closest('[data-sort]')) send('bagSort', { c: 'bag' }); });
    },
    get isOpen() { return !!win?.open; },
    /** B / Esc while a stack is lifted puts it back instead of closing. */
    back() { if (lifted != null) { lifted = null; redraw(); return true; } return false; },
    refresh() { if (win?.open) { if (pressing) { redrawLater = true; return; } const s = me()?.bag; if (sel != null && !s?.[sel] && lifted == null) sel = null; redraw(); } },
    get selected() { return sel; }, get lifted() { return lifted; },
  };
}
