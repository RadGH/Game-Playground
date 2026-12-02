// The front screens (PLAN §3.1–3.5): title, My farms, New farm: Your look, New farm: Names, Loading. One screen, one
// job each (rule 13); each fills #ui over the live world the lead's renderer draws behind it. They talk to app.js only
// through ui.emit(...) (index.js lists the events). Main buttons are pinned (sticky) so a 390 × 664 phone reaches them.
import { fmt } from '../../../../../shared/format.js';
import { esc, askText, ask } from './kit.js';
import { glyph } from './icons.js';
import { normalizePreset } from '../../../../../avatar-3d/tabard/js/preset.js';

function mount(ui, name, html) {
  const root = ui.root;
  root.querySelectorAll('.lf-front').forEach(n => n.remove());
  const el = document.createElement('section');
  el.className = `lf-front lf-front-${name}`;
  el.dataset.screen = name;
  el.innerHTML = html;
  root.append(el);
  ui.front = name;
  return el;
}
export function clearFront(ui) { ui.root.querySelectorAll('.lf-front').forEach(n => n.remove()); ui.front = null; }
const focusFirst = el => { try { el?.focus({ preventScroll: true }); } catch { /* gone */ } };

// ---------------------------------------------------------------- 3.1 title
/** opts: { farms: [{ id, name, lines: [...] }], last: farm id, world: true when the renderer draws behind } */
export function showTitle(ui, opts = {}) {
  const farms = opts.farms || [];
  const last = farms.find(f => f.id === opts.last) || farms[0] || null;
  const el = mount(ui, 'title', `
    <div class="lf-ttl-top"><div class="lf-ttl-acct"></div><button type="button" class="lf-ttl-menu" data-act="menu" aria-label="Menu">${glyph('menu', 22)}</button></div>
    <div class="lf-ttl-main">
      <h1 class="lf-ttl-name">Larkfield</h1>
      <div class="lf-ttl-acts">
        ${last ? `<button type="button" class="lf-b is-main lf-ttl-go" data-act="continue" data-primary><span>Continue</span></button>
          <p class="lf-ttl-farm">${esc(last.name)}${last.lines?.[0] ? ` · ${esc(last.lines[0])}` : ''}</p>` : ''}
        ${farms.length ? `<button type="button" class="lf-b lf-ttl-btn" data-act="farms">My farms<span class="lf-ttl-count">${fmt(farms.length)}</span></button>` : ''}
        <button type="button" class="lf-b ${last ? '' : 'is-main '}lf-ttl-btn" data-act="new" ${last ? '' : 'data-primary'}>New farm</button>
        ${opts.join ? '<button type="button" class="lf-b lf-ttl-btn" data-act="join">Join a friend</button>' : ''}
      </div>
    </div>
    <nav class="lf-ttl-foot"><span class="lf-ttl-news"></span><button type="button" class="lf-ttl-link" data-act="settings">Settings</button><button type="button" class="lf-ttl-link" data-act="credits">Credits</button></nav>`);
  el.classList.toggle('is-bare', !opts.world);
  const nb = ui.news?.button({ label: "What's new", className: 'lf-ttl-link' });
  if (nb) el.querySelector('.lf-ttl-news').replaceWith(nb); else el.querySelector('.lf-ttl-news').remove();
  // the optional games.radgh.com account pill (QR sign-in); never inside the new-farm flow (rule 13)
  const acct = el.querySelector('.lf-ttl-acct');
  if (ui.account) { try { acct.append(ui.account()); } catch { /* offline */ } }
  else import('../../../../../shared/rgs-signin.js').then(m => { if (acct.isConnected) acct.append(m.accountButton({ game: 'larkfield', gameName: 'Larkfield' })); }).catch(() => {});
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (!a) return;
    if (a === 'continue') ui.emit('continue', { id: last.id });
    else if (a === 'farms') showFarms(ui, opts);
    else if (a === 'new') showCreator(ui, { look: opts.look });
    else if (a === 'join') ui.emit('join');
    else if (a === 'settings') ui.open('settings');
    else if (a === 'credits') ui.credits?.open();
    else if (a === 'menu') ui.open('menu', { front: true });
  });
  focusFirst(el.querySelector('[data-primary]'));
  return el;
}

