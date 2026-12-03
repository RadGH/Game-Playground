// The woodpile card (PLAN §3.25, §2.7): opened at the woodpile / chopping block. One line says it all — "Seasoned 120 ·
// Drying 48 (ready Thursday)" — over a drawn stack that fills in 10 steps, the batches drying with the day each one is
// ready, what a night by the stove takes, and what a bundle of 10 sells for today. The journal's Farm tab prints the
// same words from the same function (rule 4).
//
//   woodpileView(data, wp, clock) → { capacity, seasoned, green, total, steps 0..10, drying: [{ n, ready, label }], line,
//                                     nights: whole warm nights the seasoned pieces make, logs }
//   wp = s.d.woodpile: { capacity, seasoned, drying: [{ n, ready: { season, day } }], logs } or the save's
//        { capacity, batches: [{ species, count, splitDay }] } (seasoned after tuning forest.seasonDays days)
import { fmt } from '../../../../../shared/format.js';
import { openWin, esc } from './kit.js';
import { glyph, itemIcon } from './icons.js';
import { weekdayName, dateText } from './names.js';
import { registerWindow } from './index.js';

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const tv = (t, k, d) => { const v = t?.[k]; return v && typeof v === 'object' && 'value' in v ? v.value : v ?? d; };
const absDay = c => ((c?.year || 1) - 1) * 112 + SEASONS.indexOf(c?.season || 'spring') * 28 + (c?.day || 1) - 1;
const fromAbs = n => ({ year: Math.floor(n / 112) + 1, season: SEASONS[Math.floor((n % 112) / 28)], day: (n % 28) + 1 });

/** "Thursday" within the week ahead, "tomorrow", else "Summer 3". */
export function readyWord(clock, date) {
  const d = absDay(date) - absDay(clock);
  if (d <= 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d < 7) return weekdayName(WEEK[(date.day - 1) % 7]);
  return dateText(date);
}

export function woodpileView(data, wp, clock) {
  if (!wp) return null;
  const capacity = wp.capacity ?? 400, today = absDay(clock);
  let seasoned = wp.seasoned ?? 0, drying = [];
  if (typeof wp.drying === 'number') {        // the sim's pileView: { seasoned, drying, ready (absolute day), capacity }
    drying = wp.drying > 0 ? [{ n: wp.drying, ready: fromAbs(wp.ready ?? today + 1) }] : [];
  } else if (Array.isArray(wp.batches)) {     // the save's batches: { wood | species, n | count, day | splitDay, dry? }
    const days = tv(data?.tuning, 'forest.seasonDays', 7);
    const by = new Map();
    for (const b of wp.batches) {
      const split = b.day ?? b.splitDay ?? today, n = b.n ?? b.count ?? 0, wood = b.wood ?? b.species;
      if (today - split >= days || b.dry || data?.trees?.[wood]?.dry || data?.trees?.[wood]?.class === 'dry') seasoned += n;
      else by.set(split + days, (by.get(split + days) || 0) + n);
    }
    drying = [...by].sort((a, b) => a[0] - b[0]).map(([d, n]) => ({ n, ready: fromAbs(d) }));
  } else drying = (wp.drying || []).filter(x => x.n > 0).slice().sort((a, b) => absDay(a.ready) - absDay(b.ready));
  drying = drying.map(x => ({ ...x, label: readyWord(clock, x.ready) }));
  const green = drying.reduce((s, x) => s + x.n, 0), total = seasoned + green;
  const per = tv(data?.tuning, 'heat.seasonedPerNight', 6);
  const parts = [`Seasoned ${fmt(seasoned)}`];
  if (green) parts.push(`Drying ${fmt(green)} (ready ${drying[0].label})`);
  return { capacity, seasoned, green, total, steps: Math.min(10, Math.ceil((total / Math.max(1, capacity)) * 10)), drying, line: parts.join(' · '),
    nights: Math.floor(seasoned / Math.max(1, per)), perNight: per, greenPerNight: tv(data?.tuning, 'heat.greenPerNight', 10), logs: wp.logs || 0 };
}

