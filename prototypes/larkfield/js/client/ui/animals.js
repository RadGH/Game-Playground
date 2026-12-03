// Animals (PLAN §3.17, §2.8, §2.9): tabs by building (Coop, Barn, Stable, Pasture) + Pets; the same list / details
// pattern as People. Rows: a 3D thumbnail square (the lead draws the Fauna Kit animal into it), name and kind, age, a mood
// word + hearts (contentment, never a bar), today's care (fed ✔ / petted ✔ / brushed —), what it gives today and
// tomorrow, and what Ruben would pay. Details: the live model on a turntable, the same facts, quality now + contentment,
// Pet / Brush / Collect (greyed with the reason while the farmer is away from its building: careReach), Rename · Move to… (a
// building with space) · Sell (the game's own dialog with the price and "This can't be undone") · Let out / Bring in.
// The building card: spaces used, what it comes with (stove, feeder…), hay stored, "Raise young".
//
//   contentWord(n) / tierOf(n)                → 'Very happy' … / quality 0..3 (the product tier rule)
//   sellValue(data, a)                         → coins Ruben pays (50 % + 10 per point above 50)
//   animalView(ui, a)                          → every fact a row / the details print (pure; tested)
//   buildingTabs(ui)                           → [{ id, label, building?, animals }]
import { fmt } from '../../../../../shared/format.js';
import { openWin, esc, ask, askText } from './kit.js';
import { glyph, itemIcon, hearts } from './icons.js';
import { itemName, plain, qualityWord, personName } from './names.js';
import { registerWindow } from './index.js';
import { loadMapWorld } from './map.js';

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const tv = (t, k, d) => { const v = t?.[k]; return v && typeof v === 'object' && 'value' in v ? v.value : v ?? d; };
const absDay = c => ((c?.year || 1) - 1) * 112 + SEASONS.indexOf(c?.season || 'spring') * 28 + (c?.day || 1) - 1;
const dayOf = d => (typeof d === 'number' ? d : d && typeof d === 'object' ? ((d.year || 1) - 1) * 112 + SEASONS.indexOf(d.season) * 28 + d.day - 1 : null);

export function contentWord(n) { return n >= 90 ? 'Overjoyed' : n >= 70 ? 'Happy' : n >= 50 ? 'Content' : n >= 30 ? 'Restless' : 'Grumpy'; }
// the sim sends the mood word (B13 animalsView: no number) — hearts from the word's band
const MOOD_HEARTS = { overjoyed: 10, happy: 8, content: 6, restless: 4, grumpy: 2 };
/** Product tier from contentment (§2.8): Fair below 40 ≤ Good < 70 ≤ Fine < 90 ≤ Prize. */
export function tierOf(n) { return n >= 90 ? 3 : n >= 70 ? 2 : n >= 40 ? 1 : 0; }
export function sellValue(data, a) {
  const row = data?.animals?.[a.kind] || {};
  if (a.value != null) return a.value;
  if (a.content == null) return null;            // the sim has not said: no guessed price (rule 64)
  return Math.round((row.price || 0) * 0.5 + 10 * Math.max(0, Math.round((a.content ?? 50) - 50)));
}
const kindName = (data, k) => data?.animals?.[k]?.name || plain(k);
export function buildingName(data, b) { return b?.name || data?.buildings?.[b?.kind]?.name || plain(b?.kind || ''); }

// the farm's build plots (data/world/map.json farm.plots), fetched once with the map's files; null until loaded
let PLOTS = null;
export function setPlots(p) { PLOTS = p || {}; }

/** Can the farmer reach this animal now? The sim's own rule (js/sim/activities.js nearAnimal): within animals.reach of the
 *  building's plot (the whole farm for one without a plot), the plot grown by animals.yardReach while the doors are open.
 *  → { near: bool, where: 'the coop' } or null when the client cannot tell (no position / farm / plots yet: the sim decides). */
