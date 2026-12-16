// Icon Kit review page: Ability pictures (T5: the 215 painted pictures + a hotbar preview, the page opens here), Builder, Compare, Status, Items, Class sheet, In game (Oathwild), Coverage (per game), Old library, Glyph matrix.
// Reads Oathwild's spell and class data read-only (its own rules/spells.js builds the catalogue) and its current icon
// code, and the old SVG icon library — nothing here writes to a game.
import { loadKit, SHAPES, STATES, SIZES, DISPELS, ITEM_STATES } from './iconkit.js';
import { collectGame, SOURCES, GROUPS, pct } from './coverage.js';
import { abilityGroups, fillHotbar, HOTBAR_SLOTS, BACKDROPS } from './hotbar.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => String(s || '').replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const store = {
  get(k, d) { try { const v = localStorage.getItem('iconkit.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('iconkit.' + k, JSON.stringify(v)); } catch { /* private window: keep in memory only */ } },
};

const kit = await loadKit();
const TABS = ['abilities', 'builder', 'compare', 'status', 'items', 'classes', 'oathwild', 'coverage', 'library', 'matrix'];
const B_DEFAULT = { glyph: 'fireball', plate: 'stone', cls: 'mage', glowFrom: 'fire', custom: false, tint: '#38469a', glowColor: '#ff9a3a', glyphTint: '#ff8a30', strength: 0.65,
  glow: 'soft', frame: 'gold', frameColor: 'gold', frameHex: '#e2b85a', size: 64, state: 'ready', dispel: '',
  cd: 0, secs: 0, cast: -1, castStyle: 'bottom', stacks: 0, maxStacks: 5, dur: 0, animate: true };
const state = {
  tab: TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'abilities',
  ab: Object.assign({ q: '', fam: '', backdrop: 'vale', size: 52, slot: 0, bar: null }, store.get('abilities', {}), { q: '' }),
  art: store.get('art', 'best'),
  shape: store.get('shape', 'circle'),
  b: Object.assign({}, B_DEFAULT, store.get('builder2', {})),
  cmp: Object.assign({ cls: '', size: 40 }, store.get('compare', {})),
  ow: { cls: '', only: false, q: '' },
  cs: Object.assign({ look: 'game', show: 'spells' }, store.get('classSheet', {})),   // Class sheet: look game|builder, show spells|glyphs
  lib: { q: '', set: 'all', look: 'both', frame: 'gold' },
  it: Object.assign({ size: 48 }, store.get('items', {})),
  cov: Object.assign({ game: 'oathwild', group: '', show: '', bar: '' }, store.get('coverage', {}), { q: '' }),
};
const MATCH = {
  named: { label: 'Named', note: 'a word in its name picked the glyph' },
  exact: { label: 'Exact', note: 'element and kind both match' },
  mechanic: { label: 'Generic', note: 'a glyph for the kind of ability' },
  element: { label: 'Element', note: 'only the element matched' },
  class: { label: 'Class', note: 'the class emblem — nothing closer' },
};
const STATE_NOTE = {
  ready: 'normal', disabled: 'grey, dark', selected: 'bright frame + halo', passive: 'not a button: no frame, soft faded edge — reads like a buff',
  active: 'toggled on: steady inner glow + gold edge', channeling: 'pulsing glow + light running round the rim',
  nomana: 'blue wash', norange: 'red wash',
};
const icon = (spec, o) => kit.iconHtml({ art: state.art, ...spec }, o);
let timer = null;   // the one animation loop (Builder live row or Status bars); stopped on every tab change
const stopLoop = () => { if (timer) { clearInterval(timer); timer = null; } };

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
        // the picture before the kit (Oathwild's old SVG): spellIcon draws it until loadIconKit has run
        rows.push({ cls, clsName: c.name, id: n.spell, row, level: n.level, free: !!n.free, pick: kit.iconFor(row, cls), old: cur.spellIcon(n.spell, 44, { cls }) });
      }
    }
    // then load the kit INTO Oathwild's icons module, so spellIcon draws exactly what the game shows now
    await cur.loadIconKit({ spells: cat });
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
// (the shared tool header holds the title and the tab row: one sticky bar)
const topBar = $('header.th') || $('.ikr-tabs');
const placeBars = () => { const a = topBar.offsetHeight; document.documentElement.style.setProperty('--ikr-top', a + 'px'); document.documentElement.style.setProperty('--ikr-bars', a + 'px'); };
new ResizeObserver(placeBars).observe(topBar); placeBars();
function setTab(t) {
  state.tab = t;
  history.replaceState(null, '', '#' + t);
  for (const b of document.querySelectorAll('.ikr-tabs [data-tab]')) { const on = b.dataset.tab === t; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  window.scrollTo(0, 0);
  render();
}
function render() {
  stopLoop();
  ({ abilities: renderAbilities, builder: renderBuilder, compare: renderCompare, status: renderStatus, items: renderItems, classes: renderClasses, oathwild: renderOathwild, coverage: renderCoverage, library: renderLibrary, matrix: renderMatrix })[state.tab]();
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
const classOptions = sel => kit.classes().map(c => `<option value="${c}" ${c === sel ? 'selected' : ''}>${esc(kit.themeFor(c).name)}</option>`).join('');
const elementOptions = sel => kit.elements().map(e => `<option value="${e}" ${e === sel ? 'selected' : ''}>${esc(kit.themeFor(e).name)}</option>`).join('');
/** the frame choices: the four plain ones, the class's own, then every themed frame by name */
const FRAME_MAIN = [['gold', 'Gold studded'], ['filigree', 'Gold filigree'], ['thin', 'Thin'], ['hairline', 'Hairline'], ['none', 'None'], ['class', 'Class themed']];
const frameName = id => FRAME_MAIN.find(f => f[0] === id)?.[1] || kit.data.layers.frames[id]?.name || cap(id);

// ---- Builder -------------------------------------------------------------------------------------------------------
function builderSpec(extra = {}) {
  const b = state.b, th = kit.themeFor(b.cls), gl = kit.themeFor(b.glowFrom);
  const mode = { cooldown: b.cd, seconds: b.secs || null, cast: b.cast >= 0 ? b.cast : null, castStyle: b.castStyle, stacks: b.stacks, maxStacks: b.maxStacks, duration: b.dur || null };
  return {
    shape: state.shape, glyph: b.glyph, plate: b.plate, cls: b.cls,
    tint: b.custom ? b.tint : th.tint, strength: b.strength,
    glow: b.glow === 'none' ? null : b.glow, glowColor: b.custom ? b.glowColor : gl.glow,
    glyphTint: b.custom ? b.glyphTint : (gl.glyphTint || gl.glow),
    frame: b.frame, frameColor: b.frameColor === 'gold' ? null : b.frameColor === 'class' ? 'class' : b.frameHex,
    size: b.size, state: b.state, dispel: b.dispel || null, mode, ...extra,
  };
}
const range = (name, label, min, max, step, value, shown) => `<label class="ikr-field"><span>${label} <small data-out="${name}">${shown}</small></span><input type="range" name="${name}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
function renderBuilder() {
  const b = state.b, g = kit.glyph(b.glyph);
  const spec = builderSpec();
  const plain = { ...spec, state: 'ready', dispel: null, mode: {} };
  const src = kit.layerSources(spec, 192);
  const isLine = ['thin', 'hairline'].includes(b.frame);
  const layer = (n, title, only, note) => `<figure class="ikr-layer"><div class="ikr-tile">${icon({ ...plain, size: 96 }, { only })}</div><figcaption><b>${n}</b> ${title}<small>${note}</small></figcaption></figure>`;
  view.innerHTML = `
  <section class="ikr-builder">
    <div class="ikr-stage">
      <h2>Layers <small>${esc(frameName(kit.normalize(spec).frame))} frame · opening ${Math.round(src.inner * 200)}% of the width</small></h2>
      <div class="ikr-layers">
        ${layer(1, 'Frame', ['frame'], src.frame ? (src.frameTint ? 'drawn line, any colour' : 'painted') : 'none')}
        ${layer(2, 'Background', ['plate'], 'tinted by class')}
        ${layer(3, 'Glyph', ['glyph'], src.glyphTint ? 'drawn, tinted by element' : 'painted')}
        ${layer(4, 'Glow', ['glow'], spec.glow ? 'tinted by element' : 'off')}
        <span class="ikr-eq" aria-hidden="true">=</span>
        <figure class="ikr-layer ikr-final"><div class="ikr-tile">${icon({ ...spec, size: 96 }, { label: g.name })}</div><figcaption><b>5</b> Final</figcaption></figure>
      </div>
      <h2>Sizes <small>stacked HTML layers · hairlines check the centring</small></h2>
      <div class="ikr-sizes">${SIZES.map(s => `<figure><div class="ikr-cross">${icon({ ...plain, size: s })}</div><figcaption>${s} px</figcaption></figure>`).join('')}</div>
      <h2>Sizes <small>one composed picture (canvas, for action bars)</small></h2>
      <div class="ikr-sizes" id="canvas-row">${SIZES.map(s => `<figure><div class="ikr-cross"><img alt="" width="${s}" height="${s}" data-size="${s}"></div><figcaption>${s} px</figcaption></figure>`).join('')}</div>
      <h2>States</h2>
      <div class="ikr-sizes ikr-states">${STATES.map(st => `<figure>${icon({ ...plain, size: 56, state: st })}<figcaption><b>${cap(st === 'nomana' ? 'no mana' : st === 'norange' ? 'out of range' : st)}</b>${esc(STATE_NOTE[st])}</figcaption></figure>`).join('')}</div>
      <h2>Passive <small>no frame, the plate fades out toward its edge, a slightly smaller glyph: it reads like a buff, not a button (owner 2026-11-27)</small></h2>
      <div class="ikr-sizes ikr-passives">${SHAPES.map(sh => [['ready', 'Button'], ['passive', 'Passive']].map(([st, l]) => `<figure><div class="ikr-cross">${icon({ ...plain, shape: sh, size: 64, state: st })}</div><figcaption>${l} · ${cap(sh)}</figcaption></figure>`).join('')).join('')}
        ${[24, 40].map(sz => `<figure><div class="ikr-cross">${icon({ ...plain, size: sz, state: 'passive' })}</div><figcaption>${sz} px</figcaption></figure>`).join('')}</div>
      <h2>Dispellable <small>inner ring colour = what can remove it</small></h2>
      <div class="ikr-sizes">${DISPELS.map(d => `<figure>${icon({ ...plain, size: 56, dispel: d })}<figcaption>${cap(d)}</figcaption></figure>`).join('')}<figure>${icon({ ...plain, size: 56 })}<figcaption>None</figcaption></figure></div>
      <h2>Modes <small>${b.animate ? 'playing a loop' : 'still — turn Animate on to play'}</small></h2>
      <div class="ikr-sizes" id="live-row"></div>
      <h2>Spec</h2>
      <pre class="ikr-spec">${esc(JSON.stringify(kit.normalize({ ...spec, art: state.art }), null, 1))}</pre>
    </div>
    <form class="ikr-controls" onsubmit="return false">
      <div class="ikr-peek" aria-hidden="true"><div class="ikr-cross">${icon({ ...spec, size: 64 })}</div><div class="ikr-cross">${icon({ ...spec, size: 40 })}</div><span>${esc(g.name)}<small>layers, states and modes below</small></span></div>
      <div class="ikr-row"><label class="ikr-field"><span>Class</span><select name="cls">${classOptions(b.cls)}</select></label>
        <label class="ikr-field"><span>Element (glow)</span><select name="glowFrom">${elementOptions(b.glowFrom)}</select></label></div>
      <div class="ikr-field"><span>Shape</span>${shapeSeg()}</div>
      <div class="ikr-field"><span>Frame</span>${seg('frame', FRAME_MAIN, FRAME_MAIN.some(f => f[0] === b.frame) ? b.frame : '')}
        <select name="frame" aria-label="Any frame">${['<option value="">Any themed frame…</option>', ...kit.frames().filter(f => f.cls).map(f => `<option value="${f.id}" ${f.id === b.frame ? 'selected' : ''}>${esc(f.name)}</option>`)].join('')}</select></div>
      ${isLine ? `<div class="ikr-field"><span>Line colour</span>${seg('frameColor', [['gold', 'Gold'], ['class', 'Class colour'], ['custom', 'Custom']], b.frameColor)}${b.frameColor === 'custom' ? `<input type="color" name="frameHex" value="${b.frameHex}">` : ''}</div>` : ''}
      <div class="ikr-field"><span>Glyph <small>${esc(g.name)} · ${esc(g.element ? cap(g.element) : 'any element')} · ${esc(kit.data.glyphs.mechanics[g.mechanic] || g.mechanic)}</small></span>
        <div class="ikr-glyphs">${kit.glyphs.map(x => `<button type="button" data-glyph="${x.id}" class="${x.id === b.glyph ? 'is-on' : ''}" aria-label="${esc(x.name)}">${icon({ ...plain, glyph: x.id, size: 40 })}<small>${esc(x.name)}</small></button>`).join('')}</div></div>
      <div class="ikr-field"><span>Background</span>${seg('plate', Object.entries(kit.data.layers.plates).map(([id, p]) => [id, p.name]), b.plate)}</div>
      <div class="ikr-field"><span>Colours</span>${seg('custom', [['false', 'From class + element'], ['true', 'Custom']], String(b.custom))}</div>
      ${b.custom ? `<div class="ikr-row"><label class="ikr-field"><span>Background</span><input type="color" name="tint" value="${b.tint}"></label>
        <label class="ikr-field"><span>Glow</span><input type="color" name="glowColor" value="${b.glowColor}"></label>
        <label class="ikr-field"><span>Glyph tint</span><input type="color" name="glyphTint" value="${b.glyphTint}"></label></div>` : ''}
      ${range('strength', 'Tint strength', 0, 1, 0.05, b.strength, `${Math.round(b.strength * 100)}%`)}
      <div class="ikr-field"><span>Glow</span>${seg('glow', [['none', 'Off'], ...Object.entries(kit.data.layers.glows).map(([id, x]) => [id, x.name])], b.glow)}</div>
      <div class="ikr-field"><span>State</span>${seg('state', STATES.map(s => [s, s === 'nomana' ? 'No mana' : s === 'norange' ? 'Out of range' : cap(s)]), b.state)}</div>
      <div class="ikr-field"><span>Dispel ring</span>${seg('dispel', [['', 'None'], ...DISPELS.map(d => [d, cap(d)])], b.dispel)}</div>
      <div class="ikr-field"><span>Animate</span>${seg('animate', [['true', 'Play the loop'], ['false', 'Still']], String(b.animate))}</div>
      ${range('cd', 'Cooldown left', 0, 1, 0.05, b.cd, `${Math.round(b.cd * 100)}%`)}
      ${range('secs', 'Cooldown seconds', 0, 120, 0.5, b.secs, b.secs ? kit.timeText(b.secs) : 'off')}
      ${range('cast', 'Cast progress', -0.05, 1, 0.05, b.cast, b.cast >= 0 ? `${Math.round(b.cast * 100)}%` : 'off')}
      <div class="ikr-field"><span>Cast bar</span>${seg('castStyle', [['bottom', 'Along the bottom'], ['face', 'Across the face']], b.castStyle)}</div>
      <div class="ikr-row">${range('stacks', 'Stacks', 0, 10, 1, b.stacks, b.stacks || 'off')}${range('maxStacks', 'Full at', 0, 10, 1, b.maxStacks, b.maxStacks || 'no max')}</div>
      ${range('dur', 'Duration under it', 0, 600, 1, b.dur, b.dur ? kit.timeText(b.dur) : 'off')}
      <div class="ikr-field"><span>Preview size</span>${seg('size', SIZES.map(s => [s, `${s}`]), b.size)}</div>
      <button type="button" class="ikr-reset" data-reset>Reset the builder</button>
    </form>
  </section>`;
  const form = $('.ikr-controls', view);
  const save = () => { store.set('builder2', state.b); renderBuilder(); };
  form.addEventListener('click', e => {
    if (e.target.closest('[data-reset]')) { state.b = { ...B_DEFAULT }; save(); return; }
    const gb = e.target.closest('[data-glyph]'); if (gb) { b.glyph = gb.dataset.glyph; const el = kit.glyph(b.glyph).element; if (el) b.glowFrom = el; save(); return; }
    const sb = e.target.closest('[data-seg] [data-v]'); if (!sb) return;
    const k = sb.parentElement.dataset.seg, v = sb.dataset.v;
    if (k === 'shape') { state.shape = v; store.set('shape', v); }
    else if (k === 'size') b.size = Number(v);
    else if (k === 'custom') { b.custom = v === 'true'; if (b.custom) { const th = kit.themeFor(b.cls), gl = kit.themeFor(b.glowFrom); b.tint = th.tint; b.glowColor = gl.glow; b.glyphTint = gl.glyphTint || gl.glow; } }
    else if (k === 'animate') b.animate = v === 'true';
    else b[k] = v;
    save();
  });
  form.addEventListener('change', e => { const t = e.target; if (t.tagName === 'SELECT' && t.name) { if (t.value === '' && t.name === 'frame') return; b[t.name] = t.value; save(); } });
  form.addEventListener('input', e => {
    const t = e.target; if (!t.name || t.tagName === 'SELECT') return;
    b[t.name] = t.type === 'range' ? Number(t.value) : t.value;
    store.set('builder2', b);
    clearTimeout(renderBuilder.t); renderBuilder.t = setTimeout(renderBuilder, t.type === 'range' ? 140 : 0);
  });
  // the canvas row: the same spec composed once into a picture
  for (const img of view.querySelectorAll('#canvas-row img')) {
    const s = Number(img.dataset.size);
    kit.iconDataUrl({ ...plain, art: state.art, size: s }, { scale: Math.min(3, Math.max(1, Math.round(devicePixelRatio || 1))) }).then(u => { img.src = u; }).catch(err => { img.replaceWith(Object.assign(document.createElement('span'), { className: 'ikr-err', textContent: err.message })); });
  }
  // the modes row: your settings, plus a looping demo of each mode
  const live = $('#live-row', view);
  const draw = t => {
    const cdT = (t % 6) / 6, castT = (t % 2.5) / 2.5, stk = 1 + Math.floor(t / 1.2) % 5;
    const demo = b.animate;
    live.innerHTML = [
      ['Your settings', spec],
      ['Cooldown + seconds', { ...plain, mode: { cooldown: demo ? 1 - cdT : 0.6, seconds: demo ? 6 * (1 - cdT) : 3.6 } }],
      ['Cast · bottom', { ...plain, mode: { cast: demo ? castT : 0.55, castStyle: 'bottom' } }],
      ['Cast · face', { ...plain, mode: { cast: demo ? castT : 0.55, castStyle: 'face' } }],
      ['Channeling', { ...plain, state: 'channeling' }],
      ['Active', { ...plain, state: 'active' }],
      ['Stacks', { ...plain, mode: { stacks: demo ? stk : 3, maxStacks: 5 } }],
      ['Duration', { ...plain, mode: { duration: demo ? 30 - Math.floor(t % 30) : 24 } }],
    ].map(([l, sp]) => `<figure>${icon({ ...sp, size: 64 })}<figcaption>${l}</figcaption></figure>`).join('');
  };
  const t0 = performance.now();
  draw(0);
  if (b.animate) timer = setInterval(() => draw((performance.now() - t0) / 1000), 100);
}

// ---- Compare: frames × glyphs per class, to pick Oathwild's look -----------------------------------------------------
const CMP_ROWS = [
  ['gold', null, 'Gold studded'], ['filigree', null, 'Gold filigree'], ['thin', null, 'Thin gold'], ['thin', 'class', 'Thin, class colour'],
  ['hairline', null, 'Hairline gold'], ['hairline', 'class', 'Hairline, class colour'], ['none', null, 'None'], ['class', null, 'Class themed'],
  ['passive', null, 'Passive (buff look)'],
];
async function renderCompare() {
  view.innerHTML = '<p class="ikr-loading">Reading Oathwild\'s spells…</p>';
  let ow = null; try { ow = await loadOathwild(); } catch { ow = null; }
  if (state.tab !== 'compare') return;
  const c = state.cmp, size = Number(c.size) || 40;
  const classes = c.cls ? [c.cls] : kit.classes();
  // each class's four most-used glyphs in Oathwild (its emblem first)
  const picks = cls => {
    const th = kit.themeFor(cls), rows = ow ? ow.rows.filter(r => r.cls === cls) : [];
    const count = new Map(); for (const r of rows) count.set(r.pick.glyph, (count.get(r.pick.glyph) || 0) + 1);
    const ids = [th.glyph, ...[...count].sort((a, b) => b[1] - a[1]).map(x => x[0])];
    const out = []; for (const id of ids) if (!out.includes(id) && kit.glyph(id)) out.push(id);
    for (const id of ['sword-slash', 'fireball', 'holy-light', 'shield-bash']) if (out.length < 4 && !out.includes(id)) out.push(id);
    return out.slice(0, 4).map(id => ({ id, row: rows.find(r => r.pick.glyph === id) }));
  };
  view.innerHTML = `<section class="ikr-compare">
    <div class="ikr-filters">
      <label class="ikr-field"><span>Class</span><select name="cls"><option value="">Every class (${kit.classes().length})</option>${classOptions(c.cls)}</select></label>
      <div class="ikr-field"><span>Size</span>${seg('size', [[40, '40 px'], [64, '64 px']], size)}</div>
      <div class="ikr-field"><span>Shape</span>${shapeSeg()}</div>
    </div>
    <p class="ikr-lead">Each class shows its own most-used glyphs (from its Oathwild spells) in every frame. Tap any icon to open it in the Builder.</p>
    ${classes.map(cls => {
      const th = kit.themeFor(cls), gl = picks(cls);
      return `<article class="ikr-cmp"><h2><span class="ikr-swatch" style="--sw:${th.tint}"></span>${esc(th.name)} <small>themed frame: ${esc(frameName(th.frame))}</small></h2>
        <div class="ikr-cmpgrid" style="--n:${gl.length}">
          <span></span>${gl.map(x => `<span class="ikr-cmpcol">${esc(x.row?.row.name || kit.glyph(x.id).name)}</span>`).join('')}
          ${CMP_ROWS.map(([fr, col, label]) => `<span class="ikr-cmprow">${label}</span>${gl.map(x => {
            const base = x.row ? x.row.pick.spec : kit.iconFor({ name: kit.glyph(x.id).name, element: kit.glyph(x.id).element || 'physical' }, cls).spec;
            const sp = fr === 'passive' ? { ...base, glyph: x.id, cls, shape: state.shape, frame: 'hairline', frameColor: 'class', state: 'passive', size } : { ...base, glyph: x.id, cls, shape: state.shape, frame: fr, frameColor: col, size };
            return `<button type="button" class="ikr-cmpcell" data-open='${esc(JSON.stringify({ glyph: x.id, cls, frame: fr === 'passive' ? 'hairline' : fr, frameColor: fr === 'passive' ? 'class' : col || 'gold', glowFrom: x.row?.pick.element || kit.glyph(x.id).element || 'physical', ...(fr === 'passive' ? { pstate: 1 } : {}) }))}' aria-label="${esc(label)}">${icon(sp)}</button>`;
          }).join('')}`).join('')}
        </div></article>`;
    }).join('')}
  </section>`;
  const f = $('.ikr-filters', view);
  f.addEventListener('change', e => { if (e.target.name === 'cls') { c.cls = e.target.value; store.set('compare', c); renderCompare(); } });
  onSeg(f, 'size', v => { c.size = Number(v); store.set('compare', c); renderCompare(); });
  onSeg(f, 'shape', v => { state.shape = v; store.set('shape', v); renderCompare(); });
  view.addEventListener('click', e => {
    const b = e.target.closest('[data-open]'); if (!b) return;
    const o = JSON.parse(b.dataset.open);
    Object.assign(state.b, o, { custom: false, state: o.pstate ? 'passive' : 'ready', dispel: '', cd: 0, secs: 0, cast: -1, stacks: 0, dur: 0 });
    delete state.b.pstate;
    store.set('builder2', state.b); setTab('builder');
  });
}

// ---- Status: a mock action bar and buff bar, animated ----------------------------------------------------------------
async function renderStatus() {
  view.innerHTML = '<p class="ikr-loading">Reading Oathwild\'s spells…</p>';
  let ow = null; try { ow = await loadOathwild(); } catch { ow = null; }
  if (state.tab !== 'status') return;
  const cls = state.b.cls || 'warrior';
  const spells = (ow ? ow.rows.filter(r => r.cls === cls) : []).slice(0, 8);
  while (spells.length < 8) spells.push({ row: { name: kit.glyphs[spells.length].name }, pick: kit.iconFor({ name: kit.glyphs[spells.length].name, element: kit.glyphs[spells.length].element || 'physical' }, cls) });
  const buffs = [
    { name: 'Battle Shout', glyph: 'rally', el: 'physical', dur: 118, stacks: 0 },
    { name: 'Stone Skin', glyph: 'ward', el: 'nature', dur: 22, dispel: 'magic' },
    { name: 'Rage', glyph: 'taunt', el: 'fire', dur: 9, stacks: 3, max: 5, dispel: 'enrage' },
    { name: 'Venom', glyph: 'poison', el: 'poison', dur: 12, stacks: 2, max: 3, dispel: 'poison', debuff: true },
    { name: 'Hex', glyph: 'shadow-bolt', el: 'shadow', dur: 15, dispel: 'curse', debuff: true },
    { name: 'Rot', glyph: 'skull', el: 'shadow', dur: 40, dispel: 'disease', debuff: true },
  ];
  const fit = () => { const w = ($('.ikr-status', view)?.clientWidth || 328); return Math.max(28, Math.min(52, Math.floor((Math.min(w, 640) - 22 - 7 * 6) / 8))); };
  view.innerHTML = `<section class="ikr-status">
    <div class="ikr-bar"><p class="ikr-lead">A ${esc(kit.themeFor(cls).name)} action bar and a buff bar drawn by the kit, ticking live. Change the class or frame in the Builder.</p>
      <div class="ikr-field"><span>Frame</span>${seg('frame', FRAME_MAIN, FRAME_MAIN.some(f => f[0] === state.b.frame) ? state.b.frame : 'gold')}</div></div>
    <h2>Action bar <small>cooldowns with seconds · casting · channeling · toggled on · no mana · out of range · stacks · passive</small></h2>
    <div class="ikr-mockbar" id="mock-bar"></div>
    <div class="ikr-castline"><span id="cast-name"></span><i><b id="cast-fill"></b></i></div>
    <h2>Passives <small>never pressed: no frame, a soft faded edge — the class tree and the spellbook show them like this</small></h2>
    <div class="ikr-mockbuffs" id="mock-passives"></div>
    <h2>Buffs and debuffs <small>ring colour = what dispels it · stacks · time left under each</small></h2>
    <div class="ikr-mockbuffs" id="mock-buffs"></div>
    <h2>Legend</h2>
    <ul class="ikr-legend">${['magic', 'curse', 'poison', 'disease', 'enrage'].map(d => `<li><i style="--sw:${kit.data.themes.dispel[d]}"></i>${cap(d)}</li>`).join('')}</ul>
  </section>`;
  onSeg(view, 'frame', v => { state.b.frame = v; store.set('builder2', state.b); renderStatus(); });
  const bar = $('#mock-bar', view), buffEl = $('#mock-buffs', view), castName = $('#cast-name', view), castFill = $('#cast-fill', view);
  const frame = state.b.frame, frameColor = state.b.frameColor === 'class' ? 'class' : null;
  const base = r => ({ ...r.pick.spec, shape: state.shape, frame, frameColor, cls });
  $('#mock-passives', view).innerHTML = spells.slice(0, 6).map(r => `<span class="ikr-buff">${icon({ ...base(r), size: 44, state: 'passive' }, { label: r.row.name })}</span>`).join('');
  const t0 = performance.now();
  const draw = () => {
    const t = (performance.now() - t0) / 1000, size = fit();
    const cdA = 8 - (t % 8), cdB = 20 - (t % 20), cast = (t % 3) / 3;
    const slot = (i, extra) => icon({ ...base(spells[i]), size, ...extra }, { label: spells[i].row.name });
    bar.style.setProperty('--slot', size + 'px');
    bar.innerHTML = [
      slot(0, {}),
      slot(1, { mode: { cooldown: cdA / 8, seconds: cdA } }),
      slot(2, { mode: { cast, castStyle: 'bottom' } }),
      slot(3, { state: 'channeling' }),
      slot(4, { state: 'active' }),
      slot(5, { state: 'nomana', mode: { cooldown: cdB / 20, seconds: cdB } }),
      slot(6, { state: 'norange', mode: { stacks: 1 + Math.floor(t / 2) % 3, maxStacks: 3 } }),
      slot(7, { state: 'passive' }),
    ].map((h, i) => `<span class="ikr-slot"><kbd>${i + 1}</kbd>${h}</span>`).join('');
    castName.textContent = `${spells[2].row.name}  ${(cast * 3).toFixed(1)} / 3.0`;
    castFill.style.width = `${Math.round(cast * 100)}%`;
    const bs = Math.round(size * 0.8);
    buffEl.innerHTML = buffs.map(x => {
      const left = x.dur - (t % x.dur);
      const sp = { ...kit.iconFor({ name: x.name, element: x.el }, cls).spec, glyph: x.glyph, shape: state.shape, frame, frameColor, cls, size: bs, dispel: x.dispel || null, mode: { stacks: x.stacks ? Math.min(x.max || 9, 1 + Math.floor(t / 2) % ((x.max || 3) + 1)) : 0, maxStacks: x.max || 0, duration: left } };
      return `<span class="ikr-buff${x.debuff ? ' is-debuff' : ''}">${icon(sp, { label: x.name })}</span>`;
    }).join('');
  };
  draw();
  timer = setInterval(draw, 100);
}

// ---- Items: every Oathwild item base x rarity, the item states, and a mock bag at phone size -------------------------
const RARITIES = ['normal', 'magic', 'rare', 'legendary', 'unique', 'set'];
const ITEM_STATE_NOTE = { equipped: 'worn now: green tick', broken: 'worn out: red wash, greyed', cannotwear: 'cannot wear it: red wash + X', new: 'just picked up: a glint now and then' };
const SLOT_ORDER = ['weapon', 'offhand', 'head', 'chest', 'legs', 'hands', 'feet', 'ring', 'necklace', 'quest', 'consumable', 'goods'];
function renderItems() {
  const it = state.it, size = Number(it.size) || 48;
  const rows = [...kit.items].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
  const painted = kit.items.filter(r => r.file).length;
  const itemIcon = (row, extra = {}, o = {}) => icon({ ...kit.itemIconFor({ baseKey: row.base, slot: row.slot, subtype: row.subtype, ...extra.item }, extra.opts).spec, size, ...extra.spec }, { label: row.name, ...o });
  // a bag: 20 items with mixed rarity, a couple of stacks and states (fixed picks, so the shot is the same every time)
  const bag = Array.from({ length: 20 }, (_, i) => {
    const row = rows[(i * 7 + 3) % rows.length], rar = RARITIES[(i * 5) % 6];
    return { row, item: { rarity: rar, quality: ['low', 'medium', 'high', 'elite', 'exotic'][i % 5], count: row.slot === 'consumable' ? 5 : 0 }, opts: { isNew: i === 2, broken: i === 9, cannotWear: i === 13, equipped: i === 0 || i === 5 } };
  });
  view.innerHTML = `<section class="ikr-items">
    <div class="ikr-bar"><p class="ikr-lead">Items get their own frame: square for every item (rings and necklaces too), silver tinted by rarity, a dark plate that is the same for every class, the item's picture, a quality gem from High up, and a stack count. ${painted} of ${kit.items.length} item pictures are Codex paintings; the rest show the old item pictures (Oathwild's line drawings and the drawn item art) until theirs are imported.</p>
      <div class="ikr-field"><span>Size</span>${seg('size', [[40, '40 px'], [48, '48 px'], [64, '64 px']], size)}</div></div>
    <h2>Rarities <small>the same Sword in each</small></h2>
    <div class="ikr-sizes">${RARITIES.map(r => `<figure>${itemIcon(rows.find(x => x.base === 'sword') || rows[0], { item: { rarity: r } })}<figcaption><b class="ikr-rar" style="--sw:${kit.data.themes.rarity[r]}">${cap(r)}</b></figcaption></figure>`).join('')}</div>
    <h2>States, gem and count</h2>
    <div class="ikr-sizes ikr-states">${[...ITEM_STATES.map(st => [cap(st === 'cannotwear' ? 'cannot wear' : st), ITEM_STATE_NOTE[st], { opts: { equipped: st === 'equipped', broken: st === 'broken', cannotWear: st === 'cannotwear', isNew: st === 'new' }, item: { rarity: 'magic' } }]),
      ...['high', 'elite', 'exotic'].map(q => [`${cap(q)} quality`, 'corner gem', { item: { rarity: 'rare', quality: q } }]),
      ['Stack of 12', 'count bottom right', { item: { rarity: 'normal', count: 12 } }]].map(([l, n, ex]) => `<figure><div class="ikr-cross">${itemIcon(ex.item.count ? rows.find(x => x.base === 'potion') || rows[0] : rows.find(x => x.base === 'longsword') || rows[0], ex)}</div><figcaption><b>${esc(l)}</b>${esc(n)}</figcaption></figure>`).join('')}</div>
    <h2>A bag on a phone <small>360 px wide, five to a row</small></h2>
    <div class="ikr-phonebag"><div class="ikr-bagtop"><b>Bag</b><small>20 / 30</small></div><div class="ikr-baggrid">${bag.map(b => `<span class="ikr-bagcell">${icon({ ...kit.itemIconFor({ baseKey: b.row.base, slot: b.row.slot, subtype: b.row.subtype, ...b.item }, b.opts).spec, size: 56 }, { label: b.row.name })}</span>`).join('')}</div></div>
    <h2>Every Oathwild item <small>${rows.length} bases × ${RARITIES.length} rarities · a gold left edge = still the old picture</small></h2>
    <div class="ikr-itemgrid" style="--n:${RARITIES.length}">${rows.map(r => `<div class="ikr-itemrow${r.file ? '' : ' is-fallback'}"><span class="ikr-itemname"><b>${esc(r.name)}</b><small>${esc(cap(r.slot || ''))}${r.subtype && r.subtype !== r.slot ? ` · ${esc(cap(r.subtype))}` : ''}</small></span>${RARITIES.map(rr => itemIcon(r, { item: { rarity: rr } })).join('')}</div>`).join('')}</div>
  </section>`;
  onSeg(view, 'size', v => { it.size = Number(v); store.set('items', it); renderItems(); });
}

// ---- Class sheet ---------------------------------------------------------------------------------------------------
// Owner 2026-11-27: "The Class Sheet … shows all spells in each class, it isn't filtered properly. Also they show as the
// same preview settings from the Builder section but I would expect the Class Sheet tab to show the in-game version.
// Maybe a switch to toggle?" Each class now shows ITS OWN spells (Oathwild's class trees, level order); Look: In game
// (exactly what Oathwild draws: its icons.js spellIcon) or Builder (the Builder's frame, colour and shape). "Every
// glyph" keeps the old colour check: all spell glyphs (no item pictures) in the class's colours.
async function renderClasses() {
  const o = state.cs, save = () => store.set('classSheet', o);
  view.innerHTML = '<p class="ikr-loading">Reading Oathwild\'s spells…</p>';
  let ow = null; try { ow = await loadOathwild(); } catch { ow = null; }
  if (state.tab !== 'classes') return;
  const builderLook = r => icon({ ...r.pick.spec, shape: state.shape, frame: state.b.frame, frameColor: state.b.frameColor === 'class' ? 'class' : null, size: 48 }, { label: r.row.name });
  const gameLook = r => ow.spellIcon(r.id, 48, { cls: r.cls });
  const spellGlyphs = kit.glyphs.filter(g => !String(g.id).startsWith('item-'));
  const classes = o.show === 'spells' && ow ? Object.keys(ow.classes) : kit.classes();
  const body = classes.map(c => {
    const th = kit.themeFor(c);
    if (o.show === 'spells' && ow) {
      const rows = ow.rows.filter(r => r.cls === c).sort((a, b) => (a.level || 0) - (b.level || 0));
      return `<article class="ikr-class"><header><span class="ikr-swatch" style="--sw:${th.tint}"></span><h2>${esc(ow.classes[c].name)}</h2><small>${rows.length} spells</small></header>
        <div class="ikr-strip">${rows.map(r => `<figure>${o.look === 'game' ? gameLook(r) : builderLook(r)}<figcaption>${esc(r.row.name)}<br><small>level ${r.level}</small></figcaption></figure>`).join('') || '<p class="ikr-empty">No spells in this class yet.</p>'}</div></article>`;
    }
    return `<article class="ikr-class"><header><span class="ikr-swatch" style="--sw:${th.tint}"></span><h2>${esc(th.name)}</h2><small>emblem: ${esc(kit.glyph(th.glyph)?.name || th.glyph)}</small></header>
      <div class="ikr-strip">${spellGlyphs.map(g => {
        const el = g.element ? kit.themeFor(g.element) : null;
        const look = o.look === 'game' ? { shape: 'circle', frame: 'hairline', frameColor: 'class' } : { shape: state.shape, frame: state.b.frame, frameColor: state.b.frameColor === 'class' ? 'class' : null };
        return `<figure>${icon({ ...look, glyph: g.id, tint: th.tint, strength: th.strength, glow: kit.data.layers.elementGlow[g.element] || 'soft', glowColor: el ? el.glow : th.glow, glyphTint: th.glow, cls: c, size: 48 }, { label: g.name })}<figcaption>${esc(g.name)}</figcaption></figure>`;
      }).join('')}</div></article>`;
  }).join('');
  const lead = o.show === 'spells'
    ? (ow ? 'Each class with its own spells from its Oathwild class tree, in level order.' : 'Could not read Oathwild\'s classes here — showing every glyph.')
    : 'Every spell glyph in each class\'s colours: the background takes the class tint, the glow and tintable glyphs take the glyph\'s element (or the class glow when it has none).';
  view.innerHTML = `<section class="ikr-sheet">
    <div class="ikr-filters">
      <div class="ikr-field"><span>Show</span>${seg('show', [['spells', 'Its spells'], ['glyphs', 'Every glyph']], o.show)}</div>
      <div class="ikr-field"><span>Look</span>${seg('look', [['game', 'In game (Oathwild)'], ['builder', 'Builder settings']], o.look)}</div>
      ${o.look === 'builder' ? `<div class="ikr-field"><span>Shape</span>${shapeSeg()}</div>` : ''}
    </div>
    <p class="ikr-lead">${lead}${o.look === 'game' ? ' Drawn exactly as the game draws them: a hairline ring in the class colour.' : ` Drawn with the Builder's frame (${esc(frameName(state.b.frame))}) and shape.`}</p>
    ${body}</section>`;
  onSeg(view, 'show', v => { o.show = v; save(); renderClasses(); });
  onSeg(view, 'look', v => { o.look = v; save(); renderClasses(); });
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
    </div>
    <div class="ikr-tally">${Object.entries(MATCH).map(([k, m]) => `<span class="ikr-chip m-${k}"><b>${counts[k] || 0}</b> ${m.label}<small>${m.note}</small></span>`).join('')}<span class="ikr-chip"><b>${total}</b> spells</span></div>
    <p class="ikr-lead">Each row: the icon Oathwild draws in game (the kit, hairline ring in the class colour), then the old picture it replaced. A gold left edge marks a fallback glyph pick.</p>
    ${list.length ? '' : '<p class="ikr-empty">No spells match.</p>'}
    ${[...groups].map(([cls, rows]) => `<article class="ikr-owclass"><h2><span class="ikr-swatch" style="--sw:${kit.themeFor(cls).tint}"></span>${esc(ow.classes[cls].name)} <small>${rows.length} spells</small></h2>
      <div class="ikr-owhead" aria-hidden="true"><span>In game</span><span>Before</span><span>Spell</span></div>
      ${rows.map(r => `<div class="ikr-owrow${r.pick.fallback ? ' is-fallback' : ''}">
        <span class="ikr-new">${ow.spellIcon(r.id, 44, { cls: r.cls })}</span>
        <span class="ikr-cur">${r.old}</span>
        <span class="ikr-owtxt"><b>${esc(r.row.name)}</b><small>${esc(cap(r.pick.element))} · ${esc(kit.data.glyphs.mechanics[r.pick.mechanic] || r.pick.mechanic)} · level ${r.level}</small>
          <small class="ikr-why"><i class="ikr-chip m-${r.pick.match}">${MATCH[r.pick.match].label}</i> ${esc(kit.glyph(r.pick.glyph).name)} — ${esc(r.pick.why)}</small></span>
      </div>`).join('')}</article>`).join('')}
  </section>`;
  const f = $('.ikr-filters', view);
  f.addEventListener('change', e => { if (e.target.name === 'cls') { o.cls = e.target.value; renderOathwild(); } });
  f.addEventListener('input', e => { if (e.target.name === 'q') { o.q = e.target.value; clearTimeout(renderOathwild.t); renderOathwild.t = setTimeout(() => { renderOathwild().then(() => { const s = $('input[name=q]', view); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }); }, 200); } });
  onSeg(f, 'only', v => { o.only = v === 'true'; renderOathwild(); });
}