// ---------------------------------------------------------------- 3.2 My farms
/** farm: { id, name, lines: describe() lines, shot?: url, badges: ['device','account','coop'], code? } */
export function showFarms(ui, opts = {}) {
  const farms = opts.farms || [];
  const BADGE = { device: 'On this device', account: 'In your account', coop: 'Co-op' };
  const el = mount(ui, 'farms', `
    <header class="lf-frm-head"><button type="button" class="lf-frm-back" data-act="back" aria-label="Back">${glyph('back', 20)}</button><h2>My farms</h2></header>
    <div class="lf-frm-list">${farms.map(f => `
      <article class="lf-frm-card" data-farm="${esc(f.id)}">
        <div class="lf-frm-shot">${f.shot ? `<img src="${esc(f.shot)}" alt="${esc(f.name)} in the morning" width="320" height="180">` : '<span class="lf-frm-noshot"></span>'}</div>
        <div class="lf-frm-txt"><h3>${esc(f.name)}</h3>
          ${(f.lines || []).map(l => `<p>${esc(l)}</p>`).join('')}
          <p class="lf-frm-badges">${(f.badges || ['device']).map(b => `<span class="lf-frm-badge">${esc(b === 'coop' && f.code ? `Co-op ${f.code}` : BADGE[b] || b)}</span>`).join('')}</p>
          <div class="lf-frm-acts"><button type="button" class="lf-b is-main is-small" data-act="play">Play</button>
            <button type="button" class="lf-b is-small" data-act="rename">Rename</button>
            <button type="button" class="lf-b is-small" data-act="download">Download a copy</button>
            <button type="button" class="lf-b is-small is-danger" data-act="delete">Delete</button></div>
        </div>
      </article>`).join('') || '<p class="lf-empty">No farms yet.</p>'}
    </div>
    <footer class="lf-frm-foot"><button type="button" class="lf-b is-main" data-act="new">New farm</button></footer>`);
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const id = b.closest('[data-farm]')?.dataset.farm, farm = farms.find(f => f.id === id);
    switch (b.dataset.act) {
      case 'back': showTitle(ui, opts); break;
      case 'new': showCreator(ui, {}); break;
      case 'play': ui.emit('play', { id }); break;
      case 'download': ui.emit('download-farm', { id }); break;
      case 'rename': { const name = await askText({ title: 'Rename farm', value: farm.name, ok: 'Rename', maxLength: 24 }); if (name && name.trim()) ui.emit('rename-farm', { id, name: name.trim().slice(0, 24) }); break; }
      case 'delete': {
        const typed = await askText({ title: `Delete ${farm.name}?`, text: 'This farm and every day on it will be gone from this device. Type the farm name to delete it.', confirmMatch: farm.name, ok: 'Delete', danger: true, maxLength: 24 });
        if (typed === farm.name) ui.emit('delete-farm', { id });
        break;
      }
    }
  });
  focusFirst(el.querySelector('[data-act="play"]') || el.querySelector('[data-act="new"]'));
  return el;
}

