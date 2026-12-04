// A shop (server 'win' kind 'shop'): the seller's goods as a grid like your bag, side by side with your own bag
// (game-standards: an ARPG shop is a grid like your bag). LOOK, THEN BUY (owner 2026-11-25: "Shops instantly purchase
// items on mobile so you can't read their description"): a tap / click / the pad's A on any item only picks it; the
// details pane shows the one item card (the tooltip's own, with the compare against what you wear and the price) and
// the one button that commits — "Buy — N gold" for the seller's goods, "Sell — N gold" for yours — greyed with the
// reason when your gold is short. Only a rare find or a real upgrade asks before it is sold (#222, js/game/sell-ask.js),
// and that question has "Don't ask again until I close the shop". Desktop: the pane is a column beside the
// grids; phone: it is pinned at the bottom of the window. kind 'repair' goes to the repair window.
// BUY BACK (owner report #175, 2026-11-28): what you sold this visit sits under your bag as "Sold this visit"
// (the server's `sold` list); "Buy back — N gold" returns it for exactly what you were paid. Closing the window tells
// the server ('shop-close') and the list is gone; walking away closes it too (server/world.js slowTick).
import { openWin, findWin } from './kit.js';
import { askCheck, ask } from '../../../../../shared/dialog.js';
import { SORTS, sortItems, sellBatch, rarityCounts, rarityOf as bulkRarity, BULK_WORD } from '../../game/shop-sort.js';
import { sellAsk } from '../../game/sell-ask.js';
import { slotFor } from '../../game/gear.js';
import { itemCell, goldOf, wirePick, dropGonePick, pickFoot, pickRef, cellTips, pickWatch } from './win-services.js';
import { open as openService } from './win-services.js';
import { itemCardHtml, itemModel } from './tip.js';
import { sellPrice } from '../../game/gear.js';
import { fmt } from '../../../../../shared/format.js';
import { glyph } from './icons.js';

const SORT_KEY = 'oathwild.shopSort';
const savedSort = () => { try { const v = localStorage.getItem(SORT_KEY); return SORTS.some(x => x.id === v) ? v : 'new'; } catch { return 'new'; } };
/** Would selling this be worth a question (a rare find, an upgrade: #222)? Those are left out of "Sell all". */
function worthAsking(app, c, it) {
  const slot = slotFor(it, c);
  return !!sellAsk(it, itemModel(app, `bag:${it.id}`)?.m, { emptySlot: !!slot && !c.gear?.[slot] });
}

