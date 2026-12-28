// Far Wilds C5 — the shops' window (UI Kit window: phone full screen, a side panel on a computer; the scroll is kept on
// every redraw — the window's own keepView). Phone first (lessons 10): a gear row picked shows its whole card inline under
// the list, with Buy; draughts, food and materials buy with one tap.
//   openStore(app, town)            the general store: draughts by the town's ring, animal food (js/rules/shop.js storeStock)
//   openMerchant(app, ev)           the travelling merchant's wagon: today's goods (merchantStock), each sold once
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { describeItem } from '../../../oathwild/js/rules/describe.js';
import { plainTerms } from '../../../oathwild/js/rules/terms.js';
import { slotFor, SLOT_NAME, equipRefusal } from '../../../oathwild/js/game/gear.js';
import { itemIcon } from '../../../oathwild/js/client/ui/icons.js';
import { storeStock, merchantStock, buy, buyRefusal, shopState } from '../rules/shop.js';
import { dayOf } from '../rules/events.js';
import { distanceOf, ringAt } from '../rules/bands.js';
import { line } from '../rules/talk.js';
import { discounted } from '../rules/rep.js';
import { icon } from './icons.js';
import { rarityOf } from './drops.js';

const RARITY_NAME = { normal: 'Common', magic: 'Magic', rare: 'Rare', set: 'Set', legendary: 'Legendary', unique: 'Unique' };

function gearCard(app, row) {
  const { rules } = app, char = app.char, it = row.item, slot = slotFor(it, char), d = describeItem(rules, char, it, { slot }), r = rarityOf(it);
  const rows = (d.rows || []).map(x => `<li><span>${esc(plainTerms(x.label))}</span><b>${esc(plainTerms(String(x.value)))}</b></li>`).join('');
  const lines = (d.lines || []).map(l => `<li>${esc(plainTerms(l))}</li>`).join('');
  const cmp = d.compare?.length ? `<h4>Against what you wear (${esc(SLOT_NAME[slot] || slot)})</h4><ul class="fw-cmp">${d.compare.map(c => `<li class="${c.better === true ? 'fw-up' : c.better === false ? 'fw-down' : ''}"><span>${esc(plainTerms(c.label))}</span><b>${esc(String(c.then))}</b><b>${esc(String(c.now))}</b></li>`).join('')}</ul>` : '';
  const wear = equipRefusal(rules, char, it, slot);
  return `<article class="fw-card fw-r-${r}"><header>${itemIcon(it, 52) || ''}<div><h3>${esc(it.name)}</h3><p>${esc(RARITY_NAME[r] || r)}${it.ilvl ? ` · item level ${fmt(it.ilvl)}` : ''}</p></div></header>
    ${rows ? `<ul class="fw-rows">${rows}</ul>` : ''}${lines ? `<ul class="fw-lines">${lines}</ul>` : ''}${cmp}
    ${wear ? `<p class="fw-why">${esc(plainTerms(wear))}</p>` : ''}</article>`;
}

function openShop(app, { id, title, say, stock, day, note, town = null }) {
  const st = { pick: null };
  return app.windows.open({
    id, title, size: 'narrow', cls: 'fw-shopwin',
    render(body) {
      const char = app.char, rows = stock(), bagSize = app.T.bagSize, sold = shopState(char.fw);
      const isSold = r => r.once && sold.day === day && sold.bought.includes(r.id);
      const li = r => {
        const why = isSold(r) ? 'Sold' : buyRefusal(app.D, char, r, { bagSize, day });
        const pic = r.kind === 'gear' ? (itemIcon(r.item, 40) || '') : `<i class="fw-shop-ico" style="--c:${esc(r.colour || '#e2b25a')}">${icon(r.icon || (r.kind === 'mat' ? 'ore' : 'flask'), 22)}</i>`;
        const sub = r.kind === 'gear' ? `${RARITY_NAME[rarityOf(r.item)] || ''} · item level ${fmt(r.item.ilvl || 1)}` : r.kind === 'food' ? 'Animals follow whoever carries it' : r.kind === 'draught' ? 'Goes on your belt' : 'Materials';
        const pickable = r.kind === 'gear';
        return `<li class="${r.kind === 'gear' ? `fw-r-${rarityOf(r.item)}` : ''}${st.pick === r.id ? ' fw-sel' : ''}${isSold(r) ? ' fw-sold' : ''}">${pic}<div>${pickable ? `<button type="button" class="fw-linkbtn" data-pick="${esc(r.id)}"><b>${esc(r.name)}</b></button>` : `<b>${esc(r.name)}</b>`}<small>${esc(sub)}</small></div>
          <button type="button" class="uk-btn" data-buy="${esc(r.id)}" ${why ? 'disabled' : ''} aria-label="Buy ${esc(r.name)} for ${fmt(r.price)} gold">${isSold(r) ? 'Sold' : `${icon('coin', 16)} ${fmt(r.price)}`}</button></li>`;
      };
      const pickRow = rows.find(r => r.id === st.pick);
      body.innerHTML = `<div class="fw-shop"><p class="fw-say">${esc(say)}</p>
        <p class="fw-h">${note ? esc(note) : 'For sale'} <span class="fw-dim">${fmt(char.gold || 0)} gold</span></p>
        <ul class="fw-sell fw-shoplist">${rows.map(li).join('') || '<li class="fw-dim">Nothing left today.</li>'}</ul>
        ${pickRow ? gearCard(app, pickRow) : rows.some(r => r.kind === 'gear') ? '<p class="fw-dim">Pick a piece to see all it does.</p>' : ''}</div>`;
      body.onclick = e => {
        const p = e.target.closest('[data-pick]'); if (p) { st.pick = st.pick === p.dataset.pick ? null : p.dataset.pick; app.windows.find(id)?.render(); return; }
        const b = e.target.closest('[data-buy]'); if (!b) return;
        const r = rows.find(x => x.id === b.dataset.buy);
        const res = buy(app.D, char, r, { bagSize, day });
        if (!res.ok) { app.toast(res.why, 'bad', 2000); return; }
        app.cue('pickup.normal');
        app.toast(`Bought ${r.name}${r.kind === 'gear' ? ': it is in your bag' : ''}.`, 'good', 2200);
        if (r.kind === 'draught') app.hud.beltChanged?.();
        if (r.kind === 'gear') app.bag?.refresh?.();
        if (town) app.repGain?.(town, 'gold', r.price);
        app.save?.(); app.windows.find(id)?.render();
      };
    },
  });
}

export function openStore(app, town) {
  const ri = ringAt(app.D, distanceOf(town.x, town.z, app.play.start)).index;
  // C5: friends of the town pay less (js/rules/rep.js)
  const stock = storeStock(app.D, ri).map(r => ({ ...r, price: discounted(app.D, app.char.fw, town, r.price) }));
  return openShop(app, { id: 'store', title: `${town.name}: the general store`, say: line(app.D, 'store', 'talk', (app.char.level || 1) + town.id.length, { town: town.name }), stock: () => stock, day: 0, town });
}

export function openMerchant(app, ev) {
  const stock = merchantStock(app.rules, app.D, app.seed, ev), day = dayOf(app.char.fw.clock);
  return openShop(app, { id: 'merchant', title: `${ev.name}: the wagon`, say: line(app.D, 'merchant', 'talk', day, {}), stock: () => stock, day, note: 'Today only' });
}
