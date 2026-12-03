// The shop (PLAN §3.21, owner: "detailed with many tools, not MVP"). One shell for every seller, driven by the sim's
// shop view (ui op 'shop'). EVERY number shown comes from the view or a quote() result (lessons rule 64: the preview is
// exactly the result) — this file does no price arithmetic of its own, and tests/client/ui-shop.test.mjs checks it.
// Tabs Buy · Sell · Buy back · Orders; a basket (several lines, the total and coins left after, one Buy basket, bag
// space checked); quantity steppers with hold-to-repeat, ×10 and a Max that names its limit; sort; filter chips (In
// season · Ripens in time · Regrows · Can afford); search; Compare up to 3; the 14-day price line; daily deals; the full
// seed card; who loves it (learned only); the keeper (a live 3D portrait slot, their line, friendship discount);
// opening hours (amber 30 min before closing). Pad: LB / RB tabs, A select, X add to basket, Y compare tick,
// LT / RT quantity, Start buy basket.
//
// UP messages: { type:'ui', op:'open', shop, tab } (switch tab / refresh) · { op:'quote', shop, tab, lines:[{item,n,q?}] }
// (basket changed or a sell line → a quote + the view's basket) · { op:'buy', shop, quote } · { op:'sell', shop, item, q,
// n, quote } · { op:'undo', shop } · { op:'buyback', shop, item, q, n } · { op:'order', shop, item, n } · { op:'close', shop }
// The view's shape (tab rows) is documented at the bottom of js/net/protocol.js and in the checklist interface notes.
import { fmt, pct } from '../../../../../shared/format.js';
import { openWin, esc } from './kit.js';
import { glyph, itemIcon, hearts } from './icons.js';
import { itemName, personName, seasonName, hourText, qualityWord } from './names.js';
import { itemCardHtml, lovedByKnown } from './card.js';
import { sparkline } from './journal.js';
import { registerWindow } from './index.js';
import { pickLine } from '../../sim/talk.js';
import { timeName } from '../../sim/sky.js';

export const SHOP_TABS = [['buy', 'Buy'], ['sell', 'Sell'], ['buyback', 'Buy back'], ['orders', 'Orders']];
export const SORTS = [['profit', 'Profit a day'], ['price', 'Price'], ['name', 'Name'], ['days', 'Days to grow'], ['season', 'In season first']];
export const FILTERS = [['season', 'In season'], ['ripens', 'Ripens in time'], ['regrows', 'Regrows'], ['afford', 'Can afford']];
/** where a garage buy goes (row.facts.arrives from the sim's machineFacts) */
const ARRIVES = { now: 'waits in your garage today', tomorrow: 'ready tomorrow morning' };
/** shop sections (shops.json stock row `section`), in order; rows with none come first, unheaded */
export const SECTIONS = [['vehicles', 'Vehicles'], ['attachments', 'Tractor attachments']];
const LIMIT_WORDS = { coins: 'what you can pay', bag: 'bag space', stock: 'in stock', have: 'what you have' };
export const COMPARE_MAX = 3;

/**
 * Pure: the keeper's line over the counter. The sim's own line when it sends one; else the keeper's `shop` lines
 * (data/lines/<keeper>.txt: by friendship, time of day, season, weather) picked the way the sim picks (same seed per
 * day), then a greeting; a keeper with no lines yet (a later round's shop) says a plain welcome. Never empty.
 */
export function keeperLine(view, { lines = {}, clock = null, weather = null, name = '', seed = 0, data = null } = {}) {
  if (view?.line) return view.line;
  const season = clock?.season || 'spring';
  const have = { lvl: Math.round(view?.friend?.hearts || 0), season, time: clock?.minute != null ? timeName(clock.minute, season, data) : 'day', weather: weather?.kind || 'clear', mood: 'fine', place: view?.shop };
  const short = String(name || '').trim().split(/s+/)[0] || 'friend';
  const opts = { day: ((clock?.year || 1) - 1) * 112 + ['spring', 'summer', 'autumn', 'winter'].indexOf(season) * 28 + (clock?.day || 1), seed, person: view?.keeper || '', vars: { player: { short, name: name || short } } };
  const own = lines[view?.keeper];
  const pick = own && (pickLine(own, 'shop', have, {}, opts) || pickLine(own, 'greet', have, {}, opts));
  if (pick?.text && !/{[a-z_.~|]+}/.test(pick.text)) return pick.text;
  const hello = have.time === 'evening' || have.time === 'night' ? 'Evening' : have.time === 'day' ? 'Afternoon' : 'Morning';
  return `${hello}. Welcome to ${view?.name || 'the shop'}. Have a look round.`;
}

