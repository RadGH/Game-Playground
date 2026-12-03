// The journal's round-2 tabs (PLAN §3.10, helper C10): People notes · Collection · Farm. journal.js draws the window;
// these print the pages (and stay pure where they can, for the tests).
//
//   notesRows(ui)                → [{ id, name, mood, reason, loves, likes, dislikes }] people you have met
//   collectionGroups(ui)         → [{ id, label, items: [{ id, got, rec }] , got, total }]
//   findCard(ui, id)             → { name, got, first, best, biggest, count, where: [lines] }
//   soilSummary(ui)              → { tiles, words: { tired, fair, rich, very_rich }, box }
import { fmt } from '../../../../../shared/format.js';
import { esc } from './kit.js';
import { glyph, itemIcon } from './icons.js';
import { itemName, personName, seasonName, qualityWord, dateText, plain, clockText, weatherWord } from './names.js';
import { personView, townsfolk } from './people.js';
import { woodpileHtml } from './woodpile.js';

// ---------------------------------------------------------------- People notes
export function notesRows(ui) {
  return townsfolk(ui).map(id => personView(ui, id)).filter(d => d?.met).sort((a, b) => b.level - a.level || a.name.localeCompare(b.name))
    .map(d => ({ id: d.id, name: d.name, role: d.role, she: ({ he: 'he', they: 'they' })[ui.data.people[d.id]?.pronouns] || 'she', mood: d.mood, reason: d.reason, level: d.level,
      loves: d.tiers.find(t => t.tier === 'loved').known, likes: d.tiers.find(t => t.tier === 'liked').known, dislikes: d.tiers.find(t => t.tier === 'disliked').known }));
}

export function notesHtml(ui) {
  const rows = notesRows(ui);
  if (!rows.length) return '<p class="lf-empty">Talk to someone in town and your notes on them start here.</p>';
  return `<ul class="lf-jr-notesp">${rows.map(r => `<li><button type="button" class="lf-jr-note" data-open-person="${esc(r.id)}">
    <span class="lf-jr-note-who"><b>${esc(r.name)}</b><small>${esc(r.role)}</small></span>
    <span class="lf-jr-note-mood">${r.mood ? `<b>${esc(r.mood)}</b>${r.reason ? `: ${esc(r.reason)}` : ''}` : `<span class="lf-dim">No word on how ${r.she} is today</span>`}</span>
    <span class="lf-jr-note-likes">${[['Loves', r.loves], ['Likes', r.likes], ['Dislikes', r.dislikes]].filter(([, l]) => l.length).map(([k, l]) => `<span><i>${k}</i> ${esc(l.join(', '))}</span>`).join('') || '<span class="lf-dim">No gifts learned yet</span>'}</span>
  </button></li>`).join('')}</ul>`;
}

// ---------------------------------------------------------------- Collection
const GROUPS = [
  ['crops', 'Crops', it => it.kind === 'crop' && !it._id.endsWith('_heirloom')],
  ['heirlooms', 'Seed box', it => it.kind === 'crop' && it._id.endsWith('_heirloom') || (it.tags || []).includes('heirloom')],
  ['fish', 'Fish', it => it.kind === 'fish'],
  ['forage', 'Forage', it => it.kind === 'forage'],
  ['dishes', 'Dishes', it => it.kind === 'dish'],
  ['finds', 'Dug finds', it => it.kind === 'find' || (it.tags || []).some(t => t === 'dug' || t === 'find')],
];

/** The sim keeps the collection by group ({ fish: { perch: { n, best: { cm }, first: day } }, forage: {…} }); the UI
 *  reads one flat record per item: { n, first: { year, season, day }, best: quality | null, biggest: { cm, kg } | null }. */