export function careReach(ui, a, plots = PLOTS) {
  const v = ui.state.v, data = ui.data || {}, p = v.me?.pos, F = v.tiles?.farm;
  const b = (v.buildings || []).find(x => x.id === a.home);
  const where = b ? `the ${buildingName(data, b).toLowerCase()}` : 'the farm';
  if (!p || !F) return null;
  const key = data.buildings?.[b?.kind]?.plot;
  if (key && !plots) return null;
  const plot = key ? plots[key] : null, cx = F.x0 + F.w / 2, cz = F.z0 + F.h / 2;
  const r = plot ? [cx + plot[0], cz + plot[1], cx + plot[2], cz + plot[3]] : [F.x0, F.z0, F.x0 + F.w, F.z0 + F.h];
  const g = b?.out ? tv(data.tuning, 'animals.yardReach', 20) : 0;
  const x = p[0], z = p.length > 2 ? p[2] : p[1];
  const dx = Math.max(r[0] - g - x, 0, x - r[2] - g), dz = Math.max(r[1] - g - z, 0, z - r[3] - g);
  return { near: Math.hypot(dx, dz) <= tv(data.tuning, 'animals.reach', 3), where };
}

/** Where an animal could move: the farm's other buildings of its line with a free space (the sim's move_animal rules).
 *  → null for bees (they stay with their hive), else { targets: [{ id, name, free }], why } — why says why there are none. */
export function moveTargets(ui, a) {
  const v = ui.state.v, data = ui.data || {}, row = data.animals?.[a.kind] || {};
  if (row.feeds === false) return null;
  const homes = Object.entries(data.buildings || {}).filter(([k, b]) => !k.startsWith('_') && b.holds?.includes(a.kind)).map(([k]) => k);
  const others = (v.buildings || []).filter(b => b.id !== a.home && homes.includes(b.kind));
  const used = b => b.animals ?? (v.animals || []).filter(x => x.home === b.id).length;
  const targets = others.map(b => ({ id: b.id, name: buildingName(data, b), free: Math.max(0, (b.spaces ?? data.buildings?.[b.kind]?.spaces ?? 0) - used(b)) })).filter(t => t.free > 0);
  const line = homes.length ? (data.buildings[homes[0]]?.name || plain(homes[0])).toLowerCase().replace(/^(big|deluxe) /, '') : 'building';
  const why = targets.length ? '' : others.length ? `Every other ${line} is full` : `No other ${line} on the farm to move to`;
  return { targets, why };
}

export function animalView(ui, a) {
  const data = ui.data || {}, row = data.animals?.[a.kind] || {}, c = ui.state.v.clock;
  const today = absDay(c), born = dayOf(a.born), age = born != null ? Math.max(0, today - born) : null;
  const adult = a.adult ?? (age != null && age >= (row.adultDays || 0));
  const content = a.content != null ? Math.round(a.content) : null;
  const t = a.today || {};
  const care = [['fed', 'Fed', t.fed], ['water', 'Water', t.water], ['pet', 'Petted', t.pet]];
  if (row.brush) care.push(['brush', 'Brushed', t.brush]);
  const prod = row.product;
  let gives = '', tomorrow = '';
  if (!adult) gives = `Grows up in ${fmt(Math.max(1, (row.adultDays || 0) - (age || 0)))} ${(row.adultDays || 0) - (age || 0) === 1 ? 'day' : 'days'}`;
  else if (prod) {
    const big = prod.big && content != null && content >= prod.big.min;
    const item = a.produce?.today?.item || (big ? prod.big.id : prod.id);
    if (Array.isArray(a.ready)) gives = a.ready.length ? `${a.ready.map(itemName).join(', ')} ready to collect` : t.collected ? 'Collected today' : 'Nothing ready yet';   // B13: ready = [item ids]
    else if (a.produce?.today === null || t.collected) gives = t.collected ? `${itemName(item)} collected` : 'Nothing today';
    else gives = `${itemName(item)}${content != null ? ` (${qualityWord(a.produce?.today?.q ?? tierOf(content))})` : ''}`;
    const every = prod.every || 1;
    tomorrow = a.produce?.tomorrow != null ? (a.produce.tomorrow ? `${itemName(a.produce.tomorrow.item || item)} tomorrow` : `Next in ${fmt(a.produce.next || every)} days`)
      : every === 1 ? `${itemName(prod.id)} every day` : `${itemName(prod.id)} every ${fmt(every)} days`;
  }
  return {
    id: a.id, name: a.name || kindName(data, a.kind), kind: kindName(data, a.kind), kindId: a.kind, adult,
    age: age == null ? '' : adult ? (age >= 112 ? `${fmt(Math.floor(age / 112))} ${Math.floor(age / 112) === 1 ? 'year' : 'years'} old` : `${fmt(age)} ${age === 1 ? 'day' : 'days'} old`) : `Young, ${fmt(age)} ${age === 1 ? 'day' : 'days'} old`,
    content, word: a.mood ? plain(a.mood) : contentWord(content ?? 50), hearts: content != null ? Math.round(content / 10) : MOOD_HEARTS[a.mood] ?? 6, care, gives, tomorrow, value: sellValue(data, a),
    q: a.q ?? (content != null ? tierOf(content) : null), hasProduct: !!(adult && prod), ready: Array.isArray(a.ready) ? a.ready : [], brush: !!row.brush, tool: prod?.tool || null,
    out: !!(a.out ?? t.out), home: a.home, productItem: adult && prod ? (a.ready?.[0] || (content != null && content >= (prod.big?.min ?? 999) ? prod.big.id : prod.id)) : null,
  };
}