// ---- Ability pictures (tools overhaul T5) ------------------------------------------------------------------------------
// The kit's current look: one painted picture per ability (data/abilities.json, no frame or ring — owner 2026-12-04),
// by family with search, and a HOTBAR PREVIEW over a picture from a real game (Oathwild's region pictures) to judge
// icons where a player meets them: tap a slot, then tap pictures to fill it; a cooldown sweeps over one slot.
const AB = kit.data.abilities || null;
let abData = null;
const loadAbilities = () => abData ??= (AB ? Promise.resolve(AB) : fetch(new URL('../data/abilities.json', import.meta.url)).then(r => r.json()));
const abUrl = f => new URL('../' + f, import.meta.url).href;
async function renderAbilities() {
  const data = await loadAbilities();
  if (state.tab !== 'abilities') return;
  const a = state.ab, fam = data.families;
  const byId = new Map(data.icons.map(i => [i.id, i]));
  a.bar = fillHotbar(a.bar, data.icons);
  const save = () => store.set('abilities', { fam: a.fam, backdrop: a.backdrop, size: a.size, slot: a.slot, bar: a.bar });
  const groups = abilityGroups(data, { q: a.q, family: a.fam });
  const shown = groups.reduce((n, g) => n + g.icons.length, 0);
  const bd = BACKDROPS.find(b => b.id === a.backdrop) || BACKDROPS[0];
  const repeats = new Set(a.bar.filter((id, i) => id && a.bar.indexOf(id) !== i));
  view.innerHTML = `<section class="ikr-ab">
    <div class="ikr-hb" style="--hb:${a.size}px">
      <img class="ikr-hb-bg" src="${esc(new URL(bd.file, import.meta.url).href)}" alt="" decoding="async">
      <div class="ikr-hb-shade"></div>
      <p class="ikr-hb-cap">${esc(bd.name)} · tap a slot, then tap pictures below to fill it</p>
      <div class="ikr-hb-bar" role="group" aria-label="Hotbar preview">
        ${a.bar.map((id, i) => { const ic = byId.get(id); return `<button type="button" class="ikr-hb-slot${i === a.slot ? ' is-on' : ''}${repeats.has(id) ? ' is-repeat' : ''}${i === 2 ? ' is-cd' : ''}" data-slot="${i}" aria-label="Slot ${(i + 1) % 10}: ${esc(ic?.name || 'empty')}">
          ${ic ? `<img src="${esc(abUrl(ic.file))}" alt="" decoding="async">` : ''}<kbd>${(i + 1) % 10}</kbd>${i === 2 ? '<i class="ikr-hb-sweep"></i><b class="ikr-hb-secs">4</b>' : ''}</button>`; }).join('')}
      </div>
    </div>
    <div class="ikr-filters ikr-ab-filters">
      <div class="ikr-field"><span>Backdrop</span>${seg('backdrop', BACKDROPS.map(b => [b.id, b.short]), a.backdrop)}</div>
      <div class="ikr-field"><span>Slot size</span>${seg('size', [[40, 'Small'], [52, 'Game'], [64, 'Large']], a.size)}</div>
      <div class="ikr-field"><span>Hotbar</span><div class="ikr-seg"><button type="button" data-ab="shuffle">Fill with others</button><button type="button" data-ab="clear">Empty it</button></div></div>
      <label class="ikr-field ikr-grow"><span>Search</span><input type="search" name="q" value="${esc(a.q)}" placeholder="Name or tag: fire, heal, bow…" autocomplete="off"></label>
      <div class="ikr-field ikr-ab-fams"><span>Family</span><div class="ikr-seg ikr-seg-wrap" data-seg="fam"><button type="button" data-v="" class="${a.fam ? '' : 'is-on'}">All ${data.icons.length}</button>${Object.entries(fam).map(([k, f]) => `<button type="button" data-v="${k}" class="${a.fam === k ? 'is-on' : ''}" style="--fam:${f.ring}">${esc(f.name)}</button>`).join('')}</div></div>
    </div>
    <p class="ikr-lead">${shown} painted pictures${a.q || a.fam ? ' match' : ''} — one per ability, named for what it does so any game can use it. ${repeats.size ? `<b class="ikr-warn">${repeats.size} picture${repeats.size > 1 ? 's' : ''} twice on the bar.</b>` : ''}</p>
    ${shown ? '' : '<p class="ikr-empty">No pictures match.</p>'}
    ${groups.map(g => `<article class="ikr-abfam"><h2><span class="ikr-swatch" style="--sw:${g.ring}"></span>${esc(g.name)} <small>${g.icons.length}</small></h2>
      <div class="ikr-abgrid">${g.icons.map(i => `<button type="button" class="ikr-abcell${a.bar.includes(i.id) ? ' is-on' : ''}" data-ab-id="${esc(i.id)}"><img src="${esc(abUrl(i.file))}" alt="" loading="lazy" decoding="async"><b>${esc(i.name)}</b><small>${esc(i.tags.slice(0, 3).join(' · '))}</small></button>`).join('')}</div></article>`).join('')}
  </section>`;
  const sec = $('.ikr-ab', view);
  sec.addEventListener('click', e => {
    const slot = e.target.closest('[data-slot]');
    if (slot) { a.slot = +slot.dataset.slot; save(); renderAbilities(); return; }
    const cell = e.target.closest('[data-ab-id]');
    if (cell) { a.bar[a.slot] = cell.dataset.abId; a.slot = (a.slot + 1) % HOTBAR_SLOTS; save(); const y = scrollY; renderAbilities().then(() => window.scrollTo(0, y)); return; }
    const act = e.target.closest('[data-ab]');
    if (act) { a.bar = act.dataset.ab === 'clear' ? Array(HOTBAR_SLOTS).fill('') : fillHotbar(null, data.icons, Math.floor(Math.random() * 1e6)); a.slot = 0; save(); renderAbilities(); }
  });
  onSeg(sec, 'backdrop', v => { a.backdrop = v; save(); renderAbilities(); });
  onSeg(sec, 'size', v => { a.size = +v; save(); renderAbilities(); });
  onSeg(sec, 'fam', v => { a.fam = v; save(); renderAbilities(); });
  sec.addEventListener('input', e => { if (e.target.name === 'q') { a.q = e.target.value; clearTimeout(renderAbilities.t); renderAbilities.t = setTimeout(() => { renderAbilities().then(() => { const s = $('input[name=q]', view); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }); }, 200); } });
  // one cooldown on slot 3 sweeps round and counts down (the one animation loop, stopped on a tab change)
  let t = 0; timer = setInterval(() => { t = (t + 0.1) % 4; const s = $('.ikr-hb-slot.is-cd', view); if (!s) return; s.style.setProperty('--cd', String(1 - t / 4)); $('.ikr-hb-secs', s).textContent = Math.ceil(4 - t); }, 100);
}