const SEAS = ['spring', 'summer', 'autumn', 'winter'];
const dayDate = d => (typeof d === 'number' ? { year: Math.floor(d / 112) + 1, season: SEAS[Math.floor((d % 112) / 28)], day: (d % 28) + 1 } : d);
export function flatCollection(col = {}) {
  const out = {};
  const one = (id, r) => { const big = r.biggest || (r.best && typeof r.best === 'object' ? r.best : null); out[id] = { ...r, first: dayDate(r.first), best: typeof r.best === 'number' ? r.best : r.q ?? null, biggest: big }; };
  for (const [k, r] of Object.entries(col || {})) {
    if (r && typeof r === 'object' && !('n' in r) && !('first' in r) && Object.values(r).every(x => x && typeof x === 'object')) for (const [id, x] of Object.entries(r)) one(id, x);
    else if (r) one(k, r);
  }
  return out;
}

export function collectionGroups(ui) {
  const items = ui.data?.items || {}, rec = flatCollection(ui.state.v.collection);
  const list = Object.entries(items).filter(([id]) => !id.startsWith('_')).map(([id, it]) => ({ ...it, _id: id }));
  return GROUPS.map(([id, label, f]) => {
    const its = list.filter(f).map(it => ({ id: it._id, got: !!rec[it._id], rec: rec[it._id] || null }));
    return { id, label, items: its, got: its.filter(x => x.got).length, total: its.length };
  }).filter(g => g.total > 0);
}

/** Where and when to find something: fish.json / forage.json / crops.json / recipes.json, in words. */
export function whereWhen(ui, id) {
  const d = ui.data || {}, out = [];
  const f = d.fish?.[id];
  if (f) {
    if (f.where?.length) out.push(`Where: ${f.where.map(w => WATER[w] || plain(w).toLowerCase()).join(', ')}`);
    if (f.seasons?.length) out.push(`When: ${f.seasons.length === 4 ? 'all year' : f.seasons.map(seasonName).join(', ')}${f.hours ? `, ${clockText(f.hours[0] * 60)} to ${clockText(f.hours[1] * 60)}` : ''}`);
    if (f.weather?.length) out.push(`Weather: ${f.weather.map(weatherWord).join(' or ')}`);
    if (f.zone) out.push(`Cast ${f.zone === 'near' ? 'close in' : f.zone === 'far' ? 'far out' : 'a middle distance'}`);
  }
  const g = d.forage?.[id];
  if (g) {
    if (g.areas?.length) out.push(`Where: ${g.areas.map(a => AREA[a] || plain(a).toLowerCase()).join(', ')}`);
    if (g.seasons?.length) out.push(`When: ${g.seasons.map(seasonName).join(', ')}`);
  }
  const c = d.crops?.[id] || d.crops?.[String(id).replace(/_heirloom$/, '')];
  if (c && !f && !g) {
    if (c.seasons?.length) out.push(`Grows in ${c.seasons.map(seasonName).join(', ')}, ${fmt(c.days)} days`);
    out.push(String(id).endsWith('_heirloom') ? 'Heirloom seed: from the seed swap and old friends' : 'Seeds at the Feed & Seed');
  }
  const r = d.recipes?.[id];
  if (r) {
    out.push(`Cook: ${(r.needs || []).map(n => n.item ? itemName(n.item) : `any ${plain(n.tag).toLowerCase()}`).join(', ')}`);
    const s = r.source || {};
    out.push(s.start ? 'Known from the start' : s.tv ? `The Wednesday cooking show, week ${fmt(s.tv)}` : s.heart ? `${personName(s.heart[0])} at heart ${fmt(s.heart[1])}` : s.letter ? `A letter from ${personName(s.letter)}` : s.library ? 'The library cooking shelf' : s.festival ? 'A festival prize' : 'Learned along the way');
  }
  return out;
}
const WATER = { pond: 'the farm pond', river: 'the Brannock', stream: 'Haskett stream', lake: 'Stillwater Lake', deep_lake: 'the deep lake', mill_pond: 'the mill pond', tarn: 'the tarn', river_edge: 'the river edge', isle_shallows: 'the isle shallows', lake_pier: 'the pier', river_mouth: 'where the river meets the lake' };
const AREA = { meadow: 'meadows and farm edges', wood: 'Haskett Wood', river: 'the riverbank', isle: 'Heron Isle', upper: 'the upper meadows' };