/** Pure: the rows to show for a view + the player's sort / filters / search (no numbers are made here). */
export function shopRows(view, { sort = 'profit', filters = [], search = '', season = null } = {}) {
  let rows = [...(view?.rows || [])];
  const f = new Set(filters);
  if (f.has('season') && season) rows = rows.filter(r => !r.facts?.seasons || r.facts.seasons.includes(season));
  if (f.has('ripens')) rows = rows.filter(r => r.facts?.ripensInTime !== false);
  if (f.has('regrows')) rows = rows.filter(r => !!r.facts?.regrow);
  if (f.has('afford')) rows = rows.filter(r => r.price == null || r.price <= (view.purse ?? Infinity));
  const q = search.trim().toLowerCase();
  if (q) rows = rows.filter(r => itemName(r.item).toLowerCase().includes(q));
  const by = {
    profit: (a, b) => (b.facts?.profitPerDay ?? -1e9) - (a.facts?.profitPerDay ?? -1e9),
    price: (a, b) => (a.price ?? 0) - (b.price ?? 0),
    name: (a, b) => itemName(a.item).localeCompare(itemName(b.item)),
    days: (a, b) => (a.facts?.days ?? 1e9) - (b.facts?.days ?? 1e9),
    season: (a, b) => Number(!!b.facts?.seasons?.includes(season)) - Number(!!a.facts?.seasons?.includes(season)),
  }[sort];
  // greyed rows keep their place but sink below the ones you can buy
  return rows.sort((a, b) => Number(b.ok !== false) - Number(a.ok !== false) || (by ? by(a, b) : 0));
}

/** Why a row is greyed, written on the row (rule 10): the sim's reason, else "Ripens on …: after the season". */
export function rowReason(r) {
  if (r.ok === false && r.why) return r.why;
  if (r.facts?.ripensInTime === false && r.facts.ripensOn) return `Ripens on ${seasonName(r.facts.ripensOn.season)} ${fmt(r.facts.ripensOn.day)}: after the season`;
  return '';
}

/** The key facts by kind, all from row.facts. */
export function rowFacts(r) {
  const f = r.facts || {}, out = [];
  if (f.days != null) out.push(`${fmt(f.days)} days`);
  if (f.regrow) out.push(`regrows every ${fmt(f.regrow)}`);
  if (f.profitPerDay != null) out.push(`+${fmt(f.profitPerDay)} a day a tile`);
  if (f.improves) out.push(f.improves);
  if (f.produce) out.push(f.produce);
  if (f.seats != null) out.push(`${fmt(f.seats)} seats`);
  if (f.crates != null) out.push(`${fmt(f.crates)} crates`);
  if (f.speed != null) out.push(`${fmt(f.speed)} km/h`);
  if (f.width != null) out.push(`works ${fmt(f.width)} tiles wide`);
  if (f.logs != null) out.push(`${fmt(f.logs)} logs`);
  if (f.tank != null) out.push(`waters ${fmt(f.tank)} tiles a tank`);
  if (f.hopper != null) out.push(`holds ${fmt(f.hopper)}`);
  if (f.seeds != null) out.push(`${fmt(f.seeds)} seeds`);
  if (f.bays != null) out.push(`+${fmt(f.bays)} garage bays`);
  if (f.quality) out.push(`quality +${fmt(f.quality)}`);
  if (f.soil) out.push(`soil +${fmt(f.soil)}`);
  if (f.arrives) out.push(ARRIVES[f.arrives] || '');
  if (f.deliver != null) out.push(`delivered in ${fmt(f.deliver)} ${f.deliver === 1 ? 'day' : 'days'}`);
  if (r.bin != null) out.push(`bin ${fmt(r.bin)}`);
  if (r.best) out.push(`${esc(r.best.where)} ${fmt(r.best.price)}`);
  return out;
}

