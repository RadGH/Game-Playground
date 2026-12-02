// The stove (PLAN §3.25, §2.11): "Cook" at the farmhouse stove (3 ingredients), the Cottage kitchen (5) or a campfire
// by a fishing spot (2). A list of the recipes you know — the ones you can cook first — each with its ingredients
// (what you have ticked, what's missing named), the energy it gives, its one buff with the number, what it sells for,
// and Cook ×N with a stepper (up to what the bag allows). The farmer stirs the pot in the world (the lead's clip).
// Opens by itself on the sim's `ui op cook` view ({ where, slots, rows? }); without rows it works them out here.
//
//   cookRows(data, bag, known, slots) → [{ id, name, needs: [{ label, have, ok }], ok, max, why, energy, buff, sell }]
//   buffText(data, id)                → 'Warm: +10% speed in snow' (the number always written)
import { fmt } from '../../../../../shared/format.js';
import { openWin, esc } from './kit.js';
import { glyph, itemIcon } from './icons.js';
import { itemName, plain } from './names.js';
import { registerWindow } from './index.js';

// the buffs and their numbers (PLAN §2.11) — data/buffs.json or recipes.json _buffs wins when helper B adds one
const BUFFS = {
  warm: 'Warm: +10% speed in snow', steady: 'Steady: tool energy −10%', hard_worker: 'Hard worker: +20 max energy',
  keen_nose: 'Keen nose: +1 forage spot in each area today', steady_hands: 'Steady hands: tension bar +10%', angler: 'Angler: rare fish ×1.2',
  light_step: 'Light step: +10% walk speed', sweet: 'Sweet: animals +5 when petted', lucky: 'Lucky: +5 quality on harvests today',
  warm_hard_worker: 'Warm + Hard worker: +10% speed in snow, +20 max energy', warm_no_tired: 'Warm: no tired slow-down for 2 hours',
};
export function buffText(data, id) {
  if (!id) return '';
  const row = data?.buffs?.[id] || data?.recipes?._buffs?.[id];
  if (typeof row === 'string') return row;
  if (row?.text) return row.name ? `${row.name}: ${row.text}` : row.text;
  return BUFFS[id] || plain(id);
}
const WHERE = { stove: ['Stove', 3], kitchen: ['Kitchen', 5], campfire: ['Campfire', 2] };
const START = ['fried_egg', 'garden_salad', 'baked_potato', 'grilled_fish'];
export const COOK_MAX = 20;   // ui cook { recipe, n }: the sim cooks 1–20 at once

/** Does a bag item fill an ingredient? { item } = that id; { tag } = an item carrying the tag (or the id itself). */
export function fills(data, need, id) {
  if (need.item) return id === need.item;
  if (need.tag) return id === need.tag || !!data?.items?.[id]?.tags?.includes(need.tag);
  if (need.any) return need.any.includes(id);
  if (need.tags) return need.tags.some(t => id === t || data?.items?.[id]?.tags?.includes(t));
  return false;
}
const needLabel = n => `${(n.n || 1) > 1 ? `${n.n} × ` : ''}${n.item ? itemName(n.item) : n.tag ? `any ${plain(n.tag).toLowerCase()}` : n.any ? n.any.map(itemName).join(' or ') : `any ${(n.tags || []).map(t => plain(t).toLowerCase()).join(' or ')}`}`;

/** How many of a recipe the bag can make (each need takes one item; one item never fills two needs). */
export function canMake(data, recipe, bag) {
  const stock = new Map();
  for (const s of bag || []) if (s?.item) stock.set(s.item, (stock.get(s.item) || 0) + s.n);
  const needs = recipe.needs || [];
  const one = () => {
    const used = [];
    for (const n of needs.flatMap(x => Array(Math.max(1, x.n || 1)).fill(x))) {
      // exact items first, then the tag with the most left (so a tag doesn't eat what an exact need wants)
      const pick = [...stock].filter(([id, c]) => c > 0 && fills(data, n, id)).sort((a, b) => b[1] - a[1])[0];
      if (!pick) { for (const [id] of used) stock.set(id, stock.get(id) + 1); return false; }
      stock.set(pick[0], pick[1] - 1); used.push(pick);
    }
    return true;
  };
  let n = 0;
  while (n < 99 && one()) n++;
  return n;
}

export function cookRows(data, bag = [], known = null, slots = 3) {
  const all = Object.entries(data?.recipes || {}).filter(([k]) => !k.startsWith('_'));
  const knownSet = new Set(known?.length ? known : all.filter(([, r]) => r.source?.start).map(([k]) => k).concat(START));
  const have = id => (bag || []).reduce((s, x) => s + (x?.item && x.item === id ? x.n : 0), 0);
  const rows = all.filter(([id]) => knownSet.has(id)).map(([id, r]) => {
    const needs = (r.needs || []).map(n => {
      const count = (bag || []).reduce((s, x) => s + (x?.item && fills(data, n, x.item) ? x.n : 0), 0);
      return { label: needLabel(n), have: count, ok: count > 0, item: n.item || null };
    });
    const tooBig = (r.slots || r.needs?.length || 0) > slots;
    const max = tooBig ? 0 : canMake(data, r, bag);
    const missing = needs.filter(n => !n.ok).map(n => n.label);
    const why = tooBig ? `Needs ${fmt(r.slots)} ingredients: ${slots < 5 ? 'a full kitchen' : 'more room'}` : missing.length ? `Missing ${missing.join(', ')}` : max ? '' : 'Not enough of one ingredient';
    return { id, name: r.name || itemName(id), needs, ok: max > 0, max, why, energy: r.energy || 0, buff: buffText(data, r.buff), sell: r.sell || null, have: have(id) };
  });
  rows.sort((a, b) => (b.ok - a.ok) || a.name.localeCompare(b.name));
  return { rows, toLearn: all.length - rows.length };
}

