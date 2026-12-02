// Backpack and hotbar (PLAN §3.9): 24 slots to start, the first 10 are the hotbar; tabs by kind; sort by kind / value /
// newest / name; Tidy up; the selected item's FULL card inline (rule 10) with To hotbar · Eat / Use · Drop (a confirm for
// valuables). Tools live on the tool rack (Tools tab: what each does with numbers). Chests: ui.open('backpack',
// { chest: view }) shows the bag and the chest side by side with arrows and "Move all of this kind". Gift mode:
// ui.open('backpack', { gift: personId, onPick }) lists giftable items only, marked loves / likes where learned.
// Bag changes are sim actions (send); this window only redraws when what it shows changed (rule 12b).
import { fmt } from '../../../../../shared/format.js';
import { openWin, esc, ask } from './kit.js';
import { glyph, itemIcon, toolIcon } from './icons.js';
import { itemName, toolName, personName, qualityWord } from './names.js';
import { itemCardHtml, binPrice, lovedByKnown } from './card.js';
import { registerWindow } from './index.js';

export const BAG_TABS = [['all', 'All'], ['tools', 'Tools'], ['seeds', 'Seeds'], ['crops', 'Crops'], ['fish', 'Fish'], ['food', 'Food'], ['goods', 'Goods']];
const TAB_KINDS = { seeds: ['seed', 'tree_seed'], crops: ['crop', 'forage'], fish: ['fish', 'bait'], food: ['dish', 'staple'], goods: ['product', 'wood', 'placeable', 'gift', 'junk', 'key', 'find', 'lost', 'upgrade', 'fertiliser'] };
export const SORTS = [['kind', 'Kind'], ['value', 'Value'], ['newest', 'Newest'], ['name', 'Name']];
const KIND_ORDER = ['seed', 'crop', 'forage', 'fish', 'bait', 'dish', 'staple', 'product', 'wood', 'placeable', 'gift', 'junk', 'key'];

/** "18 / 24 slots" — the ☰ menu's live line uses this too (rule 4). */
export function bagLine(me) { const bag = me?.bag || []; return bag.length ? `${fmt(bag.filter(Boolean).length)} / ${fmt(bag.length)} slots` : ''; }

/** Pure: the slot indexes to show for a tab and sort (the bag keeps its order; sorting is a view until Tidy up). */
export function bagView(data, bag, tab = 'all', sort = 'kind', { gift = false } = {}) {
  let idx = bag.map((s, i) => (s ? i : -1)).filter(i => i >= 0);
  if (TAB_KINDS[tab]) idx = idx.filter(i => TAB_KINDS[tab].includes(data.items?.[bag[i].item]?.kind));
  if (gift) idx = idx.filter(i => data.items?.[bag[i].item]?.gift !== false);
  const it = i => data.items?.[bag[i].item] || {};
  const cmp = {
    kind: (a, b) => KIND_ORDER.indexOf(it(a).kind) - KIND_ORDER.indexOf(it(b).kind) || itemName(bag[a].item).localeCompare(itemName(bag[b].item)) || bag[b].q - bag[a].q,
    value: (a, b) => (it(b).base || 0) * (bag[b].n || 1) - (it(a).base || 0) * (bag[a].n || 1),
    newest: (a, b) => b - a,
    name: (a, b) => itemName(bag[a].item).localeCompare(itemName(bag[b].item)) || bag[b].q - bag[a].q,
  }[sort];
  return cmp ? idx.sort(cmp) : idx;
}

function slotHtml(ui, s, i, { sel, hot = false, giftFor = null } = {}) {
  if (!s) return `<button type="button" class="lf-bag-slot is-empty" data-slot="${i}" aria-label="Empty slot"${hot ? '' : ' disabled'}>${hot ? `<i class="lf-bag-key">${(i + 1) % 10}</i>` : ''}</button>`;
  const love = giftFor ? (ui.state.v.known?.[giftFor]?.loved?.includes(s.item) ? 'loves' : ui.state.v.known?.[giftFor]?.liked?.includes(s.item) ? 'likes' : '') : '';
  return `<button type="button" class="lf-bag-slot${sel === i ? ' is-sel' : ''} q${s.q | 0}" data-slot="${i}" aria-pressed="${sel === i}" aria-label="${esc(itemName(s.item))}${s.q ? `, ${qualityWord(s.q)}` : ''}, ${s.n}">
    ${itemIcon(s.item, 34, ui.data)}${s.n > 1 ? `<b class="lf-bag-n">${fmt(s.n)}</b>` : ''}${hot ? `<i class="lf-bag-key">${(i + 1) % 10}</i>` : ''}${s.q ? `<i class="lf-bag-q q${s.q}"></i>` : ''}${love ? `<span class="lf-bag-love">${love}</span>` : ''}</button>`;
}