const priceHtml = r => (r.was != null && r.was !== r.price ? `<s>${fmt(r.was)}</s> ${glyph('next', 10)} <b>${fmt(r.price)}</b>${r.deal ? ` ${glyph('star', 12)}` : ''}` : `<b>${fmt(r.price)}</b>`) + ' ◉';
const trendHtml = t => (t > 0 ? `<span class="lf-shop-up" aria-label="price up">${glyph('up', 12)}</span>` : t < 0 ? `<span class="lf-shop-down" aria-label="price down">${glyph('down', 12)}</span>` : '');

export function rowHtml(r, { sel = false, cmp = false, tab = 'buy' } = {}, data = null) {
  const why = rowReason(r), off = r.ok === false || r.facts?.ripensInTime === false;
  const key = `${r.item}:${r.q ?? 0}`;
  return `<li class="lf-shop-row${sel ? ' is-sel' : ''}${off ? ' is-off' : ''}" data-key="${esc(key)}">
    <button type="button" class="lf-shop-pick" data-row="${esc(key)}" aria-pressed="${sel}">
      <span class="lf-shop-ico">${itemIcon(r.item, 32, data)}</span>
      <span class="lf-shop-name"><b>${esc(itemName(r.item))}</b>${r.q ? `<span class="lf-ribbon q${r.q}">${esc(qualityWord(r.q))}</span>` : ''}${r.n != null && tab !== 'buy' ? ` <span class="lf-dim">× ${fmt(r.n)}</span>` : ''}
        <small>${rowFacts(r).join(' · ')}</small>${why ? `<em class="lf-shop-why">${esc(why)}</em>` : ''}</span>
      <span class="lf-shop-price">${r.price != null ? priceHtml(r) : ''}${trendHtml(r.trend)}</span>
    </button>
    ${tab === 'buy' ? `<button type="button" class="lf-shop-cmp" data-cmp="${esc(key)}" aria-pressed="${cmp}" aria-label="Compare ${esc(itemName(r.item))}">${glyph(cmp ? 'check' : 'scales', 18)}</button>` : ''}
  </li>`;
}

/** The detail pane: the full card + seed facts + the price line + the quantity tools. Numbers: row, view, quote only. */
export function detailHtml(ui, view, r, st, quote) {
  if (!r) return `<p class="lf-empty">Choose something to see everything about it.</p>`;
  const f = r.facts || {}, tab = view.tab || 'buy';
  const rows = [];
  if (f.seasons) rows.push(['Seasons', f.seasons.map(seasonName).join(', ')]);
  if (f.days != null) rows.push(['Grows in', `${fmt(f.days)} days`]);
  rows.push(['Regrows', f.regrow ? `every ${fmt(f.regrow)} days` : 'no']);
  if (Array.isArray(f.sell)) rows.push(['Sells (Fair, Good, Fine, Prize)', f.sell.map(n => fmt(n)).join(' · ')]);
  if (f.profitPerDay != null) rows.push(['Profit a day a tile', `+${fmt(f.profitPerDay)} ◉`]);
  if (f.profitSeason != null) rows.push(['Profit a tile, rest of the season', `+${fmt(f.profitSeason)} ◉`]);
  if (f.ripensOn) rows.push(['Ripens in time', f.ripensInTime ? `yes, ${seasonName(f.ripensOn.season)} ${fmt(f.ripensOn.day)}` : `no: ${seasonName(f.ripensOn.season)} ${fmt(f.ripensOn.day)}, after the season`]);
  if (f.water) rows.push(['Watering', f.water]);
  if (f.trellis) rows.push(['Needs', 'a trellis']);
  const machine = f.seats != null || f.width != null || f.hitches || f.bays != null || f.logs != null;
  const mrows = machineRows(f);
  const hist = view.price14?.[r.item];
  const seed = ui.data?.items?.[r.item]?.kind === 'seed';
  const loved = lovedByKnown(ui, ui.data?.items?.[r.item]?.plants || r.item);
  const limit = quote?.limit;
  return `${itemCardHtml(ui, { item: r.item, q: r.q || 0, n: 1 }, { price: tab === 'buy' || tab === 'orders' ? r.price : null, sellHere: tab === 'sell' ? r.price : null, lovedBy: loved, noBin: true })}
    ${seed || f.days != null ? `<dl class="lf-shop-facts">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}
    ${machine ? `<dl class="lf-shop-facts">${mrows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
    ${hist ? `<div class="lf-shop-hist"><span>Price, last 14 days</span>${sparkline(hist)}<small>low ${fmt(Math.min(...hist))} · high ${fmt(Math.max(...hist))} · today ${fmt(hist[hist.length - 1])}</small></div>` : ''}
    ${r.ok === false ? '' : `<div class="lf-shop-qty" role="group" aria-label="How many">
      <button type="button" class="lf-shop-qbtn" data-q="-1" aria-label="One fewer">${glyph('minus', 16)}</button>
      <output class="lf-shop-n">${fmt(st.n)}</output>
      <button type="button" class="lf-shop-qbtn" data-q="1" aria-label="One more">${glyph('plus', 16)}</button>
      <button type="button" class="lf-b is-small" data-q="10">×10</button>
      ${limit?.max != null ? `<button type="button" class="lf-b is-small" data-max="${limit.max}">Max ${fmt(limit.max)} (${esc(LIMIT_WORDS[limit.why] || limit.why)})</button>` : ''}
    </div>
    <div class="lf-shop-acts">${tab === 'buy' ? `<button type="button" class="lf-b is-main" data-add>${glyph('basket', 18)}<span>Add to basket</span></button>`
      : tab === 'sell' ? `<button type="button" class="lf-b is-main" data-sell>Sell ${fmt(st.n)}</button>${r.n > 1 && r.allCoins != null ? `<button type="button" class="lf-b" data-sell-all>All ${fmt(r.n)} for ${fmt(r.allCoins)} ◉</button>` : ''}`
      : tab === 'buyback' ? `<button type="button" class="lf-b is-main" data-buyback>Buy back ${fmt(st.n)}</button>`
      : `<button type="button" class="lf-b is-main" data-order>Order ${fmt(st.n)}</button>`}</div>`}`;
}