// ---------------------------------------------------------------- 3.3 Your look (Tabard creator, today's parts)
// Option lists from Tabard (face.js FACE_OPTIONS, data/hair.json, data/items.json) with farm-era names. No armour, no
// weapons (owner ruling 1). Round 2 swaps the Clothes tab for the farm wardrobe.
export const LOOK_ROWS = {
  body: [
    { id: 'body', label: 'Body', options: [['male', 'Body A'], ['female', 'Body B']] },
  ],
  face: [
    { id: 'skin', label: 'Skin', swatch: true, options: [['#f6d7bd', 'Fair'], ['#f0c9a8', 'Light'], ['#e7b48f', 'Warm'], ['#d59c74', 'Tan'], ['#c98e66', 'Olive'], ['#a9714c', 'Bronze'], ['#8d5a3c', 'Brown'], ['#5e3b28', 'Deep']] },
    { id: 'eyes', label: 'Eyes', options: [['round', 'Round'], ['almond', 'Almond'], ['storybook', 'Storybook'], ['narrow', 'Narrow'], ['sleepy', 'Sleepy'], ['doe', 'Wide'], ['sharp', 'Sharp'], ['hooded', 'Hooded'], ['cat', 'Upswept']] },
    { id: 'eyeColor', label: 'Eye colour', swatch: true, options: [['#5a3a22', 'Brown'], ['#3a6a9a', 'Blue'], ['#4a7a4a', 'Green'], ['#8a6a3a', 'Hazel'], ['#6a6a7a', 'Grey'], ['#9a5a2a', 'Amber']] },
    { id: 'brows', label: 'Brows', options: [['straight', 'Straight'], ['arched', 'Arched'], ['thick', 'Thick'], ['thin', 'Thin'], ['soft', 'Soft'], ['bushy', 'Bushy'], ['slanted', 'Slanted'], ['curved', 'High curve']] },
    { id: 'marks', label: 'Marks', options: [['none', 'None'], ['freckles', 'Freckles'], ['freckles_nose', 'Freckles over the nose'], ['blush_soft', 'Soft blush'], ['scar', 'Scar'], ['scar_brow', 'Scar through the brow'], ['beauty_mark', 'Beauty mark']] },
    { id: 'beard', label: 'Facial hair', options: [['none', 'None'], ['stubble', 'Stubble'], ['short_beard', 'Short beard'], ['full', 'Full beard'], ['goatee', 'Goatee'], ['mustache', 'Moustache'], ['mutton_chops', 'Mutton chops']] },
  ],
  hair: [
    { id: 'hair', label: 'Style', options: [['short', 'Short'], ['side_part', 'Side part'], ['bangs', 'Bangs'], ['bob', 'Bob'], ['long', 'Long'], ['wavy', 'Wavy'], ['ponytail', 'Ponytail'], ['bun', 'Bun'], ['braids', 'Braids'], ['curly', 'Curly'], ['afro', 'Afro'], ['undercut', 'Undercut'], ['topknot', 'Top knot'], ['high_ponytail', 'High ponytail'], ['twin_tails', 'Twin tails'], ['messy', 'Messy'], ['locs', 'Locs'], ['long_braid', 'Long braid'], ['wolf_cut', 'Shag'], ['curly_bob', 'Curly bob'], ['spiky', 'Spiky'], ['buzz', 'Buzz'], ['bald', 'Bald']] },
    { id: 'hairColor', label: 'Colour', swatch: true, options: [['#2a1d14', 'Black'], ['#3b2618', 'Dark brown'], ['#5a3a22', 'Brown'], ['#8a5a32', 'Chestnut'], ['#7a3a22', 'Auburn'], ['#b5652e', 'Copper'], ['#c9a060', 'Wheat'], ['#e0c890', 'Flaxen'], ['#8c8a86', 'Grey'], ['#d8d4cc', 'Silver']] },
  ],
  clothes: [
    { id: 'chest', label: 'Shirt', options: [['tunic_wanderer', 'Linen work shirt'], ['jerkin_trail', 'Canvas jerkin']] },
    { id: 'legs', label: 'Trousers', options: [['leggings_wanderer', 'Linen trousers'], ['trousers_trail', 'Canvas trousers']] },
    { id: 'feet', label: 'Shoes', options: [['shoes_wanderer', 'Soft shoes'], ['boots_trail', 'Work boots']] },
    { id: 'hands', label: 'Gloves', options: [['none', 'None'], ['gloves_trail', 'Work gloves']] },
    { id: 'head', label: 'Hat', options: [['none', 'None'], ['cap_trail', 'Leather cap']] },
  ],
};
const TABS = [['body', 'Body'], ['face', 'Face'], ['hair', 'Hair'], ['clothes', 'Clothes']];