/** The tabs: each building the farm has (by kind order) with EVERY animal that lives there (out or in — a coop whose hens
 *  are out in the yard is not "Empty": its rows say where they are), an Outside tab listing who is out now, Pets; never empty. */
export function buildingTabs(ui) {
  const v = ui.state.v, data = ui.data || {};
  const bs = v.buildings || [], animals = v.animals || [];
  const tabs = bs.filter(b => (data.buildings?.[b.kind]?.kind || 'animal') === 'animal' || ['coop', 'barn', 'stable'].some(k => String(b.kind).includes(k)))
    .map(b => ({ id: `b:${b.id}`, label: buildingName(data, b), building: b, animals: animals.filter(a => a.home === b.id) }));
  const out = animals.filter(a => a.out ?? a.today?.out);
  if (out.length || tabs.length) tabs.push({ id: 'pasture', label: 'Outside', animals: out });
  if (!tabs.length) tabs.push({ id: 'none', label: 'Farm animals', animals: [] });
  tabs.push({ id: 'pets', label: 'Pets', animals: [] });
  return tabs;
}

function careHtml(d) {
  return `<span class="lf-ani-care">${d.care.map(([k, l, ok]) => `<span class="${ok ? 'is-ok' : ''}">${ok ? glyph('check', 12) : '<i>–</i>'}${esc(l)}</span>`).join('')}</span>`;
}

function rowHtml(ui, a, sel) {
  const d = animalView(ui, a);
  return `<li><button type="button" class="lf-ani-row${sel ? ' is-sel' : ''}" data-animal="${esc(a.id)}" aria-pressed="${sel}">
    <span class="lf-ani-face" data-face="${esc(a.id)}">${d.productItem ? itemIcon(d.productItem, 24, ui.data) : glyph('paw', 24)}</span>
    <span class="lf-ani-who"><b>${esc(d.name)}</b><small>${esc(d.kind)} · ${esc(d.age)}${d.out ? ' · out' : ''}</small></span>
    <span class="lf-ani-mood">${hearts(d.hearts, 11)}<small>${esc(d.word)}</small></span>
    ${careHtml(d)}
    <span class="lf-ani-gives"><small>${esc(d.gives)}</small></span></button></li>`;
}

function buildingCard(ui, b) {
  const data = ui.data || {}, row = data.buildings?.[b.kind] || {};
  const used = b.animals ?? (ui.state.v.animals || []).filter(a => a.home === b.id).length, cap = b.cap ?? b.spaces ?? row.spaces ?? 0;
  const comes = [...(row.comes || []), ...(b.upgrades || [])].map(id => itemName(id));
  const silo = ui.state.v.silo || ui.state.v.ranch;
  const next = row.upgrade && data.buildings?.[row.upgrade];
  return `<section class="lf-ani-bld"><div class="lf-ani-bld-top"><h3>${esc(buildingName(data, b))}</h3><b class="lf-ani-cap">${fmt(used)} / ${fmt(cap)} spaces</b></div>
    ${comes.length ? `<p class="lf-ani-comes">${comes.map(c => `<em>${esc(c)}</em>`).join('')}${b.stove ? '<em>Stove</em>' : ''}</p>` : ''}
    <dl class="lf-ani-facts">${b.hay != null || silo ? `<dt>Hay stored</dt><dd>${fmt(b.hay ?? silo?.hay ?? 0)}${silo?.cap ? ` / ${fmt(silo.cap)} in the silo` : ''}</dd>` : ''}
      ${next ? `<dt>Upgrade</dt><dd>${esc(next.name)}: ${fmt(next.spaces || 0)} spaces, ${fmt(next.price || 0)} ◉ at the building yard</dd>` : ''}</dl>
    ${b.hopper != null || b.water != null ? `<p class="lf-ani-comes"><em>${b.hopper ? `Feeder: ${fmt(b.hopper)} hay` : 'Feeder empty'}</em><em>${b.water ? 'Water filled today' : 'Water not filled'}</em></p>` : ''}
    <div class="lf-ani-acts"><button type="button" class="lf-b is-small" data-doors="${esc(b.id)}">${glyph('door', 16)}<span>${b.out ? 'Close the doors' : 'Open the doors'}</span></button>
    <button type="button" class="lf-set-tog" role="switch" aria-checked="${!!(b.raise ?? b.young)}" data-young="${esc(b.id)}"><i></i><span>Raise young</span></button></div>
    <small class="lf-dim lf-ani-young">Two happy adults and a free space: a baby some nights.</small></section>`;
}