/** A vehicle's / attachment's numbers for the detail pane (all from row.facts, rounded by the sim). */
export function machineRows(f = {}) {
  const out = [];
  if (f.seats != null) out.push(['Seats', fmt(f.seats)]);
  if (f.crates != null) out.push(['Crate spaces', fmt(f.crates)]);
  if (f.speed != null) out.push(['Top speed', `${fmt(f.speed)} km/h`]);
  if (f.offroad) out.push(['Goes', f.offroad]);
  if (f.width != null) out.push(['Works a strip', `${fmt(f.width)} tiles wide`]);
  if (f.logs != null) out.push(['Carries', `${fmt(f.logs)} logs`]);
  if (f.tank != null) out.push(['Tank', `${fmt(f.tank)} tiles of water`]);
  if (f.hopper != null) out.push(['Hopper', `${fmt(f.hopper)} crops`]);
  if (f.seeds != null) out.push(['Seed hopper', `${fmt(f.seeds)} seeds`]);
  if (f.hitches?.length) out.push(['Hitches to', f.hitches.join(', ')]);
  if (f.bays != null) out.push(['Garage bays', `+${fmt(f.bays)}`]);
  if (f.arrives) out.push(['Delivery', f.arrives === 'now' ? 'driven to your garage at once' : 'done overnight']);
  return out;
}

/** Pure: list rows grouped by section (rows without one first, then Vehicles, then Tractor attachments), each group
 *  keeping the given order → [{ section: id | null, title: string | null, rows }] */
export function sectionGroups(rows) {
  const out = [{ section: null, title: null, rows: rows.filter(r => !r.section || !SECTIONS.some(([id]) => id === r.section)) }];
  for (const [id, title] of SECTIONS) out.push({ section: id, title, rows: rows.filter(r => r.section === id) });
  return out.filter(g => g.rows.length);
}