function openCook(ui, opts = {}) {
  const view = () => { const v = { ...(ui.state.v.ui.cook || {}), ...opts }; return { ...v, where: v.where || v.kitchen || 'stove' }; };   // the sim's view: { kitchen, slots, rows: [{ id, ok, why }], buffs }
  const w = openWin({
    id: 'cook', title: WHERE[view().where || 'stove']?.[0] || 'Stove', size: 'wide', cls: 'lf-cook',
    sub: `Up to ${fmt(view().slots || WHERE[view().where || 'stove']?.[1] || 3)} ingredients`,
    onClose: () => ui.send({ type: 'ui', op: 'close', id: 'cook' }),
    render(body, tab, win) {
      const v = view(), slots = v.slots || WHERE[v.where || 'stove']?.[1] || 3;
      const me = ui.state.v.me || {};
      const { rows, toLearn } = cookRows(ui.data, me.bag, me.recipes, slots);
      const simRows = new Map((v.rows || []).map(r => [r.recipe || r.id, r]));
      for (const r of rows) { r.max = Math.min(r.max, COOK_MAX); const s = simRows.get(r.id); if (s) { r.ok = !!s.ok && r.max > 0; if (!s.ok) r.why = s.why === 'Missing ingredients' && r.why ? r.why : s.why || r.why; } }
      win.data.n ||= {};
      body.innerHTML = `${rows.length ? `<ul class="lf-cook-list">${rows.map(r => { const n = Math.max(1, Math.min(r.max || 1, win.data.n[r.id] || 1)); return `<li class="lf-cook-row${r.ok ? '' : ' is-off'}">
        <span class="lf-cook-pic">${itemIcon(r.id, 40, ui.data)}</span>
        <div class="lf-cook-main"><b class="lf-cook-name">${esc(r.name)}</b>
          <span class="lf-cook-needs">${r.needs.map(x => `<em class="${x.ok ? 'is-ok' : 'is-miss'}">${x.ok ? glyph('check', 12) : ''}${esc(x.label)}${x.ok ? ` <small>${fmt(x.have)}</small>` : ''}</em>`).join('')}</span>
          <span class="lf-cook-facts"><span>+${fmt(r.energy)} energy</span>${r.buff ? `<span class="lf-cook-buff">${esc(r.buff)}</span>` : ''}${r.sell ? `<span>Sells ${fmt(r.sell)} ◉</span>` : ''}</span>
          ${r.ok ? '' : `<span class="lf-cook-why">${esc(r.why)}</span>`}</div>
        ${r.ok ? `<div class="lf-cook-go"><div class="lf-cook-n"><button type="button" class="lf-step-btn" data-n="${esc(r.id)}" data-d="-1" aria-label="One fewer" ${n <= 1 ? 'disabled' : ''}>${glyph('minus', 14)}</button><b>× ${fmt(n)}</b><button type="button" class="lf-step-btn" data-n="${esc(r.id)}" data-d="1" aria-label="One more" ${n >= r.max ? 'disabled' : ''}>${glyph('plus', 14)}</button></div>
          <button type="button" class="lf-b is-main is-small" data-cook="${esc(r.id)}" data-primary>Cook${n > 1 ? ` ${fmt(n)}` : ''}</button></div>` : ''}
      </li>`; }).join('')}</ul>` : '<p class="lf-empty">No recipes yet.</p>'}
      ${toLearn > 0 ? `<p class="lf-cook-more">${glyph('book', 18)}<span>${fmt(toLearn)} more ${toLearn === 1 ? 'recipe' : 'recipes'} to learn: the Wednesday cooking show on TV, friends' letters and the library.</span></p>` : ''}`;
      body.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => { const r = rows.find(x => x.id === b.dataset.n); win.data.n[b.dataset.n] = Math.max(1, Math.min(r?.max || 1, (win.data.n[b.dataset.n] || 1) + +b.dataset.d)); win.render(); }; });
      body.querySelectorAll('[data-cook]').forEach(b => { b.onclick = () => { const id = b.dataset.cook, r = rows.find(x => x.id === id); const n = Math.max(1, Math.min(r?.max || 1, win.data.n[id] || 1)); ui.send({ type: 'ui', op: 'cook', recipe: id, n });   // the sim cooks 1–20 in one message
        ui.emit('cook', { recipe: id, n }); win.data.n[id] = 1; }; });
    },
  });
  w.follow(fn => ui.state.on('any', fn), () => JSON.stringify([ui.state.v.me?.bag, ui.state.v.me?.recipes, ui.state.v.ui.cook]));
  return w;
}
registerWindow('cook', openCook);
