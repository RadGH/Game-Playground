// Far Wilds — the bag and what you wear, made for a phone first: what you wear on top (ten slots, each with its
// picture), the bag as a grid below it, and the piece you pick shown in FULL under the grid (lessons 10: on a phone a
// pick shows the whole card inline, never a hover): its name in its rarity colour, how it is held, every stat with its
// number (Oathwild's describe.js: one printer per sentence), what it needs, and the comparison with what you wear there
// (green / red). Equip, Take off and Drop act at once. Oathwild's item rules decide who may wear what (gear.js equip).
//
//   const bag = createBag(app)   bag.open()   bag.isOpen()
import { describeItem } from '../../../oathwild/js/rules/describe.js';
import { plainTerms } from '../../../oathwild/js/rules/terms.js';
import { equip, unequip, equipRefusal, slotFor, SLOT_NAME } from '../../../oathwild/js/game/gear.js';
import { itemIcon } from '../../../oathwild/js/client/ui/icons.js';
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { rarityOf } from './drops.js';

const WORN = ['weapon', 'offhand', 'head', 'chest', 'hands', 'legs', 'feet', 'necklace', 'ring', 'ring2'];
const RARITY_NAME = { normal: 'Common', magic: 'Magic', rare: 'Rare', set: 'Set', legendary: 'Legendary', unique: 'Unique' };
const HOLD = { one: 'One-handed', two: 'Two-handed', main: 'Main hand only', off: 'Off hand only' };

export function holdOf(item) {
  if (item.type !== 'weapon' && item.slot !== 'offhand') return null;
  if (item.slot === 'offhand' || item.isShield || item.baseKey === 'quiver') return HOLD.off;
  return item.twoHanded ? HOLD.two : HOLD.one;
}

