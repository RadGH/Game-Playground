// THE item card (PLAN §3.0, lessons rules 3, 4, 10): one function describes an item and one draws it, used by the
// tooltip, the backpack's details pane, the shop's details pane, the shipping bin and gift mode. On a phone a
// selected item shows this FULL card inline. Every number goes through shared/format.js, every id through names.js.
//
//   describeItem(ui, { item, q, n }, { price, sellHere, market, lovedBy }) → { title, quality, kind, lines, rows, chips }
//   itemCardHtml(ui, slot, opts) → html
// `ui` = { data, state } (data files + the folded snapshot). Prices: the sim's numbers when it sent them (shop rows,
// `state.prices`), else the bin's base × the quality multiplier from tuning — the same sum the sim's bin starts from.
import { fmt } from '../../../../../shared/format.js';
import { esc } from './kit.js';
import { itemIcon } from './icons.js';
import { itemName, itemKind, qualityWord, seasonName, personName } from './names.js';

const QMUL = ['', 'quality.mul.good', 'quality.mul.fine', 'quality.mul.prize'];
const QDEF = [1, 1.25, 1.5, 2];
const tv = (t, k, d) => { const v = t?.[k]; return typeof v === 'number' ? v : typeof v?.value === 'number' ? v.value : d; };

/** The bin price for one item at a quality: the sim's own number when present, else base × quality multiplier. */
export function binPrice(ui, item, q = 0) {
  const p = ui.state?.prices?.bin?.[item];
  if (Array.isArray(p) && p[q] != null) return p[q];
  if (typeof p === 'number') return Math.round(p * (q ? tv(ui.data?.tuning, QMUL[q], QDEF[q]) : 1));
  const base = ui.data?.items?.[item]?.base;
  if (base == null) return null;
  return Math.round(base * (q ? tv(ui.data?.tuning, QMUL[q], QDEF[q]) : 1));
}

/** Who loves / likes this — only the tiers the player has learned (state.known: { person: { loved: [], liked: [] } }). */
export function lovedByKnown(ui, item) {
  const out = [];
  for (const [pid, k] of Object.entries(ui.state?.known || {})) {
    if (k?.loved?.includes(item)) out.push({ id: pid, tier: 'loves' });
    else if (k?.liked?.includes(item)) out.push({ id: pid, tier: 'likes' });
  }
  return out;
}

export function describeItem(ui, slot, opts = {}) {
  const data = ui.data || {};
  const id = slot.item, q = slot.q | 0, it = data.items?.[id] || {};
  const m = { id, title: itemName(id), quality: it.kind === 'crop' || it.kind === 'fish' || it.kind === 'forage' || it.kind === 'product' || it.kind === 'dish' ? qualityWord(q) : null, q, n: slot.n | 0, kind: itemKind(id), lines: [], rows: [], chips: [] };
  const crop = it.plants ? data.crops?.[it.plants] : data.crops?.[id];
  const seasons = crop?.seasons || (it.tags || []).filter(t => ['spring', 'summer', 'autumn', 'winter'].includes(t));
  if (seasons.length) m.chips.push(...seasons.map(seasonName));
  if (it.kind === 'seed' && crop) {
    m.lines.push(`Grows in ${fmt(crop.days)} days`);
    if (crop.regrow) m.lines.push(`Regrows every ${fmt(crop.regrow)} days`);
    if (crop.trellis) m.lines.push('Needs a trellis');
    if (opts.facts?.ripensOn) m.lines.push(opts.facts.ripensInTime ? `Ripens in time if planted today (${seasonName(opts.facts.ripensOn.season)} ${fmt(opts.facts.ripensOn.day)})` : `Ripens on ${seasonName(opts.facts.ripensOn.season)} ${fmt(opts.facts.ripensOn.day)}: after the season`);
  }
  if (it.eat?.energy) m.lines.push(`Restores ${fmt(it.eat.energy)} energy`);
  if (it.fert) {
    if (it.fert.quality) m.lines.push(`Better crops: quality +${fmt(it.fert.quality)} on this tile`);
    if (it.fert.soil) m.lines.push(`Soil health +${fmt(it.fert.soil)}`);
  }
  if (it.bait?.waitMul) m.lines.push(`Bites come ${fmt(Math.round((1 - it.bait.waitMul) * 100))}% sooner`);
  if (opts.price != null) m.rows.push(['Price', `${fmt(opts.price)} ◉`]);
  const bin = binPrice(ui, id, q);
  if (opts.sellHere != null) m.rows.push(['Sells here', `${fmt(opts.sellHere)} ◉`]);
  if (bin != null && !opts.noBin && it.kind !== 'seed' && it.kind !== 'tool' && it.kind !== 'key') m.rows.push(['Shipping bin', `${fmt(bin)} ◉${m.n > 1 ? ` · ${fmt(bin * m.n)} for ${fmt(m.n)}` : ''}`]);
  if (opts.market) m.rows.push(['Best market today', `${fmt(opts.market.price)} ◉ at ${esc(opts.market.where)}`]);
  const loved = opts.lovedBy || lovedByKnown(ui, id);
  if (loved.length) m.rows.push(['Gift', loved.map(l => `${personName(l.id)} ${l.tier}`).join(', ')]);
  if (it.gift === false) m.lines.push('Not something people take as a gift');
  return m;
}

export function itemCardHtml(ui, slot, opts = {}) {
  if (!slot?.item) return '';
  const m = describeItem(ui, slot, opts);
  return `<article class="lf-card" data-item="${esc(m.id)}">
    <header class="lf-card-head"><span class="lf-card-pic">${itemIcon(m.id, 40, ui.data)}</span>
      <span class="lf-card-name"><b>${esc(m.title)}</b>${m.quality ? `<span class="lf-ribbon q${m.q}">${esc(m.quality)}</span>` : ''}${m.n > 1 ? `<span class="lf-card-count">× ${fmt(m.n)}</span>` : ''}</span></header>
    <p class="lf-card-kind">${esc([m.kind, ...m.chips].filter(Boolean).join(' · '))}</p>
    ${m.lines.length ? `<ul class="lf-card-lines">${m.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
    ${m.rows.length ? `<dl class="lf-card-rows">${m.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}
    ${opts.actions || ''}
  </article>`;
}