export function open(app, opts = {}) {
  if (opts.kind === 'repair') return openService(app, opts);
  app.lastShop = opts;
  const fresh = !findWin('shop');
  const w = openWin({
    id: 'shop', title: opts.name || 'Shop', sub: 'Buy and sell', size: 'wide', cls: 'ow-shop ow-pickwin',
    render(body, tab, w) {
      const d = app.lastShop || opts;
      const c = app.me?.char; if (!c) return '';
      const gold = goldOf(app);
      // #243: one sort for both grids (remembered), and "Sell all" by rarity under the bag
      const how = w.data.sort || (w.data.sort = savedSort());
      const stock = sortItems(d.stock || [], how, s => s.price, x => x.item);
      const bag = sortItems(c.bag || [], how, it => sellPrice(app.rules, c, it));
      const bulk = rarityCounts(bag);
      const sorts = `<div class="ow-shop-sort" role="group" aria-label="Sort by"><span>Sort</span>${SORTS.map(x => `<button type="button" class="ow-chip${x.id === how ? ' is-on' : ''}" data-sort="${x.id}" aria-pressed="${x.id === how}">${x.label}</button>`).join('')}</div>`;
      const sellAll = bulk.length ? `<div class="ow-shop-bulk"><span>Sell all</span>${bulk.map(b => `<button type="button" class="ow-chip rar-${b.r}" data-sellall="${b.r}">${fmt(b.n)} ${BULK_WORD[b.r]}</button>`).join('')}</div>` : '';
      const sold = d.sold || [];
      dropGonePick(w, [...stock.map(s => `buy:shop:${s.item.id}`), ...bag.map(it => `sell:bag:${it.id}`), ...sold.map(s => `back:sold:${s.item.id}`)]);
      const tip = cellTips(app);
      body.innerHTML = `${sorts}<div class="ow-shop-cols">
        <section class="ow-shop-col"><h3>${glyph('coin', 18)} For sale <span class="ow-shop-n">${fmt(stock.length)}</span></h3>
          ${stock.length ? `<div class="ow-shop-grid">${stock.map(s => itemCell(s.item, { ref: `shop:${s.item.id}`, price: s.price, pick: `buy:shop:${s.item.id}`, sel: w.data.sel === `buy:shop:${s.item.id}`, disabled: gold < s.price, why: gold < s.price ? `${fmt(s.price - gold)} gold short` : '', tip })).join('')}</div>` : '<p class="ow-empty">Sold out. New goods come in every half hour.</p>'}
        </section>
        <section class="ow-shop-col"><h3>${glyph('weight', 18)} Your bag <span class="ow-shop-n">${fmt(bag.length)}</span></h3>${sellAll}
          ${bag.length ? `<div class="ow-shop-grid">${bag.map(it => itemCell(it, { ref: `bag:${it.id}`, price: sellPrice(app.rules, c, it), sell: true, pick: `sell:bag:${it.id}`, sel: w.data.sel === `sell:bag:${it.id}`, tip })).join('')}</div>` : '<p class="ow-empty">Your bag is empty.</p>'}
          <div class="ow-shop-sold"><h3>${glyph('refresh', 18)} Sold this visit <span class="ow-shop-n">${fmt(sold.length)}</span></h3>
          ${sold.length ? `<div class="ow-shop-grid">${sold.map(s => itemCell(s.item, { ref: `sold:${s.item.id}`, price: s.price, pick: `back:sold:${s.item.id}`, sel: w.data.sel === `back:sold:${s.item.id}`, disabled: gold < s.price, why: gold < s.price ? `${fmt(s.price - gold)} gold short` : '', tip })).join('')}</div>` : ''}
          <p class="ow-shop-sold-note">${sold.length ? 'Buy any of these back for what you were paid, until you close the shop.' : 'Sold something by mistake? It waits here to buy back for what you were paid, until you close the shop.'}</p></div>
        </section></div>`;
      wirePick(app, w, body);
      for (const b of body.querySelectorAll('[data-sort]')) b.onclick = () => { w.data.sort = b.dataset.sort; try { localStorage.setItem(SORT_KEY, w.data.sort); } catch { /* private mode */ } w.render(); };
      for (const b of body.querySelectorAll('[data-sellall]')) b.onclick = async () => {
        const r = b.dataset.sellall, ch = app.me?.char; if (!ch) return;
        const list = sellBatch(ch.bag || [], r, { keep: it => worthAsking(app, ch, it) });
        const kept = (ch.bag || []).filter(it => bulkRarity(it) === r).length - list.length;
        if (!list.length) { app.toast(`Every ${BULK_WORD[r]} item in your bag is an upgrade or a rare find: sell those one by one.`, 'info', 3500); return; }
        const sum = list.reduce((a, it) => a + sellPrice(app.rules, ch, it), 0);
        const ok = await ask({ title: `Sell ${fmt(list.length)} ${BULK_WORD[r]} item${list.length === 1 ? '' : 's'}?`, text: `They sell for ${fmt(sum)} gold. ${kept > 0 ? `${fmt(kept)} upgrade${kept === 1 ? '' : 's'} stay in your bag. ` : ''}The latest 24 sales can be bought back until you close the shop.`, ok: 'Sell them', cancel: 'Keep them' });
        if (ok) app.act('sell', { npc: (app.lastShop || opts).npc, items: list.map(it => it.id) });
      };
    },
    foot(f, w) {
      const d = app.lastShop || opts;
      const c = app.me?.char; if (!c) return;
      const gold = goldOf(app);
      const k = w.data.sel, ref = pickRef(k);
      let card = '', act = null;
      if (k?.startsWith('buy:')) {
        const s = (d.stock || []).find(x => `shop:${x.item.id}` === ref);
        if (s) {
          const short = gold < s.price;
          card = itemCardHtml(app, ref, { price: s.price });
          act = { label: `Buy — ${fmt(s.price)} gold`, sub: short ? `${fmt(s.price - gold)} gold short` : '', disabled: short, icon: glyph('coin', 18), run: () => app.act('buy', { npc: d.npc, item: s.item.id }) };
        }
      } else if (k?.startsWith('back:')) {
        const s = (d.sold || []).find(x => `sold:${x.item.id}` === ref);
        if (s) {
          const short = gold < s.price;
          card = itemCardHtml(app, ref, { price: s.price });
          act = { label: `Buy back — ${fmt(s.price)} gold`, sub: short ? `${fmt(s.price - gold)} gold short` : 'What you were paid', disabled: short, icon: glyph('coin', 18), run: () => app.act('buyback', { npc: d.npc, item: s.item.id }) };
        }
      } else if (k?.startsWith('sell:')) {
        const it = (c.bag || []).find(x => `bag:${x.id}` === ref);
        if (it) {
          const price = sellPrice(app.rules, c, it);
          card = itemCardHtml(app, ref, { price, sell: true });
          act = {
            label: `Sell — ${fmt(price)} gold`, icon: glyph('coin', 18),
            run: async () => {
              // #222: ask only for a rare find or a real upgrade over what you wear, and never again this visit once
              // "Don't ask again until I close the shop" was ticked (w.data lives as long as the window)
              const slot = slotFor(it, c);
              const q = w.data.noAsk ? null : sellAsk(it, itemModel(app, ref)?.m, { emptySlot: !!slot && !c.gear?.[slot] });
              if (q) {
                const r = await askCheck({ title: `Sell ${it.name}?`, text: `${q.why} It sells for ${fmt(price)} gold.`, check: "Don't ask again until I close the shop", ok: 'Sell it', cancel: 'Keep it' });
                if (!r.ok) return;
                if (r.checked) w.data.noAsk = true;
              }
              app.act('sell', { npc: d.npc, item: it.id });
            },
          };
        }
      }
      pickFoot(app, f, w, { card, act, empty: 'Pick an item to see it here, then buy or sell it.' });
    },
    onClose() { const npc = (app.lastShop || opts).npc; app.lastShop = null; if (npc) app.act('shop-close', { npc }); },
  });
  return pickWatch(app, w, fresh);
}