/** Read one row's value from a preset. */
export function lookValue(p, row) {
  switch (row) {
    case 'body': return p.body;
    case 'skin': return p.skin;
    case 'hair': return p.hair?.id || 'bald';
    case 'hairColor': return p.hair?.color;
    case 'chest': case 'legs': case 'feet': case 'hands': case 'head': return p.slots?.[row]?.item || 'none';
    default: return p.face?.[row];
  }
}
/** Set one row's value → a new normalised preset. */
export function setLook(p, row, value) {
  const n = JSON.parse(JSON.stringify(p));
  if (row === 'body') { n.body = value; if (value === 'female' && n.face) n.face.beard = 'none'; }
  else if (row === 'skin') n.skin = value;
  else if (row === 'hair') n.hair = { ...(n.hair || {}), id: value };
  else if (row === 'hairColor') n.hair = { ...(n.hair || { id: 'short' }), color: value };
  else if (['chest', 'legs', 'feet', 'hands', 'head'].includes(row)) { n.slots = { ...(n.slots || {}) }; if (value === 'none') delete n.slots[row]; else n.slots[row] = { item: value }; }
  else n.face = { ...(n.face || {}), [row]: value };
  return normalizePreset(n);
}
export function defaultFarmLook() {
  return normalizePreset({ body: 'male', skin: '#e7b48f', hair: { id: 'short', color: '#5a3a22' }, face: { eyes: 'round', eyeColor: '#5a3a22', brows: 'straight', marks: 'none', beard: 'stubble' },
    slots: { chest: { item: 'tunic_wanderer' }, legs: { item: 'trousers_trail' }, feet: { item: 'boots_trail' } } });
}
const allRows = () => Object.values(LOOK_ROWS).flat();
const pick = (list, r) => list[Math.floor(r() * list.length)][0];
/** A whole new look (seeded r() for tests); rowId → just that row (a long-press). */
export function randomLook(p, r = Math.random, rowId = null) {
  let n = p;
  for (const row of allRows()) if (!rowId || row.id === rowId) n = setLook(n, row.id, pick(row.options, r));
  return n;
}

