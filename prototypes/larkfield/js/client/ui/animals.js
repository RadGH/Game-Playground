// Animals (PLAN §3.17, §2.8, §2.9): tabs by building (Coop, Barn, Stable, Pasture) + Pets; the same list / details
// pattern as People. Rows: a 3D thumbnail square (the lead draws the Fauna Kit animal into it), name and kind, age, a mood
// word + hearts (contentment, never a bar), today's care (fed ✔ / petted ✔ / brushed —), what it gives today and
// tomorrow, and what Ruben would pay. Details: the live model on a turntable, the same facts, Rename · Move to… (a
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

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const tv = (t, k, d) => { const v = t?.[k]; return v && typeof v === 'object' && 'value' in v ? v.value : v ?? d; };
const absDay = c => ((c?.year || 1) - 1) * 112 + SEASONS.indexOf(c?.season || 'spring') * 28 + (c?.day || 1) - 1;
const dayOf = d => (typeof d === 'number' ? d : d && typeof d === 'object' ? ((d.year || 1) - 1) * 112 + SEASONS.indexOf(d.season) * 28 + d.day - 1 : null);

export function contentWord(n) { return n >= 90 ? 'Overjoyed' : n >= 70 ? 'Very happy' : n >= 50 ? 'Happy' : n >= 40 ? 'Content' : n >= 20 ? 'Restless' : 'Unhappy'; }
/** Product tier from contentment (§2.8): Fair below 40 ≤ Good < 70 ≤ Fine < 90 ≤ Prize. */
export function tierOf(n) { return n >= 90 ? 3 : n >= 70 ? 2 : n >= 40 ? 1 : 0; }
export function sellValue(data, a) {
  const row = data?.animals?.[a.kind] || {};
  if (a.value != null) return a.value;
  return Math.round((row.price || 0) * 0.5 + 10 * Math.max(0, Math.round((a.content ?? 50) - 50)));
}
const kindName = (data, k) => data?.animals?.[k]?.name || plain(k);
export function buildingName(data, b) { return b?.name || data?.buildings?.[b?.kind]?.name || plain(b?.kind || ''); }

export function animalView(ui, a) {
  const data = ui.data || {}, row = data.animals?.[a.kind] || {}, c = ui.state.v.clock;
  const today = absDay(c), born = dayOf(a.born), age = born != null ? Math.max(0, today - born) : null;
  const adult = a.adult ?? (age != null && age >= (row.adultDays || 0));
  const content = Math.round(a.content ?? 50);
  const t = a.today || {};
  const care = [['fed', 'Fed', t.fed], ['water', 'Water', t.water], ['pet', 'Petted', t.pet]];
  if (row.brush) care.push(['brush', 'Brushed', t.brush]);
  const prod = row.product;
  let gives = '', tomorrow = '';
  if (!adult) gives = `Grows up in ${fmt(Math.max(1, (row.adultDays || 0) - (age || 0)))} ${(row.adultDays || 0) - (age || 0) === 1 ? 'day' : 'days'}`;
  else if (prod) {
    const big = prod.big && content >= prod.big.min;
    const item = a.produce?.today?.item || (big ? prod.big.id : prod.id);
    const q = a.produce?.today?.q ?? tierOf(content);
    if (a.produce?.today === null || t.collected) gives = t.collected ? `${itemName(item)} collected` : 'Nothing today';
    else gives = `${itemName(item)} (${qualityWord(q)})`;
    const every = prod.every || 1;
    tomorrow = a.produce?.tomorrow != null ? (a.produce.tomorrow ? `${itemName(a.produce.tomorrow.item || item)} tomorrow` : `Next in ${fmt(a.produce.next || every)} days`)
      : every === 1 ? `${itemName(prod.id)} every day` : `${itemName(prod.id)} every ${fmt(every)} days`;
  }
  return {
    id: a.id, name: a.name || kindName(data, a.kind), kind: kindName(data, a.kind), kindId: a.kind, adult,
    age: age == null ? '' : adult ? (age >= 112 ? `${fmt(Math.floor(age / 112))} ${Math.floor(age / 112) === 1 ? 'year' : 'years'} old` : `${fmt(age)} ${age === 1 ? 'day' : 'days'} old`) : `Young, ${fmt(age)} ${age === 1 ? 'day' : 'days'} old`,
    content, word: contentWord(content), hearts: Math.round(content / 10), care, gives, tomorrow, value: sellValue(data, a),
    out: !!(a.out ?? t.out), home: a.home, productItem: adult && prod ? (content >= (prod.big?.min ?? 999) ? prod.big.id : prod.id) : null,
  };
}

