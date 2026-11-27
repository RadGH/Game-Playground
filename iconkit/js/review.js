// Icon Kit review page: Builder, Class sheet, In game (Oathwild), Old library, Glyph matrix.
// Reads Oathwild's spell and class data read-only (its own rules/spells.js builds the catalogue) and its current icon
// code, and the old SVG icon library — nothing here writes to a game.
import { loadKit, SHAPES, STATES, SIZES } from './iconkit.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => String(s || '').replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const store = {
  get(k, d) { try { const v = localStorage.getItem('iconkit.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('iconkit.' + k, JSON.stringify(v)); } catch { /* private window: keep in memory only */ } },
};

const kit = await loadKit();
const TABS = ['builder', 'classes', 'oathwild', 'library', 'matrix'];
const state = {
  tab: TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'builder',
  art: store.get('art', 'best'),
  shape: store.get('shape', 'circle'),
  b: Object.assign({ glyph: 'fireball', plate: 'stone', theme: 'mage', tint: '#38469a', strength: 0.65, glow: 'soft', glowFrom: 'fire', glowColor: '#ff9a3a', glyphTint: '#ff8a30', size: 64, state: 'ready', cd: 0.6, custom: false }, store.get('builder', {})),
  ow: { cls: '', only: false, q: '' },
  lib: { q: '', set: 'all' },
};
const MATCH = {
  named: { label: 'Named', note: 'a word in its name picked the glyph' },
  exact: { label: 'Exact', note: 'element and kind both match' },
  mechanic: { label: 'Tinted', note: 'a generic glyph coloured to the element' },
  element: { label: 'Element', note: 'only the element matched' },
  class: { label: 'Class', note: 'the class emblem — nothing closer' },
};
const icon = (spec, o) => kit.iconHtml({ art: state.art, ...spec }, o);

// ---- loaders (each once) -------------------------------------------------------------------------------------------
let owP = null, libP = null;
function loadOathwild() {
  return owP ??= (async () => {
    const [{ rulesDataUrl }, { buildCatalog }, cur] = await Promise.all([
      import('../../prototypes/oathwild/js/rules/data.js'),
      import('../../prototypes/oathwild/js/rules/spells.js'),
      import('../../prototypes/oathwild/js/client/ui/icons.js'),
    ]);
    const data = {};
    await Promise.all(['skills', 'tvSkills', 'tvClasses', 'spells', 'classes'].map(async k => { const r = await fetch(rulesDataUrl(k)); data[k] = await r.json(); }));
    const cat = buildCatalog({ data });
    const classes = data.classes.classes, rows = [];
    for (const [cls, c] of Object.entries(classes)) {
      const seen = new Set();
      for (const n of c.nodes || []) {
        if (n.kind !== 'spell' || seen.has(n.spell) || !cat[n.spell]) continue;
        seen.add(n.spell);
        const row = { id: n.spell, ...cat[n.spell].base };
        rows.push({ cls, clsName: c.name, id: n.spell, row, level: n.level, free: !!n.free, pick: kit.iconFor(row, cls) });
      }
    }
    return { rows, classes, cat, spellIcon: cur.spellIcon };
  })();
}
function loadLibrary() {
  return libP ??= (async () => {
    const [cat, game] = await Promise.all([import('../../icons/js/catalog.js'), import('../../icons/js/game-icons.js')]);
    const items = [];
    for (const i of cat.icons) items.push({ set: 'spells', id: i.id, name: i.name, sub: i.className, words: `${i.description} ${i.categories.join(' ')}`, svg: () => cat.iconSvg(i.id, 56) });
    for (const [cls, ids] of Object.entries(game.CLASS_MOTIFS)) for (const id of ids) items.push({ set: 'motifs', id, name: `${cap(cls)} · ${id.split('.').pop() === 'a' ? 'Missile' : id.split('.').pop() === 'b' ? 'Impact' : 'Ground sign'}`, sub: 'Oathwild fallback medallion', words: cls, svg: () => `<span class="ow-motif ikr-motif">${game.motifSvg(id, 56)}</span>` });
    for (const id of Object.keys(game.UI_ICONS)) items.push({ set: 'ui', id, name: cap(id), sub: 'Button / menu icon', words: id, svg: () => game.uiIconSvg(id, 48) });
    for (const id of Object.keys(game.ITEM_ART)) items.push({ set: 'items', id, name: cap(id), sub: 'Item picture', words: id, svg: () => game.itemIconSvg(id, 52) });
    return items;
  })();
}

// ---- tabs ----------------------------------------------------------------------------------------------------------
const view = $('#view');
// the sticky bars are placed from their measured heights, never fixed numbers (lessons rule 14)
const topBar = $('.ikr-top'), tabBar = $('.ikr-tabs');
const placeBars = () => { const a = topBar.offsetHeight, b = tabBar.offsetHeight; document.documentElement.style.setProperty('--ikr-top', a + 'px'); document.documentElement.style.setProperty('--ikr-bars', a + b + 'px'); };
new ResizeObserver(placeBars).observe(topBar); new ResizeObserver(placeBars).observe(tabBar); placeBars();
function setTab(t) {
  state.tab = t;
  history.replaceState(null, '', '#' + t);
  for (const b of document.querySelectorAll('.ikr-tabs [data-tab]')) { const on = b.dataset.tab === t; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); }
  window.scrollTo(0, 0);
  render();
}
function render() {
  ({ builder: renderBuilder, classes: renderClasses, oathwild: renderOathwild, library: renderLibrary, matrix: renderMatrix })[state.tab]();
}
document.querySelector('.ikr-tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
document.querySelector('.ikr-art').addEventListener('click', e => {
  const b = e.target.closest('[data-art]'); if (!b) return;
  state.art = b.dataset.art; store.set('art', state.art);
  for (const x of document.querySelectorAll('.ikr-art [data-art]')) x.classList.toggle('is-on', x.dataset.art === state.art);
  render();
});
for (const x of document.querySelectorAll('.ikr-art [data-art]')) x.classList.toggle('is-on', x.dataset.art === state.art);

const seg = (name, options, value) => `<div class="ikr-seg" role="group" data-seg="${name}">${options.map(([v, l]) => `<button type="button" data-v="${esc(v)}" class="${String(v) === String(value) ? 'is-on' : ''}">${esc(l)}</button>`).join('')}</div>`;
const shapeSeg = () => seg('shape', SHAPES.map(s => [s, cap(s)]), state.shape);
function onSeg(root, name, fn) {
  root.addEventListener('click', e => { const b = e.target.closest(`[data-seg="${name}"] [data-v]`); if (b) fn(b.dataset.v); });
}
const themeOptions = sel => `<optgroup label="Classes">${kit.classes().map(c => `<option value="${c}" ${c === sel ? 'selected' : ''}>${esc(kit.themeFor(c).name)}</option>`).join('')}</optgroup>
  <optgroup label="Elements">${kit.elements().map(e => `<option value="${e}" ${e === sel ? 'selected' : ''}>${esc(kit.themeFor(e).name)}</option>`).join('')}</optgroup>`;

// ---- Builder -------------------------------------------------------------------------------------------------------
function builderSpec(extra = {}) {
  const b = state.b, th = kit.themeFor(b.theme), gl = kit.themeFor(b.glowFrom);
  return {
    shape: state.shape, glyph: b.glyph, plate: b.plate,
    tint: b.custom ? b.tint : th.tint, strength: b.strength,
    glow: b.glow === 'none' ? null : b.glow, glowColor: b.custom ? b.glowColor : gl.glow,
    glyphTint: b.custom ? b.glyphTint : (gl.glyphTint || gl.glow),
    size: b.size, state: b.state, cd: b.cd, ...extra,
  };
}
function renderBuilder() {
  const b = state.b, g = kit.glyph(b.glyph);
  const spec = builderSpec();
  const layer = (n, title, only, note) => `<figure class="ikr-layer"><div class="ikr-tile">${icon({ ...spec, size: 96, state: 'ready' }, { only })}</div><figcaption><b>${n}</b> ${title}<small>${note}</small></figcaption></figure>`;
  view.innerHTML = `
  <section class="ikr-builder">
    <div class="ikr-stage">
      <h2>Layers</h2>
      <div class="ikr-layers">
        ${layer(1, 'Frame', ['frame'], 'same on every icon')}
        ${layer(2, 'Background', ['plate'], 'tinted by class')}
        ${layer(3, 'Glyph', ['glyph'], g.tintable ? 'tinted by element' : 'painted')}
        ${layer(4, 'Glow', ['glow'], spec.glow ? 'tinted by element' : 'off')}
        <span class="ikr-eq" aria-hidden="true">=</span>
        <figure class="ikr-layer ikr-final"><div class="ikr-tile">${icon({ ...spec, size: 96, state: 'ready' }, { label: g.name })}</div><figcaption><b>5</b> Final</figcaption></figure>
      </div>
      <h2>Sizes <small>stacked HTML layers</small></h2>
      <div class="ikr-sizes">${SIZES.map(s => `<figure><div class="ikr-cross">${icon({ ...spec, size: s })}</div><figcaption>${s} px</figcaption></figure>`).join('')}</div>
      <h2>Sizes <small>one composed picture (canvas, for action bars)</small></h2>
      <div class="ikr-sizes" id="canvas-row">${SIZES.map(s => `<figure><div class="ikr-cross"><img alt="" width="${s}" height="${s}" data-size="${s}"></div><figcaption>${s} px</figcaption></figure>`).join('')}</div>
      <h2>States</h2>
      <div class="ikr-sizes">${STATES.map(st => `<figure>${icon({ ...spec, size: 64, state: st })}<figcaption>${cap(st)}</figcaption></figure>`).join('')}</div>
      <h2>Spec</h2>
      <pre class="ikr-spec">${esc(JSON.stringify(kit.normalize({ ...spec, art: state.art }), null, 1))}</pre>
    </div>
    <form class="ikr-controls" onsubmit="return false">
      <div class="ikr-peek" aria-hidden="true"><div class="ikr-cross">${icon({ ...spec, size: 64 })}</div><div class="ikr-cross">${icon({ ...spec, size: 40 })}</div><div class="ikr-cross">${icon({ ...spec, size: 24 })}</div><span>${esc(g.name)}<small>layers, sizes and states below</small></span></div>
      <div class="ikr-field"><span>Shape</span>${shapeSeg()}</div>
      <div class="ikr-field"><span>Glyph <small>${esc(g.name)} · ${esc(g.element ? cap(g.element) : 'any element')} · ${esc(kit.data.glyphs.mechanics[g.mechanic] || g.mechanic)}</small></span>
        <div class="ikr-glyphs">${kit.glyphs.map(x => `<button type="button" data-glyph="${x.id}" class="${x.id === b.glyph ? 'is-on' : ''}" aria-label="${esc(x.name)}">${icon({ ...spec, glyph: x.id, size: 40, state: 'ready', glyphTint: spec.glyphTint })}<small>${esc(x.name)}</small></button>`).join('')}</div></div>
      <div class="ikr-field"><span>Background</span>${seg('plate', Object.entries(kit.data.layers.plates).map(([id, p]) => [id, p.name]), b.plate)}</div>
      <div class="ikr-field"><span>Colours</span>${seg('custom', [['false', 'From theme'], ['true', 'Custom']], String(b.custom))}</div>
      ${b.custom ? `
      <div class="ikr-row"><label class="ikr-field"><span>Background tint</span><input type="color" name="tint" value="${b.tint}"></label>
        <label class="ikr-field"><span>Glow colour</span><input type="color" name="glowColor" value="${b.glowColor}"></label>
        <label class="ikr-field"><span>Glyph tint</span><input type="color" name="glyphTint" value="${b.glyphTint}" ${g.tintable ? '' : 'disabled'}></label></div>` : `
      <div class="ikr-row"><label class="ikr-field"><span>Background from</span><select name="theme">${themeOptions(b.theme)}</select></label>
        <label class="ikr-field"><span>Glow + glyph from</span><select name="glowFrom">${themeOptions(b.glowFrom)}</select></label></div>`}
      <label class="ikr-field"><span>Tint strength <small>${Math.round(b.strength * 100)}%</small></span><input type="range" name="strength" min="0" max="1" step="0.05" value="${b.strength}"></label>
      <div class="ikr-field"><span>Glow</span>${seg('glow', [['none', 'Off'], ...Object.entries(kit.data.layers.glows).map(([id, x]) => [id, x.name])], b.glow)}</div>
      <div class="ikr-field"><span>Size</span>${seg('size', SIZES.map(s => [s, `${s}`]), b.size)}</div>
      <div class="ikr-field"><span>State</span>${seg('state', STATES.map(s => [s, cap(s)]), b.state)}</div>
      ${b.state === 'cooldown' ? `<label class="ikr-field"><span>Cooldown left <small>${Math.round(b.cd * 100)}%</small></span><input type="range" name="cd" min="0" max="1" step="0.05" value="${b.cd}"></label>` : ''}
      <p class="ikr-note">Size and State set the Spec (what a game asks for); the preview rows always show every size and state.</p>
    </form>
  </section>`;
  const form = $('.ikr-controls', view);
  const save = () => { store.set('builder', state.b); renderBuilder(); };
  form.addEventListener('click', e => {
    const gb = e.target.closest('[data-glyph]'); if (gb) { b.glyph = gb.dataset.glyph; const el = kit.glyph(b.glyph).element; if (el) b.glowFrom = el; save(); return; }
    const sb = e.target.closest('[data-seg] [data-v]'); if (!sb) return;
    const k = sb.parentElement.dataset.seg, v = sb.dataset.v;
    if (k === 'shape') { state.shape = v; store.set('shape', v); }
    else if (k === 'size') b.size = Number(v);
    else if (k === 'custom') { b.custom = v === 'true'; if (b.custom) { const th = kit.themeFor(b.theme), gl = kit.themeFor(b.glowFrom); b.tint = th.tint; b.glowColor = gl.glow; b.glyphTint = gl.glyphTint || gl.glow; } }
    else b[k] = v;
    save();
  });
  form.addEventListener('input', e => {
    const t = e.target; if (!t.name) return;
    b[t.name] = t.type === 'range' ? Number(t.value) : t.value;
    if (t.type === 'range') { const sm = t.closest('.ikr-field').querySelector('small'); if (sm) sm.textContent = `${Math.round(Number(t.value) * 100)}%`; }
    store.set('builder', b);
    clearTimeout(renderBuilder.t); renderBuilder.t = setTimeout(renderBuilder, t.type === 'range' ? 120 : 0);
  });
  // the canvas row: the same spec composed once into a picture
  for (const img of view.querySelectorAll('#canvas-row img')) {
    const s = Number(img.dataset.size);
    kit.iconDataUrl({ ...spec, art: state.art, size: s }, { scale: Math.min(3, Math.max(1, Math.round(devicePixelRatio || 1))) }).then(u => { img.src = u; }).catch(err => { img.replaceWith(Object.assign(document.createElement('span'), { className: 'ikr-err', textContent: err.message })); });
  }
}

// ---- Class sheet ---------------------------------------------------------------------------------------------------
function renderClasses() {
  const shown = kit.classes();
  view.innerHTML = `<section class="ikr-sheet">
    <div class="ikr-bar"><p class="ikr-lead">Every glyph in each class's colours: the background takes the class tint, the glow and tintable glyphs take the glyph's element (or the class glow when the glyph has none).</p>${shapeSeg()}</div>
    ${shown.map(c => {
      const th = kit.themeFor(c);
      return `<article class="ikr-class"><header><span class="ikr-swatch" style="--sw:${th.tint}"></span><h2>${esc(th.name)}</h2><small>emblem: ${esc(kit.glyph(th.glyph)?.name || th.glyph)}</small></header>
        <div class="ikr-strip">${kit.glyphs.map(g => {
          const el = g.element ? kit.themeFor(g.element) : null;
          return `<figure>${icon({ shape: state.shape, glyph: g.id, tint: th.tint, strength: th.strength, glow: kit.data.layers.elementGlow[g.element] || 'soft', glowColor: el ? el.glow : th.glow, glyphTint: th.glow, size: 48 }, { label: g.name })}<figcaption>${esc(g.name)}</figcaption></figure>`;
        }).join('')}</div></article>`;
    }).join('')}</section>`;
  onSeg(view, 'shape', v => { state.shape = v; store.set('shape', v); renderClasses(); });
}

// ---- In game: Oathwild ---------------------------------------------------------------------------------------------
async function renderOathwild() {
  view.innerHTML = '<p class="ikr-loading">Reading Oathwild\'s spells…</p>';
  let ow;
  try { ow = await loadOathwild(); } catch (err) { view.innerHTML = `<p class="ikr-err">Could not read Oathwild's spell data here (${esc(err.message)}).</p>`; return; }
  if (state.tab !== 'oathwild') return;
  const o = state.ow;
  const q = o.q.trim().toLowerCase();
  const list = ow.rows.filter(r => (!o.cls || r.cls === o.cls) && (!o.only || r.pick.fallback) && (!q || `${r.row.name} ${r.id} ${r.pick.element} ${r.pick.mechanic}`.toLowerCase().includes(q)));
  const counts = {}; for (const r of ow.rows.filter(r => !o.cls || r.cls === o.cls)) counts[r.pick.match] = (counts[r.pick.match] || 0) + 1;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const groups = new Map(); for (const r of list) { if (!groups.has(r.cls)) groups.set(r.cls, []); groups.get(r.cls).push(r); }
  view.innerHTML = `<section class="ikr-ow">
    <div class="ikr-filters">
      <label class="ikr-field"><span>Class</span><select name="cls"><option value="">All classes (${Object.keys(ow.classes).length})</option>${Object.entries(ow.classes).map(([k, c]) => `<option value="${k}" ${k === o.cls ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="ikr-field ikr-grow"><span>Search</span><input type="search" name="q" value="${esc(o.q)}" placeholder="Spell, element or kind" autocomplete="off"></label>
      <div class="ikr-field"><span>Show</span>${seg('only', [['false', 'Every spell'], ['true', 'Only fallbacks']], String(o.only))}</div>
      <div class="ikr-field"><span>Shape</span>${shapeSeg()}</div>
    </div>
    <div class="ikr-tally">${Object.entries(MATCH).map(([k, m]) => `<span class="ikr-chip m-${k}"><b>${counts[k] || 0}</b> ${m.label}<small>${m.note}</small></span>`).join('')}<span class="ikr-chip"><b>${total}</b> spells</span></div>
    <p class="ikr-lead">Each row: the icon Oathwild shows now, then the one the kit would give it. A gold left edge marks a fallback pick.</p>
    ${list.length ? '' : '<p class="ikr-empty">No spells match.</p>'}
    ${[...groups].map(([cls, rows]) => `<article class="ikr-owclass"><h2><span class="ikr-swatch" style="--sw:${kit.themeFor(cls).tint}"></span>${esc(ow.classes[cls].name)} <small>${rows.length} spells</small></h2>
      <div class="ikr-owhead" aria-hidden="true"><span>Now</span><span>Kit</span><span>Spell</span></div>
      ${rows.map(r => `<div class="ikr-owrow${r.pick.fallback ? ' is-fallback' : ''}">
        <span class="ikr-cur">${ow.spellIcon(r.id, 44, { cls: r.cls })}</span>
        <span class="ikr-new">${icon({ ...r.pick.spec, shape: state.shape, size: 44 }, { label: r.row.name })}</span>
        <span class="ikr-owtxt"><b>${esc(r.row.name)}</b><small>${esc(cap(r.pick.element))} · ${esc(kit.data.glyphs.mechanics[r.pick.mechanic] || r.pick.mechanic)} · level ${r.level}</small>
          <small class="ikr-why"><i class="ikr-chip m-${r.pick.match}">${MATCH[r.pick.match].label}</i> ${esc(kit.glyph(r.pick.glyph).name)} — ${esc(r.pick.why)}</small></span>
      </div>`).join('')}</article>`).join('')}
  </section>`;
  const f = $('.ikr-filters', view);
  f.addEventListener('change', e => { if (e.target.name === 'cls') { o.cls = e.target.value; renderOathwild(); } });
  f.addEventListener('input', e => { if (e.target.name === 'q') { o.q = e.target.value; clearTimeout(renderOathwild.t); renderOathwild.t = setTimeout(() => { renderOathwild().then(() => { const s = $('input[name=q]', view); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }); }, 200); } });
  onSeg(f, 'only', v => { o.only = v === 'true'; renderOathwild(); });
  onSeg(f, 'shape', v => { state.shape = v; store.set('shape', v); renderOathwild(); });
}

// ---- Old library ---------------------------------------------------------------------------------------------------
const LIB_SETS = { all: 'Everything', spells: 'Spell catalogue', motifs: 'Oathwild class motifs', ui: 'Button icons', items: 'Item pictures' };
async function renderLibrary() {
  view.innerHTML = '<p class="ikr-loading">Reading the icon library…</p>';
  const items = await loadLibrary();
  if (state.tab !== 'library') return;
  const l = state.lib, q = l.q.trim().toLowerCase();
  const list = items.filter(i => (l.set === 'all' || i.set === l.set) && (!q || `${i.id} ${i.name} ${i.sub} ${i.words}`.toLowerCase().includes(q)));
  const per = {}; for (const i of items) per[i.set] = (per[i.set] || 0) + 1;
  const LIMIT = 400;
  view.innerHTML = `<section class="ikr-lib">
    <div class="ikr-filters">
      <label class="ikr-field ikr-grow"><span>Search</span><input type="search" name="q" value="${esc(l.q)}" placeholder="Name, class, id…" autocomplete="off"></label>
      <div class="ikr-field"><span>Set</span>${seg('set', Object.entries(LIB_SETS).map(([k, v]) => [k, `${v} (${k === 'all' ? items.length : per[k] || 0})`]), l.set)}</div>
    </div>
    <p class="ikr-lead">${list.length} icons${list.length > LIMIT ? ` — showing the first ${LIMIT}; search to narrow` : ''}. The spell catalogue is the old SVG library (icons/); motifs are what Oathwild shows for a spell the catalogue lacks; button icons and item pictures are Codex-drawn SVG.</p>
    <div class="ikr-libgrid">${list.slice(0, LIMIT).map(i => `<figure class="ikr-libcard"><div class="ikr-libpic">${i.svg() || ''}</div><figcaption><b>${esc(i.name)}</b><small>${esc(i.sub)}</small><code>${esc(i.id)}</code></figcaption></figure>`).join('')}</div>
  </section>`;
  const f = $('.ikr-filters', view);
  f.addEventListener('input', e => { if (e.target.name === 'q') { l.q = e.target.value; clearTimeout(renderLibrary.t); renderLibrary.t = setTimeout(() => renderLibrary().then(() => { const s = $('input[name=q]', view); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }), 200); } });
  onSeg(f, 'set', v => { l.set = v; renderLibrary(); });
}

// ---- Glyph matrix --------------------------------------------------------------------------------------------------
async function renderMatrix() {
  const m = kit.glyphMatrix();
  let demand = {};
  try {
    const ow = await loadOathwild();
    for (const r of ow.rows) ((demand[r.pick.element] ??= {})[r.pick.mechanic] ??= []).push(r.row.name);
  } catch { demand = {}; }
  if (state.tab !== 'matrix') return;
  const mechs = Object.keys(m.mechanics);
  const todo = [];
  for (const e of m.elements) for (const k of mechs) {
    const c = m.cells[e][k], need = [...new Set(demand[e]?.[k] || [])];
    if (c.status !== 'painted' && need.length) todo.push({ e, k, need, status: c.status });
  }
  todo.sort((a, b) => b.need.length - a.need.length);
  const cell = (e, k) => {
    const c = m.cells[e][k], th = kit.themeFor(e), need = [...new Set(demand[e]?.[k] || [])];
    const gid = c.painted[0] || c.tinted[0];
    const pic = gid ? icon({ shape: state.shape, glyph: gid, tint: th.tint, strength: th.strength, glow: kit.data.layers.elementGlow[e] || 'soft', glowColor: th.glow, glyphTint: th.glyphTint, size: 44 }) : '<span class="ikr-hole"></span>';
    return `<div class="ikr-cell s-${c.status}"><span class="ikr-cellk">${esc(cap(k))}</span>${pic}<small>${c.status === 'painted' ? esc(kit.glyph(gid).name) : c.status === 'tinted' ? 'tinted only' : 'missing'}</small>${need.length ? `<b class="ikr-need">${need.length} in game</b>` : ''}</div>`;
  };
  const counts = { painted: 0, tinted: 0, missing: 0 }; for (const e of m.elements) for (const k of mechs) counts[m.cells[e][k].status]++;
  view.innerHTML = `<section class="ikr-matrix">
    <div class="ikr-bar"><p class="ikr-lead">Elements down, kinds of ability across. <b class="s-painted">${counts.painted} painted</b>, <b class="s-tinted">${counts.tinted} covered by a tinted generic glyph</b>, <b class="s-missing">${counts.missing} missing</b>. "In game" = Oathwild spells of that element and kind.</p>${shapeSeg()}</div>
    <div class="ikr-mx" style="--cols:${mechs.length}">
      <div class="ikr-mxhead"><span></span>${mechs.map(k => `<span>${esc(cap(k))}<small>${esc(m.mechanics[k])}</small></span>`).join('')}</div>
      ${m.elements.map(e => `<div class="ikr-mxrow"><h3><span class="ikr-swatch" style="--sw:${kit.themeFor(e).tint}"></span>${esc(kit.themeFor(e).name)}</h3>${mechs.map(k => cell(e, k)).join('')}</div>`).join('')}
    </div>
    <h2>Next painting batch <small>${todo.length} glyphs, most-used first</small></h2>
    <ol class="ikr-todo">${todo.map(t => `<li><b>${esc(cap(t.e))} ${esc(cap(t.k))}</b> <span class="ikr-chip m-${t.status === 'tinted' ? 'mechanic' : 'class'}">${t.status === 'tinted' ? 'tinted now' : 'missing'}</span> <small>${t.need.length} spells: ${esc(t.need.slice(0, 8).join(', '))}${t.need.length > 8 ? '…' : ''}</small></li>`).join('')}</ol>
  </section>`;
  onSeg(view, 'shape', v => { state.shape = v; store.set('shape', v); renderMatrix(); });
}

window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (TABS.includes(t) && t !== state.tab) setTab(t); });
setTab(state.tab);