/** The stack drawn in 10 steps: rows of log ends in a lean-to (pure SVG, the pixel style). */
export function stackSvg(steps, size = 160) {
  const rows = [];
  for (let s = 0; s < 10; s++) {
    const y = 34 - Math.floor(s / 2) * 5, x0 = s % 2 ? 22 : 4;
    const filled = s < steps;
    for (let k = 0; k < 3; k++) rows.push(`<rect x="${x0 + k * 6}" y="${y}" width="5" height="4" rx="1" fill="${filled ? (s * 3 + k) % 4 ? '#c8945a' : '#b07a44' : 'none'}" stroke="${filled ? '#5a3a1e' : '#c9b48a'}" stroke-width="0.6"${filled ? '' : ' stroke-dasharray="1 1"'}/>${filled ? `<circle cx="${x0 + k * 6 + 2.5}" cy="${y + 2}" r="0.9" fill="#8a5a2c"/>` : ''}`);
  }
  return `<svg class="lf-wood-stack" viewBox="0 0 44 44" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true">
    <path d="M1 12 L22 3 L43 12 L43 14 L1 14 Z" fill="#7a4e2c" stroke="#3b2a1a" stroke-width="0.8"/><rect x="2" y="14" width="2" height="26" fill="#6b4226"/><rect x="40" y="14" width="2" height="26" fill="#6b4226"/>
    <rect x="1" y="39" width="42" height="2" fill="#5e4a30"/>${rows.join('')}</svg>`;
}

/** What a bundle of 10 sells for today (the item's own bin price when the sim sent it, else 10 × the piece value). */
export function bundleLine(ui) {
  const bin = ui.state?.v?.prices?.bin || {};
  const out = [];
  for (const [id, it] of Object.entries(ui.data?.items || {})) {
    if (!/^bundle_.*_seasoned$/.test(id)) continue;
    const p = Array.isArray(bin[id]) ? bin[id][0] : it.base;
    if (p) out.push({ id, name: it.name || id, price: p });
  }
  return out.sort((a, b) => b.price - a.price).slice(0, 4);
}

export function woodpileHtml(ui, { full = true } = {}) {
  const v = woodpileView(ui.data, ui.state.v.woodpile, ui.state.v.clock);
  if (!v) return '<p class="lf-empty">No woodpile yet. Amos leaves a maul at the chopping block in your first week.</p>';
  const bundles = full ? bundleLine(ui) : [];
  return `<div class="lf-wood">
    <div class="lf-wood-pic">${stackSvg(v.steps, full ? 150 : 110)}<small>${fmt(v.total)} / ${fmt(v.capacity)} pieces</small></div>
    <div class="lf-wood-main"><p class="lf-wood-line">${esc(v.line)}</p>
      ${v.drying.length ? `<ul class="lf-wood-dry">${v.drying.map(d => `<li><span>${fmt(d.n)} drying</span><b>ready ${esc(d.label)}</b></li>`).join('')}</ul>` : ''}
      <p class="lf-wood-heat">${glyph('clock', 16)}<span>The stove takes ${fmt(v.perNight)} seasoned pieces a night (or ${fmt(v.greenPerNight)} green): ${v.nights ? `${fmt(v.nights)} warm ${v.nights === 1 ? 'night' : 'nights'} in the pile` : 'not one warm night yet'}.</span></p>
      ${v.logs ? `<p class="lf-dim">${fmt(v.logs)} ${v.logs === 1 ? 'log waits' : 'logs wait'} by the chopping block.</p>` : ''}
      ${bundles.length ? `<h4 class="lf-ppl-h">A seasoned bundle of 10 today</h4><ul class="lf-wood-sell">${bundles.map(b => `<li>${itemIcon(b.id, 22, ui.data)}<span>${esc(b.name)}</span><b>${fmt(b.price)} ◉</b></li>`).join('')}</ul>` : ''}
    </div></div>`;
}

function openWoodpile(ui) {
  const w = openWin({ id: 'woodpile', title: 'Woodpile', size: 'narrow', cls: 'lf-woodwin', render: body => woodpileHtml(ui) });
  w.follow(fn => ui.state.on('any', fn), () => JSON.stringify([ui.state.v.woodpile, ui.state.v.clock?.day]));
  return w;
}
registerWindow('woodpile', openWoodpile);