function toolsHtml(ui) {
  const tools = ui.state.v.me?.tools || {}, can = ui.state.v.me?.can;
  const rows = Object.entries(tools).map(([id, tier]) => {
    const t = ui.data.tools?.[id], T = t?.tiers?.find(x => x.id === tier);
    const facts = [];
    if (T?.area) facts.push(`Works ${fmt(T.area[0])} × ${fmt(T.area[1])} ${T.area[0] * T.area[1] === 1 ? 'tile' : 'tiles'}`);
    if (T?.energy != null) facts.push(`${fmt(T.energy)} energy a use`);
    if (id === 'watering_can' && can) facts.push(`${fmt(can.water)} / ${fmt(can.holds)} water`);
    else if (T?.holds) facts.push(`Holds ${fmt(T.holds)} water`);
    return `<li class="lf-bag-tool">${toolIcon(id, tier, 34, ui.data)}<span><b>${esc(toolName(id, tier))}</b><small>${esc(facts.join(' · ') || 'Picked for you by what you face')}</small></span></li>`;
  }).join('');
  return rows ? `<ul class="lf-bag-tools">${rows}</ul><p class="lf-dim lf-bag-toolnote">The right tool comes out by itself for the tile you face.</p>` : '<p class="lf-empty">No tools yet.</p>';
}