export function findCard(ui, id) {
  const r = flatCollection(ui.state.v.collection)[id] || null;
  return { id, name: itemName(id), got: !!r, count: r?.n || 0, first: r?.first ? dateText(r.first, { year: true }) : '', best: r?.best != null ? qualityWord(r.best) : '',
    biggest: r?.biggest?.cm ? `${fmt(r.biggest.cm)} cm${r.biggest.kg ? `, ${fmt(r.biggest.kg)} kg` : ''}` : '', where: whereWhen(ui, id), at: r?.where || '' };
}

export function collectionHtml(ui, w) {
  const groups = collectionGroups(ui);
  const g = groups.find(x => x.id === w.data.cgroup) || groups[0];
  if (!g) return '<p class="lf-empty">Nothing to collect yet.</p>';
  const sel = w.data.citem && g.items.some(x => x.id === w.data.citem) ? w.data.citem : null;
  const card = sel ? findCard(ui, sel) : null;
  return `<div class="lf-jr-filters" role="group" aria-label="Show">${groups.map(x => `<button type="button" class="lf-chip" data-cgroup="${x.id}" aria-pressed="${x.id === g.id}">${esc(x.label)} ${fmt(x.got)} / ${fmt(x.total)}</button>`).join('')}</div>
    <ul class="lf-jr-coll">${g.items.map(x => `<li><button type="button" class="lf-jr-cell${x.got ? '' : ' is-unknown'}${x.id === sel ? ' is-sel' : ''}" data-citem="${esc(x.id)}" aria-label="${esc(x.got ? itemName(x.id) : 'Not found yet')}">${itemIcon(x.id, 36, ui.data)}${x.rec?.best != null ? `<i class="lf-bag-q q${x.rec.best}"></i>` : ''}</button></li>`).join('')}</ul>
    <div class="lf-jr-ccard">${card ? `<article class="lf-card"><header class="lf-card-head"><span class="lf-card-pic${card.got ? '' : ' is-unknown'}">${itemIcon(card.id, 40, ui.data)}</span><span class="lf-card-name"><b>${esc(card.got ? card.name : 'Not found yet')}</b></span></header>
      ${card.got ? `<dl class="lf-card-rows"><dt>First found</dt><dd>${esc(card.first || 'before the journal')}</dd>${card.best ? `<dt>Best</dt><dd>${esc(card.best)}</dd>` : ''}${card.biggest ? `<dt>Biggest</dt><dd>${esc(card.biggest)}</dd>` : ''}${card.count ? `<dt>Found</dt><dd>${fmt(card.count)}</dd>` : ''}</dl>` : ''}
      ${card.where.length ? `<ul class="lf-card-lines">${card.where.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}</article>` : '<p class="lf-dim">Tap a picture for where and when to find it.</p>'}</div>`;
}

// ---------------------------------------------------------------- Farm
const WORDS = [['very_rich', 'Very rich'], ['rich', 'Rich'], ['fair', 'Fair'], ['tired', 'Tired']];
export function soilSummary(ui) {
  const words = { very_rich: 0, rich: 0, fair: 0, tired: 0, unknown: 0 };
  let i0 = Infinity, j0 = Infinity, i1 = -Infinity, j1 = -Infinity, n = 0;
  for (const [key, [, p]] of Object.entries(ui.state.v.soil || {})) {
    const [i, j] = key.split(',').map(Number);
    i0 = Math.min(i0, i); j0 = Math.min(j0, j); i1 = Math.max(i1, i); j1 = Math.max(j1, j); n++;
    words[p in words ? p : 'unknown']++;
  }
  return { tiles: n, words, box: n ? [i0, j0, i1, j1] : null };
}
const SOIL_COL = { very_rich: '#3b2a1a', rich: '#5e4126', fair: '#8a6a44', tired: '#b9a27a', unknown: '#a08a64' };

function soilMapSvg(ui) {
  const s = soilSummary(ui);
  if (!s.box) return '';
  const [i0, j0, i1, j1] = s.box, w = i1 - i0 + 1, h = j1 - j0 + 1;
  const cells = Object.entries(ui.state.v.soil || {}).map(([k, [, p, c]]) => { const [i, j] = k.split(',').map(Number); return `<rect x="${i - i0}" y="${j - j0}" width="1" height="1" fill="${SOIL_COL[p] || SOIL_COL.unknown}"/>${c ? `<rect x="${i - i0 + 0.35}" y="${j - j0 + 0.35}" width="0.3" height="0.3" fill="#7fb04a"/>` : ''}`; }).join('');
  return `<svg class="lf-jr-soil" viewBox="-1 -1 ${w + 2} ${h + 2}" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" role="img" aria-label="Soil map of ${fmt(s.tiles)} tilled tiles"><rect x="-1" y="-1" width="${w + 2}" height="${h + 2}" fill="#9cbf6a"/>${cells}</svg>`;
}