/** The tabs: each building the farm has (by kind order), a Pasture tab when animals are out, Pets; never empty. */
export function buildingTabs(ui) {
  const v = ui.state.v, data = ui.data || {};
  const bs = v.buildings || [], animals = v.animals || [];
  const tabs = bs.filter(b => (data.buildings?.[b.kind]?.kind || 'animal') === 'animal' || ['coop', 'barn', 'stable'].some(k => String(b.kind).includes(k)))
    .map(b => ({ id: `b:${b.id}`, label: buildingName(data, b), building: b, animals: animals.filter(a => a.home === b.id && !(a.out ?? a.today?.out)) }));
  const out = animals.filter(a => a.out ?? a.today?.out);
  if (out.length || tabs.length) tabs.push({ id: 'pasture', label: 'Pasture', animals: out });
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
    <span class="lf-ani-who"><b>${esc(d.name)}</b><small>${esc(d.kind)} · ${esc(d.age)}</small></span>
    <span class="lf-ani-mood">${hearts(d.hearts, 11)}<small>${esc(d.word)}</small></span>
    ${careHtml(d)}
    <span class="lf-ani-gives"><small>${esc(d.gives)}</small></span></button></li>`;
}

function buildingCard(ui, b) {
  const data = ui.data || {}, row = data.buildings?.[b.kind] || {};
  const used = (ui.state.v.animals || []).filter(a => a.home === b.id).length, cap = b.cap ?? row.spaces ?? 0;
  const comes = [...(row.comes || []), ...(b.upgrades || [])].map(id => itemName(id));
  const silo = ui.state.v.silo;
  const next = row.upgrade && data.buildings?.[row.upgrade];
  return `<section class="lf-ani-bld"><div class="lf-ani-bld-top"><h3>${esc(buildingName(data, b))}</h3><b class="lf-ani-cap">${fmt(used)} / ${fmt(cap)} spaces</b></div>
    ${comes.length ? `<p class="lf-ani-comes">${comes.map(c => `<em>${esc(c)}</em>`).join('')}${b.stove ? '<em>Stove</em>' : ''}</p>` : ''}
    <dl class="lf-ani-facts">${b.hay != null || silo ? `<dt>Hay stored</dt><dd>${fmt(b.hay ?? silo?.hay ?? 0)}${silo?.cap ? ` / ${fmt(silo.cap)} in the silo` : ''}</dd>` : ''}
      ${next ? `<dt>Upgrade</dt><dd>${esc(next.name)}: ${fmt(next.spaces || 0)} spaces, ${fmt(next.price || 0)} ◉ at the building yard</dd>` : ''}</dl>
    <button type="button" class="lf-set-tog" role="switch" aria-checked="${!!b.young}" data-young="${esc(b.id)}"><i></i><span>Raise young</span></button>
    <small class="lf-dim lf-ani-young">Two happy adults and a free space: a baby some nights.</small></section>`;
}

function detailHtml(ui, a) {
  if (!a) return '<p class="lf-empty">Pick an animal.</p>';
  const d = animalView(ui, a);
  return `<article class="lf-ani-detail"><div class="lf-ani-big" data-face="${esc(a.id)}" data-live="1">${glyph('paw', 48)}</div>
    <h3 class="lf-ani-name">${esc(d.name)}</h3><p class="lf-ani-kind">${esc(d.kind)} · ${esc(d.age)}</p>
    <div class="lf-ani-band">${hearts(d.hearts, 16)}<b>${esc(d.word)}</b></div>
    <dl class="lf-ani-facts"><dt>Today</dt><dd>${careHtml(d)}</dd>
      ${d.gives ? `<dt>Gives</dt><dd>${esc(d.gives)}</dd>` : ''}${d.tomorrow ? `<dt>Next</dt><dd>${esc(d.tomorrow)}</dd>` : ''}
      <dt>Ruben pays</dt><dd>${fmt(d.value)} ◉</dd><dt>Where</dt><dd>${d.out ? 'Out on the pasture' : esc(buildingName(ui.data, (ui.state.v.buildings || []).find(b => b.id === a.home) || { kind: a.home }))}</dd></dl>
    <div class="lf-ani-acts">
      <button type="button" class="lf-b is-small" data-rename="${esc(a.id)}">${glyph('scroll', 16)}<span>Rename</span></button>
      <button type="button" class="lf-b is-small" data-out="${esc(a.id)}">${glyph(d.out ? 'door' : 'sprout', 16)}<span>${d.out ? 'Bring in' : 'Let out'}</span></button>
      <button type="button" class="lf-b is-small" data-move="${esc(a.id)}">${glyph('next', 16)}<span>Move to…</span></button>
      <button type="button" class="lf-b is-small is-danger" data-sell="${esc(a.id)}">${glyph('coins', 16)}<span>Sell</span></button>
    </div><div class="lf-ani-movepick" data-movepick></div></article>`;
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
          ${list.length ? `<section class="lf-ani-main">${detailHtml(ui, list.find(a => a.id === d.sel))}</section>` : ''}</div>`;
      body.querySelectorAll('[data-animal]').forEach(b => { b.onclick = () => { d.sel = b.dataset.animal; win.render(); if (narrow) win.body.querySelector('.lf-ani-main')?.scrollIntoView({ block: 'start' }); }; });
      body.querySelectorAll('[data-young]').forEach(b => { b.onclick = () => { const on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(on)); ui.send({ type: 'ui', op: 'settings', id: 'young', value: { building: b.dataset.young, on } }); }; });
      wireAnimal(body, win);
      body.querySelectorAll('[data-face]').forEach(el => ui.emit('portrait', { el, animal: el.dataset.face, where: el.dataset.live ? 'animal' : 'animal-row' }));
    },
  });
  function find(id) { return (ui.state.v.animals || []).find(a => a.id === id); }
  function wireAnimal(body, win) {
    body.querySelectorAll('[data-rename]').forEach(b => { b.onclick = async () => {
      const a = find(b.dataset.rename); if (!a) return;
      const name = await askText({ title: `Rename ${a.name || kindName(ui.data, a.kind)}`, value: a.name || '', ok: 'Rename', maxLength: 24 });
      if (name && name.trim()) ui.send({ type: 'ui', op: 'rename', id: a.id, name: name.trim().slice(0, 24) });
    }; });
    body.querySelectorAll('[data-out]').forEach(b => { b.onclick = () => { const a = find(b.dataset.out); if (a) ui.send({ type: 'ui', op: 'settings', id: 'let_out', value: { animal: a.id, out: !(a.out ?? a.today?.out) } }); }; });
    body.querySelectorAll('[data-sell]').forEach(b => { b.onclick = async () => {
      const a = find(b.dataset.sell); if (!a) return;
      const d = animalView(ui, a);
      if (await ask({ title: `Sell ${d.name}?`, text: `Ruben pays ${fmt(d.value)} coins for ${d.name}. This can't be undone.`, ok: `Sell for ${fmt(d.value)} ◉`, danger: true })) ui.send({ type: 'ui', op: 'sell_animal', id: a.id });
    }; });
    body.querySelectorAll('[data-move]').forEach(b => { b.onclick = () => {
      const a = find(b.dataset.move), pick = win.body.querySelector('[data-movepick]'); if (!a || !pick) return;
      const opts = (ui.state.v.buildings || []).filter(x => x.id !== a.home && (ui.data.buildings?.[x.kind]?.holds || []).includes(a.kind)).map(x => {
        const used = (ui.state.v.animals || []).filter(y => y.home === x.id).length, cap = x.cap ?? ui.data.buildings?.[x.kind]?.spaces ?? 0;
        return { x, free: cap - used };
      });
      pick.innerHTML = opts.length ? `<p class="lf-ani-movehead">Move ${esc(animalView(ui, a).name)} to</p>${opts.map(o => `<button type="button" class="lf-b is-small" data-to="${esc(o.x.id)}" ${o.free > 0 ? '' : 'disabled'}>${esc(buildingName(ui.data, o.x))} · ${o.free > 0 ? `${fmt(o.free)} ${o.free === 1 ? 'space' : 'spaces'} left` : 'full'}</button>`).join('')}`
        : `<p class="lf-dim">No other building takes a ${esc(kindName(ui.data, a.kind).toLowerCase())}.</p>`;
      pick.querySelectorAll('[data-to]').forEach(t => { t.onclick = () => { ui.send({ type: 'ui', op: 'move', id: a.id, value: t.dataset.to }); pick.innerHTML = ''; }; });
    }; });
  }
  function wirePets(body) {
    body.querySelectorAll('[data-rehome]').forEach(b => { b.onclick = async () => {
      const p = (ui.state.v.pets || []).find(x => x.id === b.dataset.rehome); if (!p) return;
      if (await ask({ title: `Rehome ${p.name}?`, text: `${personName('ruben')} takes ${p.name} back to the rescue corner and finds a kind home.`, ok: 'Rehome' })) ui.send({ type: 'ui', op: 'rehome', id: p.id });
    }; });
  }
  w.follow(fn => ui.state.on('any', fn), () => JSON.stringify([ui.state.v.animals, ui.state.v.buildings, ui.state.v.pets, ui.state.v.silo, ui.state.v.clock?.day]));
  return w;
}

registerWindow('animals', openAnimals);
export { tv };