export function createBag(app) {
  const { rules } = app;
  let sel = null;                 // { from: 'bag' | 'worn', id | slot }
  const pic = (it, o = {}) => (it ? itemIcon(it, 52, o) || `<span class="fw-noicon">${esc(it.name.slice(0, 2))}</span>` : '');

  function picked(char) {
    if (!sel) return null;
    if (sel.from === 'worn') { const it = char.gear?.[sel.slot]; return it ? { it, slot: sel.slot, worn: true } : null; }
    const it = (char.bag || []).find(x => x.id === sel.id); return it ? { it, slot: slotFor(it, char), worn: false } : null;
  }
  function cardHtml(char, P) {
    if (!P) return `<p class="fw-dim fw-bag-hint">${(char.bag || []).length ? 'Pick a piece to see what it does.' : 'Your bag is empty. Beaten monsters drop gold and gear: walk over it to pick it up.'}</p>`;
    const { it, slot, worn } = P, d = describeItem(rules, char, it, { slot });
    const r = rarityOf(it), hold = holdOf(it);
    const rows = (d.rows || []).map(x => `<li><span>${esc(plainTerms(x.label))}</span><b>${esc(plainTerms(String(x.value)))}</b></li>`).join('');
    const lines = (d.lines || []).map(l => `<li>${esc(plainTerms(l))}</li>`).join('');
    const reqs = (d.reqs || []).map(q => `<li class="${q.ok ? 'fw-ok' : 'fw-no'}">${esc(plainTerms(q.text))}</li>`).join('');
    const cmp = !worn && d.compare?.length ? `<h4>Against what you wear (${esc(SLOT_NAME[slot] || slot)})</h4><ul class="fw-cmp">${d.compare.map(c => `<li class="${c.better === true ? 'fw-up' : c.better === false ? 'fw-down' : ''}"><span>${esc(plainTerms(c.label))}</span><b>${esc(String(c.then))}</b><em>${esc(String(c.diff ?? ''))}</em></li>`).join('')}</ul>` : '';
    const why = !worn ? equipRefusal(rules, char, it, slot) : null;
    return `<article class="fw-card fw-r-${r}">
      <header>${pic(it)}<div><h3>${esc(it.name)}</h3><p>${esc(RARITY_NAME[r] || r)}${hold ? ` · ${hold}` : ''}${it.ilvl ? ` · item level ${fmt(it.ilvl)}` : ''}</p></div></header>
      ${rows ? `<ul class="fw-rows">${rows}</ul>` : ''}${lines ? `<ul class="fw-lines">${lines}</ul>` : ''}${reqs ? `<ul class="fw-reqs">${reqs}</ul>` : ''}${cmp}
      <footer class="fw-card-foot">
        ${worn ? `<button type="button" class="uk-btn" data-do="off">Take off</button>` : `<button type="button" class="uk-btn fw-main" data-do="equip" ${why ? 'disabled' : ''}>Wear it</button><button type="button" class="uk-btn uk-ghost" data-do="drop">Drop</button>`}
        ${why ? `<p class="fw-why">${esc(plainTerms(why))}</p>` : ''}
      </footer></article>`;
  }
  function render(body) {
    const char = app.char;
    const P = picked(char);
    const worn = WORN.map(s => { const it = char.gear?.[s]; const on = sel?.from === 'worn' && sel.slot === s; return `<button type="button" class="fw-slot${it ? ` fw-r-${rarityOf(it)}` : ''}${on ? ' fw-sel' : ''}" data-worn="${s}" aria-label="${esc(SLOT_NAME[s])}${it ? `: ${esc(it.name)}` : ''}">${it ? pic(it, { equipped: true }) : ''}<small>${esc(SLOT_NAME[s])}</small></button>`; }).join('');
    const size = app.T.bagSize, bag = char.bag || [];
    const cells = Array.from({ length: Math.max(size, bag.length) }, (_, i) => { const it = bag[i]; if (!it) return '<i class="fw-cell fw-empty"></i>'; const on = sel?.from === 'bag' && sel.id === it.id; const no = !!equipRefusal(rules, char, it, slotFor(it, char)); return `<button type="button" class="fw-cell fw-r-${rarityOf(it)}${on ? ' fw-sel' : ''}${no ? ' fw-cant' : ''}" data-bag="${esc(it.id)}" aria-label="${esc(it.name)}">${pic(it, { cannotWear: no })}</button>`; }).join('');
    body.innerHTML = `<div class="fw-bag">
      <section><h3 class="fw-h">Worn</h3><div class="fw-worn">${worn}</div></section>
      <section><h3 class="fw-h">Bag <span class="fw-dim">${fmt(bag.length)} / ${fmt(size)} · ${fmt(char.gold || 0)} gold</span></h3><div class="fw-grid">${cells}</div></section>
      <section class="fw-pick" data-pick>${cardHtml(char, P)}</section></div>`;
    body.onclick = e => {
      const w = e.target.closest('[data-worn]'), b = e.target.closest('[data-bag]'), d = e.target.closest('[data-do]');
      if (w) { sel = char.gear?.[w.dataset.worn] ? { from: 'worn', slot: w.dataset.worn } : null; win?.render(); scrollPick(body); return; }
      if (b) { sel = { from: 'bag', id: b.dataset.bag }; win?.render(); scrollPick(body); return; }
      if (!d || !P) return;
      if (d.dataset.do === 'equip') { const r = equip(rules, char, P.it.id, P.slot); if (!r.ok) app.toast(plainTerms(r.why), 'bad', 2600); else { sel = { from: 'worn', slot: r.slot || P.slot }; app.cue('equip'); changed(); } }
      else if (d.dataset.do === 'off') { if ((char.bag || []).length >= size) { app.toast('Your bag is full.', 'bad', 2000); return; } const r = unequip(char, P.slot); if (!r.ok) app.toast(plainTerms(r.why), 'bad', 2400); else { sel = null; changed(); } }
      else if (d.dataset.do === 'drop') { char.bag = (char.bag || []).filter(x => x.id !== P.it.id); sel = null; app.toast(`Dropped ${P.it.name}.`, '', 1800); changed(); }
      win?.render();
    };
  }
  const scrollPick = body => requestAnimationFrame(() => body.querySelector('[data-pick]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  function changed() { app.play?.gearChanged(); app.save?.(); }
  let win = null;
  return {
    open(pick = null) { if (app.windows.find('bag')) return; sel = pick ? { from: 'bag', id: pick } : null; win = app.windows.open({ id: 'bag', title: 'Bag and gear', size: 'wide', cls: 'fw-bagwin', render, onClose: () => { win = null; } }); return win; },
    isOpen: () => !!app.windows.find('bag'),
    refresh() { win?.render(); },
  };
}