export function farmHtml(ui) {
  const v = ui.state.v, lvl = (v.farmLevel || v.farm?.farmLevel || {}).level || 1;
  const s = soilSummary(ui), parts = [];
  parts.push('<h3 class="lf-h3">The soil</h3>');
  if (lvl >= 6 && s.tiles) parts.push(`<div class="lf-jr-soilbox">${soilMapSvg(ui)}<ul class="lf-jr-soilkey">${WORDS.map(([k, l]) => `<li><i style="background:${SOIL_COL[k]}"></i>${l}<b>${fmt(s.words[k])}</b></li>`).join('')}<li><i style="background:#7fb04a"></i>Planted</li></ul></div>`);
  else if (lvl >= 4 && s.tiles) parts.push(`<ul class="lf-jr-soilkey is-row">${WORDS.map(([k, l]) => `<li><i style="background:${SOIL_COL[k]}"></i>${l}<b>${fmt(s.words[k])}</b></li>`).join('')}</ul><p class="lf-dim">${fmt(s.tiles)} tilled tiles. The soil map opens at Farm Level 6.</p>`);
  else parts.push(`<p class="lf-dim">${s.tiles ? `${fmt(s.tiles)} tilled tiles. ` : ''}Soil words show on tiles from Farm Level 4; the soil map opens at Farm Level 6.</p>`);
  parts.push('<h3 class="lf-h3">The woodpile</h3>', woodpileHtml(ui, { full: false }));
  const led = v.ledger || [];
  if (led.length) {
    parts.push(`<h3 class="lf-h3">The ledger</h3><table class="lf-jr-ledger"><thead><tr><th>Who</th><th>Earned</th><th>Spent</th></tr></thead><tbody>${led.map(r => `<tr><td>${esc(r.name || (r.who === v.you ? 'You' : plain(r.who)))}</td><td>${fmt(r.earned || 0)} ◉</td><td>${fmt(r.spent || 0)} ◉</td></tr>`).join('')}</tbody></table>`);
  }
  return parts.join('');
}

/** Wire the round-2 tabs' controls (called by journal.js after a render). */
export function wireMore(ui, body, win) {
  body.querySelectorAll('[data-open-person]').forEach(b => { b.onclick = () => ui.open('people', { person: b.dataset.openPerson }); });
  body.querySelectorAll('[data-cgroup]').forEach(b => { b.onclick = () => { win.data.cgroup = b.dataset.cgroup; win.data.citem = null; win.render(); }; });
  body.querySelectorAll('[data-citem]').forEach(b => { b.onclick = () => { win.data.citem = b.dataset.citem; win.render(); }; });
}
export { glyph };