// Pet / Brush / Collect: greyed with the reason in words while the farmer is away from the animal's building (the sim
// refuses "Too far away" beyond animals.reach; a tap never just fails)
const COLLECT = { pail: 'Milk', shears: 'Shear' };
function careActs(ui, a, d) {
  const reach = careReach(ui, a), far = !!reach && !reach.near, t = a.today || {};
  const acts = [['pet', 'Pet', 'heart', !t.pet]];
  if (d.brush) acts.push(['brush', 'Brush', 'hand', !t.brush]);
  if (d.hasProduct) acts.push(['collect', COLLECT[d.tool] || 'Collect', 'basket', d.ready.length > 0]);
  return `<div class="lf-ani-acts lf-ani-care-acts">${acts.map(([verb, label, g, can]) => `<button type="button" class="lf-b is-small" data-care="${verb}" data-aid="${esc(a.id)}"${far || !can ? ' disabled' : ''}>${glyph(g, 16)}<span>${esc(label)}</span></button>`).join('')}</div>
    ${far ? `<p class="lf-ani-why">Walk over to ${esc(reach.where)} to look after ${esc(d.name)}.</p>` : ''}`;
}
function moveHtml(ui, a, moving) {
  const m = moveTargets(ui, a);
  if (!m) return '';
  return `<div class="lf-ani-acts"><button type="button" class="lf-b is-small" data-move="${esc(a.id)}" aria-expanded="${!!moving}"${m.targets.length ? '' : ' disabled'}>${glyph('door', 16)}<span>Move to…</span></button></div>
    ${m.why ? `<p class="lf-ani-why">${esc(m.why)}</p>` : ''}
    ${moving && m.targets.length ? `<ul class="lf-ani-move">${m.targets.map(t => `<li><button type="button" class="lf-b is-small is-ghost" data-move-to="${esc(t.id)}" data-aid="${esc(a.id)}"><b>${esc(t.name)}</b><small>${fmt(t.free)} ${t.free === 1 ? 'space' : 'spaces'} free</small></button></li>`).join('')}</ul>` : ''}`;
}

function detailHtml(ui, a, moving = false) {
  if (!a) return '<p class="lf-empty">Pick an animal.</p>';
  const d = animalView(ui, a);
  return `<article class="lf-ani-detail"><div class="lf-ani-big" data-face="${esc(a.id)}" data-live="1">${glyph('paw', 48)}</div>
    <h3 class="lf-ani-name">${esc(d.name)}</h3><p class="lf-ani-kind">${esc(d.kind)} · ${esc(d.age)}</p>
    <div class="lf-ani-band">${hearts(d.hearts, 16)}<b>${esc(d.word)}</b></div>
    <dl class="lf-ani-facts"><dt>Today</dt><dd>${careHtml(d)}</dd>
      ${d.gives ? `<dt>Gives</dt><dd>${esc(d.gives)}</dd>` : ''}${d.tomorrow ? `<dt>Next</dt><dd>${esc(d.tomorrow)}</dd>` : ''}
      ${d.hasProduct && d.q != null ? `<dt>Quality now</dt><dd>${esc(qualityWord(d.q))}${d.content != null ? ` · contentment ${fmt(d.content)} / 100` : ''}</dd>` : d.content != null ? `<dt>Contentment</dt><dd>${fmt(d.content)} / 100</dd>` : ''}
      ${d.value != null ? `<dt>Ruben pays</dt><dd>${fmt(d.value)} ◉ today</dd>` : ''}<dt>Where</dt><dd>${d.out ? (/hen|chicken|duck|rabbit/i.test(d.kind) ? 'Out in the yard' : 'Out on the pasture') : esc(buildingName(ui.data, (ui.state.v.buildings || []).find(b => b.id === a.home) || { kind: a.home }))}</dd></dl>
    ${careActs(ui, a, d)}
    ${moveHtml(ui, a, moving)}
    <div class="lf-ani-acts">
      <button type="button" class="lf-b is-small" data-rename="${esc(a.id)}">${glyph('scroll', 16)}<span>Rename</span></button>
      <button type="button" class="lf-b is-small is-danger" data-sell="${esc(a.id)}">${glyph('coins', 16)}<span>Sell</span></button>
    </div></article>`;
}