// ---- Coverage (Codex backlog row "Icon Kit", 2026-12-01) -----------------------------------------------------------
// For one game: every spell, passive, item, move and button it draws, read from its OWN data by an adapter
// (js/coverage/<game>.js, listed in data/coverage-games.json), sorted into authored art / legacy glyph / generic
// fallback / missing, and the pictures that repeat on one hotbar. Read-only: nothing here writes to a game.
const COV_ORDER = ['authored', 'legacy', 'generic', 'missing'];
const COV_SHOW = [['', 'Everything'], ['generic', 'Generic'], ['legacy', 'Legacy'], ['missing', 'Missing'], ['authored', 'Authored'], ['repeat', 'Repeats']];
const COV_LIMIT = 240;
const covCache = new Map();
let gamesP = null;
const loadGames = () => gamesP ??= fetch(new URL('../data/coverage-games.json', import.meta.url)).then(r => r.json()).then(d => d.games);
const fetchOk = (u, how) => fetch(u).then(r => { if (!r.ok) throw new Error(`${u} ${r.status}`); return r[how](); });
function loadCoverage(game) {
  if (!covCache.has(game.id)) {
    covCache.set(game.id, collectGame(game, {
      kit, root: new URL('../../', import.meta.url), base: new URL('../', import.meta.url),
      readJson: u => fetchOk(u, 'json'), readText: u => fetchOk(u, 'text'), importModule: u => import(u),
    }).catch(err => { covCache.delete(game.id); throw err; }));
  }
  return covCache.get(game.id);
}
const covPic = (e, size) => { try { return e.draw ? e.draw(size) : '<span class="ikr-hole"></span>'; } catch { return '<span class="ikr-hole"></span>'; } };
/** one stacked bar per kind of thing: authored / legacy / generic / missing, with the numbers written out */
function covStack(row) {
  const t = COV_ORDER.reduce((a, s) => a + (row[s] || 0), 0);
  const words = COV_ORDER.filter(s => row[s]).map(s => `${row[s]} ${SOURCES[s].label.split(' ')[0].toLowerCase()}`).join(' · ');
  return `<span class="ikr-stack" role="img" aria-label="${esc(words)} of ${t}">${COV_ORDER.map(s => row[s] ? `<i class="c-${s}" style="flex:${row[s]}"></i>` : '').join('')}</span><small>${esc(words)} of ${t}</small>`;
}
async function renderCoverage() {
  const c = state.cov;
  view.innerHTML = '<p class="ikr-loading">Reading the game\'s data…</p>';
  let games, res;
  try {
    games = await loadGames();
    const game = games.find(g => g.id === c.game && g.adapter) || games.find(g => g.adapter);
    c.game = game.id;
    res = await loadCoverage(game);
  } catch (err) { if (state.tab === 'coverage') view.innerHTML = `<p class="ikr-err">Could not read this game's icons (${esc(err.message)}).</p>`; return; }
  if (state.tab !== 'coverage') return;
  const { entries, bars, stats, notes, problems, game } = res;
  const barName = b => bars[b]?.name || b;
  const flagged = e => (e.bars || []).some(b => stats.flagged.has(`${b}|${e.id}`) && (!c.bar || b === c.bar));
  const groupsHere = Object.keys(GROUPS).filter(g => stats.byGroup[g]);
  if (c.group && !groupsHere.includes(c.group)) c.group = '';
  if (c.bar && !bars[c.bar]) c.bar = '';
  const q = c.q.trim().toLowerCase();
  const seen = new Set();
  const list = entries.filter(e => {
    if (c.group && e.group !== c.group) return false;
    if (c.bar && !(e.bars || []).includes(c.bar)) return false;
    if (c.show === 'repeat' ? !flagged(e) : c.show && e.source !== c.show) return false;
    if (q && !`${e.name} ${e.id} ${e.sub || ''} ${e.why || ''}`.toLowerCase().includes(q)) return false;
    const k = `${e.group}|${e.id}`; if (seen.has(k)) return false; seen.add(k);
    return true;
  });
  const byId = new Map(entries.map(e => [e.id, e]));
  const reps = stats.repeats.filter(r => !c.bar || r.bar === c.bar);
  const groups = new Map(); for (const e of list) { if (!groups.has(e.group)) groups.set(e.group, []); groups.get(e.group).push(e); }
  let shown = 0;
  const filtered = c.show || c.group || c.bar || q;
  view.innerHTML = `<section class="ikr-cov">
    <div class="ikr-filters ikr-covf">
      <label class="ikr-field"><span>Game</span><select name="game">${games.map(g => `<option value="${esc(g.id)}" ${g.id === game.id ? 'selected' : ''} ${g.adapter ? '' : 'disabled'}>${esc(g.name)}${g.adapter ? '' : ' (not built yet)'}</option>`).join('')}</select></label>
      <label class="ikr-field"><span>Hotbar</span><select name="bar"><option value="">Every bar and screen</option>${Object.entries(bars).map(([k, b]) => `<option value="${esc(k)}" ${k === c.bar ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
      <label class="ikr-field ikr-grow"><span>Search</span><input type="search" name="q" value="${esc(c.q)}" placeholder="Name, class or glyph" autocomplete="off"></label>
      <div class="ikr-field"><span>Kind</span>${seg('group', [['', 'All'], ...groupsHere.map(g => [g, GROUPS[g]])], c.group)}</div>
      <div class="ikr-field ikr-covshow"><span>Show</span>${seg('show', COV_SHOW, c.show)}</div>
    </div>
    <p class="ikr-lead ikr-covnote">${esc(game.note || '')} Read from ${esc(game.name)}'s own files: ${res.sources.map(s => `<code>${esc(s)}</code>`).join(', ')}.${notes.map(n => ` ${esc(n)}`).join('')}</p>
    ${problems.length ? `<p class="ikr-err">The adapter returned ${problems.length} bad row(s): ${esc(problems.slice(0, 3).join('; '))}</p>` : ''}
    <div class="ikr-covtiles">${COV_ORDER.map(s => `<button type="button" class="ikr-covtile c-${s}${c.show === s ? ' is-on' : ''}" data-show="${s}"><b>${stats.bySource[s] || 0}</b><span>${SOURCES[s].label}</span><small>${pct(stats.bySource[s] || 0, stats.total)} · ${SOURCES[s].note}</small></button>`).join('')}
      <button type="button" class="ikr-covtile c-repeat${c.show === 'repeat' ? ' is-on' : ''}" data-show="repeat"><b>${stats.genericRepeats.length}</b><span>Generic repeats</span><small>${stats.repeats.length} pictures shown twice on one bar in all</small></button></div>
    <div class="ikr-covgroups">${groupsHere.map(g => `<div class="ikr-covgroup"><b>${GROUPS[g]}</b>${covStack(stats.byGroup[g])}</div>`).join('')}</div>
    <h2>Repeated on a hotbar <small>${reps.length ? `${reps.filter(r => r.generic).length} with a generic picture (fix these first), ${reps.filter(r => !r.generic).length} sharing a made-for-it picture` : 'none: every button on each bar has its own picture'}</small></h2>
    ${reps.length ? `<div class="ikr-reps">${reps.slice(0, 60).map(r => { const first = byId.get(r.ids[0]); return `<div class="ikr-rep${r.generic ? ' is-generic' : ''}"><span class="ikr-reppic">${first ? covPic(first, 40) : ''}</span><span class="ikr-owtxt"><b>${esc(r.names.join(' · '))}</b><small>${esc(barName(r.bar))} · ${r.generic ? 'generic picture' : 'same picture'}</small></span></div>`; }).join('')}</div>${reps.length > 60 ? `<p class="ikr-note">… and ${reps.length - 60} more (pick a bar to see them).</p>` : ''}` : ''}
    <h2>${list.length} ${list.length === 1 ? 'thing' : 'things'} <small>${filtered ? 'matching the filters' : 'everything the game draws'}${list.length > COV_LIMIT ? ` · the first ${COV_LIMIT} shown, narrow the filters for the rest` : ''}</small></h2>
    ${list.length ? '' : '<p class="ikr-empty">Nothing matches.</p>'}
    ${[...groups].map(([g, rows]) => {
      if (shown >= COV_LIMIT) return '';
      const part = rows.slice(0, COV_LIMIT - shown); shown += part.length;
      return `<article class="ikr-covlist"><h3>${GROUPS[g]} <small>${rows.length}</small></h3>${part.map(e => `<div class="ikr-covrow c-${e.source}${flagged(e) ? ' is-rep' : ''}"><span class="ikr-covpic">${covPic(e, 44)}</span><span class="ikr-owtxt"><b>${esc(e.name)}</b>${e.sub ? `<small>${esc(e.sub)}</small>` : ''}<small class="ikr-why"><i class="ikr-chip c-${e.source}">${SOURCES[e.source].label}</i>${flagged(e) ? '<i class="ikr-chip c-repeat">Repeated on a bar</i>' : ''} ${esc(e.why || '')}</small></span></div>`).join('')}</article>`;
    }).join('')}
  </section>`;
  const f = $('.ikr-covf', view);
  const save = () => store.set('coverage', { game: c.game, group: c.group, show: c.show, bar: c.bar });
  f.addEventListener('change', e => {
    if (e.target.name === 'game') { c.game = e.target.value; c.bar = ''; } else if (e.target.name === 'bar') c.bar = e.target.value; else return;
    save(); renderCoverage();
  });
  f.addEventListener('input', e => {
    if (e.target.name !== 'q') return;
    c.q = e.target.value; clearTimeout(renderCoverage.t);
    renderCoverage.t = setTimeout(() => renderCoverage().then(() => { const s = $('input[name=q]', view); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }), 200);
  });
  onSeg(f, 'group', v => { c.group = v; save(); renderCoverage(); });
  onSeg(f, 'show', v => { c.show = v; save(); renderCoverage(); });
  view.querySelector('.ikr-covtiles').addEventListener('click', e => { const b = e.target.closest('[data-show]'); if (!b) return; c.show = c.show === b.dataset.show ? '' : b.dataset.show; save(); renderCoverage(); });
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
      <div class="ikr-field"><span>Look</span>${seg('look', [['both', 'Old + new border'], ['kit', 'New border'], ['old', 'Old']], l.look)}</div>
      <div class="ikr-field"><span>Border</span>${seg('frame', kit.frames().filter(f => !f.cls).map(f => [f.id, f.name]), l.frame)}</div>
    </div>
    <p class="ikr-lead">${list.length} icons${list.length > LIMIT ? ` — showing the first ${LIMIT}; search to narrow` : ''}. The spell catalogue is the old SVG library (icons/); motifs are what Oathwild shows for a spell the catalogue lacks; button icons and item pictures are Codex-drawn SVG. <b>New border</b>: the same picture lifted off its old backdrop and drawn by the kit — its class's stone, its element's glow, the kit's frame (owner 2026-11-28; <code>kit.legacyIcon(id, { set })</code>, made by <code>tools/import-legacy.mjs</code>). Items always take the square item frame.</p>
    <div class="ikr-libgrid${l.look === 'both' ? ' is-both' : ''}">${list.slice(0, LIMIT).map(i => `<figure class="ikr-libcard"><div class="ikr-libpics">${l.look !== 'kit' || !retro(i) ? `<div class="ikr-libpic">${i.svg() || ''}</div>` : ''}${l.look !== 'old' && retro(i) ? `<div class="ikr-libpic ikr-libnew">${retro(i)}</div>` : ''}</div><figcaption><b>${esc(i.name)}</b><small>${esc(i.sub)}</small><code>${esc(i.id)}</code></figcaption></figure>`).join('')}</div>
  </section>`;
  const f = $('.ikr-filters', view);
  f.addEventListener('input', e => { if (e.target.name === 'q') { l.q = e.target.value; clearTimeout(renderLibrary.t); renderLibrary.t = setTimeout(() => renderLibrary().then(() => { const s = $('input[name=q]', view); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }), 200); } });
  onSeg(f, 'set', v => { l.set = v; renderLibrary(); });
  onSeg(f, 'look', v => { l.look = v; renderLibrary(); });
  onSeg(f, 'frame', v => { l.frame = v; renderLibrary(); });
}
/** An old icon in the kit's look (null for the motifs: Oathwild's fallback medallions are not a set to keep). */
function retro(i) {
  if (i.set === 'motifs') return null;
  const spec = kit.legacyIcon(i.id, { set: i.set, ...(i.set === 'items' ? {} : { frame: state.lib.frame }) });
  return spec ? icon({ ...spec, size: 56 }) : null;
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