export function showCreator(ui, opts = {}) {
  let look = normalizePreset(opts.look || ui.draft?.look || defaultFarmLook());
  let tab = 'body', close = false, picking = null;
  const el = mount(ui, 'creator', `
    <header class="lf-cre-head"><button type="button" class="lf-cre-back" data-act="back" aria-label="Back">${glyph('back', 20)}</button><h2>Your look</h2><button type="button" class="lf-cre-menu" data-act="menu" aria-label="Menu">${glyph('menu', 20)}</button></header>
    <div class="lf-cre-wrap">
      <div class="lf-cre-stage" data-stage><div class="lf-cre-stage-acts"><button type="button" class="lf-b is-small" data-act="zoom" aria-pressed="false">Close up</button></div></div>
      <div class="lf-cre-panel">
        <nav class="lf-cre-tabs" role="tablist">${TABS.map(([id, l]) => `<button type="button" class="lf-cre-tab" role="tab" data-tab="${id}">${l}</button>`).join('')}</nav>
        <div class="lf-cre-rows"></div>
        <div class="lf-cre-pick" hidden></div>
        <div class="lf-cre-tools"><button type="button" class="lf-b is-small" data-act="random">Random look</button></div>
      </div>
    </div>
    <footer class="lf-cre-foot"><button type="button" class="lf-b is-main" data-act="next" data-primary>Next: Names ${glyph('next', 18)}</button></footer>`);
  const rowsEl = el.querySelector('.lf-cre-rows'), pickEl = el.querySelector('.lf-cre-pick');
  const valueHtml = (row) => {
    const v = lookValue(look, row.id), o = row.options.find(x => x[0] === v) || row.options[0];
    return `${row.swatch ? `<i class="lf-cre-sw" style="--sw:${esc(o[0])}"></i>` : ''}${esc(o[1])}`;   // lint-ok: a swatch colour is dynamic
  };
  function draw() {
    el.querySelectorAll('.lf-cre-tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    rowsEl.innerHTML = LOOK_ROWS[tab].map(r => `
      <div class="lf-cre-row" data-row="${r.id}">
        <span class="lf-cre-label">${esc(r.label)}</span>
        <button type="button" class="lf-cre-arrow" data-row="${r.id}" data-step="-1" aria-label="Previous ${esc(r.label)}">${glyph('back', 16)}</button>
        <button type="button" class="lf-cre-val" data-row="${r.id}" data-open="${r.id}" aria-label="${esc(r.label)}: choose from all">${valueHtml(r)}</button>
        <button type="button" class="lf-cre-arrow" data-row="${r.id}" data-step="1" aria-label="Next ${esc(r.label)}">${glyph('next', 16)}</button>
      </div>`).join('');
    if (picking) {
      const row = allRows().find(r => r.id === picking), v = lookValue(look, picking);
      pickEl.hidden = false;
      pickEl.innerHTML = `<p class="lf-cre-pick-h">${esc(row.label)}</p><div class="lf-cre-grid">${row.options.map(([id, name]) => `<button type="button" class="lf-cre-opt${id === v ? ' is-on' : ''}" data-set="${esc(id)}" data-row="${row.id}">${row.swatch ? `<i class="lf-cre-sw" style="--sw:${esc(id)}"></i>` : ''}<span>${esc(name)}</span></button>`).join('')}</div>`;   // lint-ok: swatch colour
    } else { pickEl.hidden = true; pickEl.innerHTML = ''; }
    ui.emit('look', look);
  }
  function step(rowId, d) {
    const row = allRows().find(r => r.id === rowId), v = lookValue(look, rowId);
    const i = Math.max(0, row.options.findIndex(o => o[0] === v));
    look = setLook(look, rowId, row.options[(i + d + row.options.length) % row.options.length][0]);
    ui.draft = { ...(ui.draft || {}), look };
    draw();
  }
  let pressT = 0, longRow = null;
  el.addEventListener('pointerdown', e => { const r = e.target.closest('.lf-cre-val'); if (!r) return; longRow = r.dataset.row; pressT = setTimeout(() => { look = randomLook(look, Math.random, longRow); ui.draft = { ...(ui.draft || {}), look }; longRow = '#done'; draw(); }, 600); });
  el.addEventListener('pointerup', () => clearTimeout(pressT));
  el.addEventListener('pointercancel', () => clearTimeout(pressT));
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) { tab = b.dataset.tab; picking = null; draw(); return; }
    if (b.dataset.step) { step(b.dataset.row, +b.dataset.step); return; }
    if (b.dataset.open) { if (longRow === '#done') { longRow = null; return; } picking = picking === b.dataset.open ? null : b.dataset.open; draw(); return; }
    if (b.dataset.set) { look = setLook(look, b.dataset.row, b.dataset.set); ui.draft = { ...(ui.draft || {}), look }; picking = null; draw(); return; }
    switch (b.dataset.act) {
      case 'back': showTitle(ui, ui.titleOpts || {}); break;
      case 'menu': ui.open('menu', { front: true }); break;
      case 'random': look = randomLook(look); ui.draft = { ...(ui.draft || {}), look }; draw(); break;
      case 'zoom': close = !close; b.setAttribute('aria-pressed', String(close)); b.textContent = close ? 'Whole body' : 'Close up'; ui.emit('creator-zoom', { close }); break;
      case 'next': ui.draft = { ...(ui.draft || {}), look }; showNaming(ui, {}); break;
    }
  });
  ui.screenKeys = btn => {                     // pad: LB / RB tabs, Y random, X close-up (padnav routes these)
    if (btn === 'lb' || btn === 'rb') { const i = TABS.findIndex(t => t[0] === tab); tab = TABS[(i + (btn === 'rb' ? 1 : TABS.length - 1)) % TABS.length][0]; picking = null; draw(); return true; }
    if (btn === 'y') { el.querySelector('[data-act="random"]').click(); return true; }
    if (btn === 'x') { el.querySelector('[data-act="zoom"]').click(); return true; }
    return false;
  };
  ui.draft = { ...(ui.draft || {}), look };
  draw();
  ui.emit('creator-stage', { el: el.querySelector('[data-stage]') });
  focusFirst(el.querySelector('.lf-cre-val'));
  return el;
}

// ---------------------------------------------------------------- 3.4 Names
const FARM_A = ['Lark', 'Willow', 'Bramble', 'Clover', 'Thistle', 'Hazel', 'Rook', 'Meadow', 'Sorrel', 'Fennel', 'Kestrel', 'Wren', 'Apple', 'Mossy', 'Copper', 'Honey', 'Brook', 'Foxglove', 'Juniper', 'Barley'];
const FARM_B = ['Hollow', 'End', 'Acre', 'Bottom', 'Farm', 'Croft', 'Field', 'Hill', 'Green', 'Lea', 'Meadows', 'Corner', 'Gate', 'Rise', 'Dell'];
/** A farm name from two plain word lists (seeded r() for tests). Guessed: our own list, not Name Forge, for round 1. */
export function suggestFarmName(r = Math.random) { return `${FARM_A[Math.floor(r() * FARM_A.length)]} ${FARM_B[Math.floor(r() * FARM_B.length)]}`; }
export const cleanName = s => String(s ?? '').replace(/[<>{}\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);

export function showNaming(ui, opts = {}) {
  const d = ui.draft || {};
  const el = mount(ui, 'naming', `
    <header class="lf-nam-head"><button type="button" class="lf-nam-back" data-act="back" aria-label="Back">${glyph('back', 20)}</button><h2>Names</h2></header>
    <div class="lf-nam-body">
      <label class="lf-nam-field"><span>Your name</span><input class="lf-nam-input" name="you" maxlength="24" autocomplete="off" spellcheck="false" value="${esc(d.name || '')}" placeholder="Robin"></label>
      <label class="lf-nam-field"><span>Farm name</span><span class="lf-nam-farm"><input class="lf-nam-input" name="farm" maxlength="24" autocomplete="off" value="${esc(d.farm || 'Lark Hollow')}"><button type="button" class="lf-b is-small" data-act="suggest">Suggest</button></span></label>
      <p class="lf-nam-msg" role="status"></p>
    </div>
    <footer class="lf-nam-foot"><button type="button" class="lf-b is-main" data-act="start" data-primary>Start farming</button></footer>`);
  const you = el.querySelector('[name="you"]'), farm = el.querySelector('[name="farm"]'), msg = el.querySelector('.lf-nam-msg');
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'back') showCreator(ui, {});
    else if (a === 'suggest') farm.value = suggestFarmName();
    else if (a === 'start') {
      const name = cleanName(you.value), farmName = cleanName(farm.value) || 'Lark Hollow';
      if (!name) { msg.textContent = 'Your name, please: anything from 1 to 24 letters.'; focusFirst(you); return; }
      ui.draft = { ...d, name, farm: farmName };
      ui.emit('create', { look: { ...ui.draft.look, name }, name, farm: farmName, open: false });
    }
  });
  el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.querySelector('[data-act="start"]').click(); } });
  focusFirst(you);
  return el;
}

// ---------------------------------------------------------------- 3.5 Loading
export const LOAD_STAGES = [['valley', 'The valley'], ['farm', 'Your farm'], ['people', 'Neighbours'], ['sounds', 'Sounds']];
/** Shows the panel; returns { set(stage, 0..1), done(stage), close() } — driven by the real promises in app.js. */
export function showLoading(ui, { farm = '' } = {}) {
  const el = mount(ui, 'loading', `
    <div class="lf-load-panel" role="status" aria-live="polite">
      <h2 class="lf-load-farm">${esc(farm || 'Larkfield')}</h2>
      <div class="lf-load-bar"><i class="lf-load-fill"></i></div>
      <ol class="lf-load-stages">${LOAD_STAGES.map(([id, l]) => `<li data-stage="${id}"><span class="lf-load-mark">${glyph('check', 14)}</span>${esc(l)}</li>`).join('')}</ol>
    </div>`);
  const frac = Object.fromEntries(LOAD_STAGES.map(([id]) => [id, 0]));
  const paint = () => {
    const all = LOAD_STAGES.reduce((s, [id]) => s + frac[id], 0) / LOAD_STAGES.length;
    el.querySelector('.lf-load-fill').style.width = `${Math.round(all * 100)}%`;
    for (const [id] of LOAD_STAGES) { const li = el.querySelector(`[data-stage="${id}"]`); li.classList.toggle('is-done', frac[id] >= 1); li.classList.toggle('is-now', frac[id] > 0 && frac[id] < 1); }
  };
  paint();
  return {
    set(stage, f) { if (stage in frac) { frac[stage] = Math.max(0, Math.min(1, +f || 0)); paint(); } },
    done(stage) { this.set(stage, 1); },
    close() { el.remove(); if (ui.front === 'loading') ui.front = null; },
  };
}

export { ask };