/** Pets (§2.9): name, type and coat in plain words, two traits, friendship, petted today; Rehome with Ruben. */
export function petView(ui, p) {
  const t = ui.data?.pets?.[p.type] || {};
  const coat = [p.coat?.base, p.coat?.pattern && p.coat.pattern !== 'solid' ? p.coat.pattern : null, p.coat?.second ? `and ${p.coat.second}` : null].filter(Boolean).map(x => plain(x).toLowerCase()).join(' ');
  const lv = Math.min(10, Math.floor((p.friend || 0) / 100));
  return { id: p.id, name: p.name || plain(p.type), type: t.name || plain(p.type), species: p.species === 'cat' ? 'Cat' : 'Dog', coat, traits: (p.traits || []).map(x => plain(x).toLowerCase()), hearts: lv, petted: !!p.today?.pet, owner: p.owner };
}

function petsHtml(ui, w) {
  const pets = ui.state.v.pets || [];
  if (!pets.length) return `<p class="lf-empty">No pets yet. Ruben's rescue corner at the Feed & Seed pens has dogs and cats looking for a home.</p>`;
  return `<ul class="lf-ani-list">${pets.map(p => { const d = petView(ui, p); return `<li><div class="lf-ani-row is-pet">
    <span class="lf-ani-face" data-face="${esc(p.id)}">${glyph('bust', 24)}</span>
    <span class="lf-ani-who"><b>${esc(d.name)}</b><small>${esc(d.species)} · ${esc(d.type)}${d.coat ? ` · ${esc(d.coat)}` : ''}</small></span>
    <span class="lf-ani-mood">${hearts(d.hearts, 11)}<small>${esc(d.traits.join(', '))}</small></span>
    <span class="lf-ani-care"><span class="${d.petted ? 'is-ok' : ''}">${d.petted ? glyph('check', 12) : '<i>–</i>'}Petted today</span></span>
    <span class="lf-ani-gives"><button type="button" class="lf-b is-small is-ghost" data-rehome="${esc(p.id)}">Rehome with Ruben</button></span></div></li>`; }).join('')}</ul>`;
}