/** The basket bar: lines from view.basket (the sim's coins per line), total + coins after from the quote. */
export function basketHtml(view, quote) {
  const b = view.basket || [];
  if (!b.length) return `<span class="lf-shop-btxt lf-dim">Basket empty</span>`;
  const room = quote?.after?.bagFree;
  return `<span class="lf-shop-btxt"><b>Basket:</b> ${b.map(l => `${esc(itemName(l.item))} × ${fmt(l.n)} (${fmt(l.coins)})`).join(', ')}</span>
    ${quote ? `<span class="lf-shop-btotal">Total <b>${fmt(Math.abs(quote.coins))} ◉</b> → you'll have ${fmt(quote.after?.purse)}${room != null && room < 0 ? ` · <em class="lf-shop-why">Needs ${fmt(-room)} more free ${-room === 1 ? 'slot' : 'slots'}</em>` : ''}</span>` : ''}
    ${quote?.ok === false && quote.why ? `<em class="lf-shop-why">${esc(quote.why)}</em>` : ''}`;
}

/** Compare up to 3 rows side by side: best green, worst red, from row.facts only. */
export function compareHtml(rows) {
  if (!rows.length) return '';
  const lines = [
    ['Price', r => r.price, 'low'], ['Days to grow', r => r.facts?.days, 'low'], ['Regrows every', r => r.facts?.regrow, 'low'],
    ['Sells, Good', r => r.facts?.sell?.[1], 'high'], ['Sells, Prize', r => r.facts?.sell?.[3], 'high'],
    ['Profit a day a tile', r => r.facts?.profitPerDay, 'high'], ['Profit, rest of season', r => r.facts?.profitSeason, 'high'],
    ['Seats', r => r.facts?.seats, 'high'], ['Crate spaces', r => r.facts?.crates, 'high'], ['Top speed, km/h', r => r.facts?.speed, 'high'], ['Strip, tiles', r => r.facts?.width, 'high'],
  ].filter(([, get]) => rows.some(r => get(r) != null));
  return `<table class="lf-shop-cmpt"><thead><tr><th></th>${rows.map(r => `<th>${esc(itemName(r.item))}</th>`).join('')}</tr></thead><tbody>${lines.map(([label, get, better]) => {
    const vals = rows.map(get), nums = vals.filter(v => typeof v === 'number');
    const best = better === 'low' ? Math.min(...nums) : Math.max(...nums), worst = better === 'low' ? Math.max(...nums) : Math.min(...nums);
    return `<tr><th>${esc(label)}</th>${vals.map(v => `<td class="${nums.length > 1 && v === best ? 'lf-good-t' : nums.length > 1 && v === worst ? 'lf-bad-t' : ''}">${v == null ? 'none' : fmt(v)}</td>`).join('')}</tr>`;
  }).join('')}</tbody></table>`;
}

function openShop(ui, opts = {}) {
  const st = { sel: null, n: 1, sort: 'profit', filters: ['season'], search: '', cmp: [], showCmp: false, undoUntil: 0 };
  const v = () => ui.state.v.shop || {};
  const rowOf = key => (v().rows || []).find(r => `${r.item}:${r.q ?? 0}` === key);
  const send = (op, extra = {}) => ui.send({ type: 'ui', op, shop: v().shop, ...extra });
  const w = openWin({
    id: 'shop', title: v().name || 'Shop', size: 'wide', cls: 'lf-shop', menu: () => ui.open('menu'),
    right: () => `<span class="lf-shop-hours${v().hours?.closingSoon ? ' is-late' : ''}">${glyph('clock', 16)}<span class="lf-shop-hours-w"> Open till</span> ${hourText(v().hours?.close)}</span><span class="lf-coin">◉ ${fmt(v().purse)}</span>`,
    tabs: SHOP_TABS.map(([id, label]) => ({ id, label })), tab: opts.tab || v().tab || 'buy',
    render(body, tab, win) {
      const view = v(), q = ui.state.v.quote, season = ui.state.v.clock?.season;
      if ((view.tab || 'buy') !== tab) { send('open', { tab }); }
      const rows = shopRows(view, { sort: st.sort, filters: tab === 'buy' ? st.filters : [], search: st.search, season });
      if (st.sel && !rowOf(st.sel)) st.sel = null;
      const sel = st.sel ? rowOf(st.sel) : null;
      const friend = view.friend || {};
      const deals = (view.deals || []).map(d => `${esc(itemName(d.item))} −${pct(d.off)}`).join(' · ');
      const undo = ui.state.v.result?.undo && performance.now() < st.undoUntil ? ui.state.v.result : null;
      body.innerHTML = `
        <header class="lf-shop-keeper"><div class="lf-shop-portrait" data-portrait="${esc(view.keeper || '')}" aria-label="${esc(personName(view.keeper))}"></div>
          <div class="lf-shop-say"><p class="lf-shop-line">“${esc(keeperLine(view, { lines: ui.data.lines, data: ui.data, clock: ui.state.v.clock, weather: ui.state.v.weather, name: ui.state.v.me?.name }))}”</p>
            <p class="lf-shop-friend">${esc(personName(view.keeper))} ${hearts(friend.hearts || 0, 12)}${friend.off ? ` <b>Friends' price −${pct(friend.off)}</b>` : ''}</p></div></header>
        ${deals && tab === 'buy' ? `<p class="lf-shop-deals">${glyph('star', 16)}<b>Deals today:</b> ${deals}</p>` : ''}
        ${undo ? `<button type="button" class="lf-b is-small lf-shop-undo" data-undo>${glyph('undo', 16)}<span>Undo: ${esc(undo.label || 'last sale')}</span></button>` : ''}
        <div class="lf-shop-tools">
          <label class="lf-shop-search">${glyph('search', 16)}<input type="search" placeholder="Search" value="${esc(st.search)}" data-search aria-label="Search"></label>
          <label class="lf-shop-sort">Sort <select data-sort>${SORTS.map(([id, l]) => `<option value="${id}"${id === st.sort ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
          ${tab === 'buy' ? `<div class="lf-shop-chips" role="group" aria-label="Show">${FILTERS.map(([id, l]) => `<button type="button" class="lf-chip" data-filter="${id}" aria-pressed="${st.filters.includes(id)}">${l}</button>`).join('')}</div>` : ''}
        </div>
        <div class="lf-shop-cols">
          <ul class="lf-shop-list" data-scroll-key="list">${rows.length ? sectionGroups(rows).map(g => (g.title ? `<li class="lf-shop-section" role="presentation"><h3 class="lf-h3">${esc(g.title)}</h3></li>` : '') + g.rows.map(r => rowHtml(r, { sel: st.sel === `${r.item}:${r.q ?? 0}`, cmp: st.cmp.includes(`${r.item}:${r.q ?? 0}`), tab }, ui.data)).join('')).join('') : `<li class="lf-empty">${tab === 'buyback' ? 'Nothing sold here this visit.' : tab === 'sell' ? 'Nothing this counter buys.' : 'Nothing matches.'}</li>`}</ul>
          <div class="lf-shop-detail" data-scroll-key="detail">${st.showCmp ? `<h3 class="lf-h3">Compare</h3>${compareHtml(st.cmp.map(rowOf).filter(Boolean))}<button type="button" class="lf-b is-small" data-cmp-close>Back to the item</button>` : detailHtml(ui, view, sel, st, q)}</div>
        </div>`;
      wire(body, win);
    },
    foot(f) {
      const view = v(), q = ui.state.v.quote;
      f.innerHTML = `<div class="lf-shop-basket">${basketHtml(view, q?.op === 'buy' ? q : null)}</div>
        <button type="button" class="lf-b" data-show-cmp ${st.cmp.length ? '' : 'disabled'}>${glyph('scales', 18)}<span>Compare (${fmt(st.cmp.length)})</span></button>
        <button type="button" class="lf-b is-main" data-buy ${(view.basket || []).length && q?.op === 'buy' && q.ok !== false ? '' : 'disabled'}>Buy basket</button>`;
      f.querySelector('[data-buy]').onclick = () => { const qq = ui.state.v.quote; if (qq?.op === 'buy') send('buy', { quote: qq.id }); };
      f.querySelector('[data-show-cmp]').onclick = () => { st.showCmp = true; w.render(); };
    },
    onClose() { send('close'); },
  });
  function lines(extra) {
    const b = (v().basket || []).map(l => ({ item: l.item, n: l.n }));
    if (extra) { const i = b.findIndex(l => l.item === extra.item); if (i >= 0) b[i].n += extra.n; else b.push(extra); }
    return b;
  }
  function wire(body, win) {
    body.querySelectorAll('[data-row]').forEach(b => { b.onclick = () => { st.sel = b.dataset.row; st.n = 1; st.showCmp = false; const r = rowOf(st.sel); if (r && v().tab !== 'buy') send('quote', { tab: v().tab, lines: [{ item: r.item, n: 1, q: r.q || 0 }] }); win.render(); body.querySelector('.lf-shop-detail')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); }; });
    body.querySelectorAll('[data-cmp]').forEach(b => { b.onclick = () => { const k = b.dataset.cmp; st.cmp = st.cmp.includes(k) ? st.cmp.filter(x => x !== k) : [...st.cmp, k].slice(-COMPARE_MAX); win.render(); }; });
    body.querySelector('[data-cmp-close]')?.addEventListener('click', () => { st.showCmp = false; win.render(); });
    body.querySelectorAll('[data-filter]').forEach(b => { b.onclick = () => { const k = b.dataset.filter; st.filters = st.filters.includes(k) ? st.filters.filter(x => x !== k) : [...st.filters, k]; win.render(); }; });
    body.querySelector('[data-sort]')?.addEventListener('change', e => { st.sort = e.target.value; win.render(); });
    const s = body.querySelector('[data-search]');
    s?.addEventListener('input', () => { st.search = s.value; clearTimeout(s._t); s._t = setTimeout(() => { win.render(); const n = win.body.querySelector('[data-search]'); n?.focus(); n?.setSelectionRange?.(n.value.length, n.value.length); }, 180); });
    // quantity: − / + (hold to repeat, speeding from 1 to steps of 5), ×10, Max (the limit it names)
    body.querySelectorAll('[data-q]').forEach(b => {
      let t = 0, i = 0;
      const stepBy = () => { const d = +b.dataset.q; const k = Math.abs(d) === 10 ? 10 : i > 8 ? 5 : 1; st.n = Math.max(1, st.n + Math.sign(d) * k); const o = body.querySelector('.lf-shop-n'); if (o) o.textContent = fmt(st.n); };
      b.addEventListener('pointerdown', () => { i = 0; stepBy(); if (Math.abs(+b.dataset.q) === 1) t = setInterval(() => { i++; stepBy(); }, 140); });
      const stop = () => { clearInterval(t); };
      b.addEventListener('pointerup', stop); b.addEventListener('pointerleave', stop); b.addEventListener('pointercancel', stop);
      b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); stepBy(); } });
    });
    body.querySelector('[data-max]')?.addEventListener('click', e => { st.n = Math.max(1, +e.currentTarget.dataset.max); win.render(); });
    body.querySelector('[data-add]')?.addEventListener('click', () => { const r = rowOf(st.sel); if (r) send('quote', { tab: 'buy', lines: lines({ item: r.item, n: st.n }) }); });
    body.querySelector('[data-sell]')?.addEventListener('click', () => { const r = rowOf(st.sel); if (r) send('sell', { item: r.item, q: r.q || 0, n: st.n, quote: ui.state.v.quote?.id }); st.undoUntil = performance.now() + 10000; });
    body.querySelector('[data-sell-all]')?.addEventListener('click', () => { const r = rowOf(st.sel); if (r) send('sell', { item: r.item, q: r.q || 0, n: r.n }); st.undoUntil = performance.now() + 10000; });
    body.querySelector('[data-buyback]')?.addEventListener('click', () => { const r = rowOf(st.sel); if (r) send('buyback', { item: r.item, q: r.q || 0, n: st.n }); });
    body.querySelector('[data-order]')?.addEventListener('click', () => { const r = rowOf(st.sel); if (r) send('order', { item: r.item, n: st.n }); });
    body.querySelector('[data-undo]')?.addEventListener('click', () => send('undo'));
    ui.emit('portrait', { el: body.querySelector('[data-portrait]'), person: v().keeper, where: 'shop' });
  }
  w.padButton = b => {
    if (b === 'x') { (w.body.querySelector('[data-add]') || w.body.querySelector('[data-sell]'))?.click(); return true; }
    if (b === 'y' && st.sel && v().tab === 'buy') { w.body.querySelector(`[data-cmp="${CSS.escape(st.sel)}"]`)?.click(); return true; }
    if (b === 'lt' || b === 'rt') { st.n = Math.max(1, st.n + (b === 'rt' ? 1 : -1)); const o = w.body.querySelector('.lf-shop-n'); if (o) o.textContent = fmt(st.n); return true; }
    if (b === 'start') { w.footEl?.querySelector('[data-buy]')?.click(); return true; }
    return false;
  };
  w.follow(fn => { const a = ui.state.on('shop', fn), b = ui.state.on('quote', fn), c = ui.state.on('result', fn); return () => { a(); b(); c(); }; },
    () => JSON.stringify([ui.state.v.shop, ui.state.v.quote, ui.state.v.result]));
  return w;
}