function openBackpack(ui, opts = {}) {
  const gift = opts.gift || null;
  const st = { sel: null, sort: 'kind' };
  const purse = () => ui.state.v.me?.purse ?? ui.state.v.farm?.purse;
  const w = openWin({
    id: 'backpack', tab: opts.tab || null, title: gift ? `A gift for ${personName(gift)}` : opts.chest ? 'Backpack and chest' : 'Backpack', size: 'wide', cls: 'lf-bag',
    menu: () => ui.open('menu'),
    right: () => `<span class="lf-coin">◉ ${fmt(purse())}</span>`,
    tabs: gift ? null : BAG_TABS.map(([id, label]) => ({ id, label })),
    render(body, tab, win) {
      const me = ui.state.v.me || {}, bag = me.bag || [];
      if (tab === 'tools') { body.innerHTML = toolsHtml(ui); return; }
      if (st.sel != null && !bag[st.sel]) st.sel = null;
      const idx = bagView(ui.data, bag, gift ? 'all' : tab || 'all', st.sort, { gift: !!gift });
      const hot = Array.from({ length: Math.min(10, bag.length) }, (_, i) => i);
      const sel = st.sel != null ? bag[st.sel] : null;
      const actions = sel ? actionsHtml(ui, sel, { gift }) : '';
      body.innerHTML = `
        <div class="lf-bag-grid-wrap">
          ${gift ? '' : `<div class="lf-bag-tools-row"><label class="lf-bag-sort">Sort <select data-sort>${SORTS.map(([id, l]) => `<option value="${id}"${id === st.sort ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
            <button type="button" class="lf-b is-small" data-act="tidy">${glyph('sort', 16)}<span>Tidy up</span></button></div>
          <p class="lf-bag-h">Hotbar</p><div class="lf-bag-hot" data-scroll-key="hot">${hot.map(i => slotHtml(ui, bag[i], i, { sel: st.sel, hot: true })).join('')}</div>
          <p class="lf-bag-h">${esc(bagLine(me))}</p>`}
          <div class="lf-bag-grid">${idx.length ? idx.map(i => slotHtml(ui, bag[i], i, { sel: st.sel, giftFor: gift })).join('') : `<p class="lf-empty">${gift ? 'Nothing here makes a gift.' : 'Nothing of this kind.'}</p>`}</div>
          ${opts.chest ? chestHtml(ui, opts.chest) : ''}
        </div>
        <div class="lf-bag-detail" data-scroll-key="detail">${sel ? itemCardHtml(ui, sel, { actions }) : `<p class="lf-empty">${gift ? 'Choose what to give.' : 'Choose an item to see what it does.'}</p>`}</div>`;
      body.querySelectorAll('[data-slot]').forEach(b => { b.onclick = () => { st.sel = +b.dataset.slot; win.render(); body.querySelector('.lf-bag-detail')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); }; });
      body.querySelector('[data-sort]')?.addEventListener('change', e => { st.sort = e.target.value; win.render(); });
      body.querySelector('[data-act="tidy"]')?.addEventListener('click', () => ui.send({ type: 'ui', op: 'tidy' }));
      body.querySelectorAll('[data-chest]').forEach(b => { b.onclick = () => ui.send({ type: 'ui', op: 'move', id: 'chest:' + b.dataset.chest, value: 'bag' }); });
      body.querySelectorAll('[data-do]').forEach(b => { b.onclick = () => act(b.dataset.do, b); });
    },
  });
  async function act(what, b) {
    const me = ui.state.v.me, s = me.bag[st.sel];
    if (!s) return;
    switch (what) {
      case 'hotbar': ui.send({ type: 'ui', op: 'move', id: String(st.sel), value: +(w.body.querySelector('[data-to-select]')?.value || 0) }); break;
      case 'eat': ui.send({ type: 'ui', op: 'eat', item: s.item, q: s.q, id: String(st.sel) }); break;
      case 'drop': {
        const worth = (binPrice(ui, s.item, s.q) || 0) * s.n;
        if (worth >= 200 && !(await ask({ title: `Drop ${itemName(s.item)}?`, text: `${fmt(s.n)} worth ${fmt(worth)} coins at the bin. Dropped things stay on the ground until you pick them up.`, ok: 'Drop', danger: true }))) return;
        ui.send({ type: 'ui', op: 'drop', item: s.item, q: s.q, n: s.n, id: String(st.sel) }); break;
      }
      case 'give': if (opts.onPick) opts.onPick(s); else ui.send({ type: 'ui', op: 'talk_pick', person: gift, item: s.item, q: s.q, choice: 0 }); w.close(); break;
      case 'chest': ui.send({ type: 'ui', op: 'move', id: String(st.sel), value: 'chest' }); break;
      case 'chest_kind': ui.send({ type: 'ui', op: 'move', item: s.item, value: 'chest_all' }); break;
    }
  }
  // redraw only when the bag, purse or what's known changed (rule 12b)
  w.follow(fn => ui.state.on('me', fn), () => JSON.stringify([ui.state.v.me?.bag, ui.state.v.me?.purse, ui.state.v.me?.tools, ui.state.v.me?.can]));
  return w;
}

function actionsHtml(ui, s, { gift }) {
  const it = ui.data.items?.[s.item] || {};
  if (gift) {
    const k = lovedByKnown(ui, s.item).find(x => x.id === gift);
    return `<div class="lf-bag-acts"><button type="button" class="lf-b is-main" data-do="give" data-primary>${glyph('gift', 18)}<span>Give ${esc(itemName(s.item))}${k ? ` (${k.tier} it)` : ''}</span></button></div>`;
  }
  const slots = Array.from({ length: 10 }, (_, i) => `<option value="${i}">Slot ${(i + 1) % 10}</option>`).join('');
  return `<div class="lf-bag-acts">
    <label class="lf-bag-to">To hotbar <select data-to-select>${slots}</select></label><button type="button" class="lf-b is-small" data-do="hotbar">Move</button>
    ${it.eat?.energy ? `<button type="button" class="lf-b is-small" data-do="eat">Eat: +${fmt(it.eat.energy)} energy</button>` : ''}
    <button type="button" class="lf-b is-small is-danger" data-do="drop">Drop</button></div>`;
}

function chestHtml(ui, chest) {
  const slots = chest.slots || [];
  return `<p class="lf-bag-h">${esc(chest.name || 'Chest')} · ${fmt(slots.filter(Boolean).length)} / ${fmt(slots.length)}</p>
    <div class="lf-bag-grid lf-bag-chest">${slots.map((s, i) => s ? `<button type="button" class="lf-bag-slot q${s.q | 0}" data-chest="${i}" aria-label="${esc(itemName(s.item))}, ${s.n}">${itemIcon(s.item, 34, ui.data)}${s.n > 1 ? `<b class="lf-bag-n">${fmt(s.n)}</b>` : ''}</button>` : `<span class="lf-bag-slot is-empty"></span>`).join('')}</div>
    <div class="lf-bag-acts"><button type="button" class="lf-b is-small" data-do="chest">${glyph('down', 16)}<span>Put in the chest</span></button><button type="button" class="lf-b is-small" data-do="chest_kind">Move all of this kind</button></div>`;
}

registerWindow('backpack', openBackpack);
export { openBackpack };