function openAnimals(ui, opts = {}) {
  let win = null;
  if (!PLOTS) loadMapWorld().then(w => { setPlots(w.map?.farm?.plots); win?.render?.(); }).catch(() => {});
  const w = openWin({
    id: 'animals', title: 'Animals', size: 'wide', cls: 'lf-ani', menu: () => ui.open('menu'), tab: opts.tab || null,
    tabs: () => buildingTabs(ui).map(t => ({ id: t.id, label: t.label, badge: t.id !== 'pets' && t.animals.some(a => !a.today?.fed) ? String(t.animals.filter(a => !a.today?.fed).length) : '' })),
    render(body, tab, win) {
      const tabs = buildingTabs(ui), cur = tabs.find(t => t.id === tab) || tabs[0];
      if (cur.id !== tab) win.tab = cur.id;
      const d = win.data;
      if (cur.id === 'pets') { body.innerHTML = petsHtml(ui, win); wirePets(body); return; }
      if (cur.id === 'none') {
        const rows = Object.entries(ui.data.buildings || {}).filter(([k, b]) => !k.startsWith('_') && b.kind === 'animal');
        body.innerHTML = `<p class="lf-empty">No animal buildings yet. Hugo's building yard builds them overnight.</p>
          <ul class="lf-ani-shop">${rows.map(([k, b]) => `<li><b>${esc(b.name)}</b><span>${fmt(b.spaces || 0)} spaces · ${esc((b.holds || []).map(h => kindName(ui.data, h)).join(', '))}</span><span class="lf-coin">${fmt(b.price || 0)} ◉</span>${b.unlock?.farmLevel ? `<small class="lf-dim">From Farm Level ${fmt(b.unlock.farmLevel)}</small>` : ''}</li>`).join('')}</ul>`;
        return;
      }
      const list = cur.animals;
      if (!list.some(a => a.id === d.sel)) d.sel = list[0]?.id || null;
      const narrow = (globalThis.innerWidth || 1200) < 760;
      body.innerHTML = `${cur.building ? buildingCard(ui, cur.building) : ''}
        <div class="lf-ani-grid${narrow ? ' is-narrow' : ''}">
          <section><ul class="lf-ani-list">${list.map(a => rowHtml(ui, a, a.id === d.sel)).join('')}</ul>${!list.length ? `<p class="lf-empty">${cur.id === 'pasture' ? 'Nobody is out. Let animals out on a fair day.' : 'Empty. Ruben sells animals at the Feed & Seed pens.'}</p>` : ''}</section>
          ${list.length ? `<section class="lf-ani-main">${detailHtml(ui, list.find(a => a.id === d.sel), d.moving === d.sel)}</section>` : ''}</div>`;
      body.querySelectorAll('[data-animal]').forEach(b => { b.onclick = () => { d.sel = b.dataset.animal; win.render(); if (narrow) win.body.querySelector('.lf-ani-main')?.scrollIntoView({ block: 'start' }); }; });
      body.querySelectorAll('[data-young]').forEach(b => { b.onclick = () => { const on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(on)); ui.send({ type: 'ui', op: 'settings', id: 'raise', value: { building: b.dataset.young, on } }); }; });
      body.querySelectorAll('[data-doors]').forEach(b => { b.onclick = () => ui.send({ type: 'use', thing: `building:${b.dataset.doors}`, verb: 'open' }); });
      wireAnimal(body, win);
      body.querySelectorAll('[data-face]').forEach(el => ui.emit('portrait', { el, animal: el.dataset.face, where: el.dataset.live ? 'animal' : 'animal-row' }));
    },
  });
  function find(id) { return (ui.state.v.animals || []).find(a => a.id === id); }
  function wireAnimal(body, win) {
    body.querySelectorAll('[data-care]').forEach(b => { b.onclick = () => ui.send({ type: 'use', thing: `animal:${b.dataset.aid}`, verb: b.dataset.care }); });
    body.querySelectorAll('[data-move]').forEach(b => { b.onclick = () => { win.data.moving = win.data.moving === b.dataset.move ? null : b.dataset.move; win.render(); }; });
    body.querySelectorAll('[data-move-to]').forEach(b => { b.onclick = () => { ui.send({ type: 'ui', op: 'move_animal', id: b.dataset.aid, building: b.dataset.moveTo }); win.data.moving = null; win.render(); }; });
    body.querySelectorAll('[data-rename]').forEach(b => { b.onclick = async () => {
      const a = find(b.dataset.rename); if (!a) return;
      const name = await askText({ title: `Rename ${a.name || kindName(ui.data, a.kind)}`, value: a.name || '', ok: 'Rename', maxLength: 24 });
      if (name && name.trim()) ui.send({ type: 'ui', op: 'rename', id: a.id, name: name.trim().slice(0, 24) });
    }; });
    body.querySelectorAll('[data-sell]').forEach(b => { b.onclick = async () => {
      const a = find(b.dataset.sell); if (!a) return;
      const d = animalView(ui, a);
      const price = d.value != null ? `${fmt(d.value)} coins` : 'half the price you paid and more for a happy animal';
      if (await ask({ title: `Sell ${d.name}?`, text: `Ruben pays ${price} for ${d.name}. This can't be undone.`, ok: d.value != null ? `Sell for ${fmt(d.value)} ◉` : 'Sell', danger: true })) ui.send({ type: 'ui', op: 'sell_animal', id: a.id });
    }; });
  }
  function wirePets(body) {
    body.querySelectorAll('[data-rehome]').forEach(b => { b.onclick = async () => {
      const p = (ui.state.v.pets || []).find(x => x.id === b.dataset.rehome); if (!p) return;
      if (await ask({ title: `Rehome ${p.name}?`, text: `${personName('ruben')} takes ${p.name} back to the rescue corner and finds a kind home.`, ok: 'Rehome' })) ui.send({ type: 'ui', op: 'rehome', id: p.id });
    }; });
  }
  win = w;
  // the reach answer per animal is in the key, so Pet / Collect light up on arrival without a redraw every frame
  w.follow(fn => ui.state.on('any', fn), () => JSON.stringify([ui.state.v.animals, ui.state.v.buildings, ui.state.v.pets, ui.state.v.silo, ui.state.v.clock?.day, (ui.state.v.animals || []).map(a => careReach(ui, a)?.near)]));
  return w;
}

registerWindow('animals', openAnimals);
export { tv };