// ---------------------------------------------------------------- the shipping bin (a small Sell-like panel)
// view (ui op 'bin'): { items | binned: [{ item, q, n, coins }], total, rows?: [{ item, q, n, price, allCoins }] } — paid overnight;
// without rows (the sim's view today) the bag's sellable stacks are listed with no price (never a guessed one, rule 64);
// anything in the bin can be taken back until bed (op 'unship').
function openBin(ui) {
  const v = () => { const b = ui.state.v.ui.bin || {}; return { ...b, binned: b.binned || b.items || [], rows: b.rows || bagRows(ui) }; };
  const w = openWin({
    id: 'bin', title: 'Shipping bin', size: 'narrow', cls: 'lf-bin',
    right: () => `<span class="lf-coin">◉ ${fmt(ui.state.v.me?.purse)}</span>`,
    render(body, tab, win) {
      const view = v();
      body.innerHTML = `<p class="lf-bin-note">Paid tomorrow morning. Take things back out any time before bed.</p>
        <h3 class="lf-h3">In the bin</h3>${(view.binned || []).length ? `<ul class="lf-bin-list">${view.binned.map((b, i) => `<li>${itemIcon(b.item, 26, ui.data)}<span>${esc(itemName(b.item))}${b.q ? ` (${esc(qualityWord(b.q))})` : ''} × ${fmt(b.n)}</span><b>${fmt(b.coins)} ◉</b><button type="button" class="lf-b is-small is-ghost" data-unship="${i}">${glyph('undo', 14)}<span>Take back</span></button></li>`).join('')}</ul><p class="lf-bin-total">Tomorrow: <b>${fmt(view.total)} ◉</b></p>` : '<p class="lf-empty">Empty.</p>'}
        <h3 class="lf-h3">From your bag</h3><ul class="lf-bin-list">${(view.rows || []).map((r, i) => `<li>${itemIcon(r.item, 26, ui.data)}<span>${esc(itemName(r.item))}${r.q ? ` (${esc(qualityWord(r.q))})` : ''} × ${fmt(r.n)}${r.price != null ? `<small>bin ${fmt(r.price)} each</small>` : ''}</span><button type="button" class="lf-b is-small" data-ship="${i}" ${i === 0 ? 'data-primary' : ''}>${r.allCoins != null ? `Ship all: ${fmt(r.allCoins)} ◉` : `Ship all ${fmt(r.n)}`}</button></li>`).join('') || '<li class="lf-empty">Nothing in your bag the bin takes.</li>'}</ul>`;
      body.querySelectorAll('[data-ship]').forEach(b => { b.onclick = () => { const r = view.rows[+b.dataset.ship]; ui.send({ type: 'ui', op: 'ship', item: r.item, q: r.q || 0, n: r.n }); }; });
      body.querySelectorAll('[data-unship]').forEach(b => { b.onclick = () => { const r = view.binned[+b.dataset.unship]; ui.send({ type: 'ui', op: 'unship', item: r.item, q: r.q || 0, n: r.n }); }; });
    },
  });
  w.follow(fn => ui.state.on('ui', fn), () => JSON.stringify(v()));
  return w;
}

/** The bag's stacks the bin takes (anything with a base price that isn't a seed, tool or key). */
function bagRows(ui) {
  return (ui.state.v.me?.bag || []).filter(Boolean).filter(s => { const it = ui.data.items?.[s.item]; return it && it.base > 0 && !['seed', 'tool', 'key'].includes(it.kind); }).map(s => ({ item: s.item, q: s.q || 0, n: s.n }));
}

registerWindow('shop', openShop);
registerWindow('bin', openBin);
