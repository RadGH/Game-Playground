// Tabard page — Banners tab (the editor) and Factions tab (soldiers of six factions in the same armour set).
// Banners round, checklist item 6 (2026-12-03). The banner lives in the traveller's saved look (js/preset.js v2), so the
// dressing room, the games and this editor all show the same one. Every change is live on the 3D character AND on the
// flat preview; Undo / Redo keep the last 60 steps.
import * as THREE from 'three';
import { createTabard, isBrandable, BANNER_SLOTS, CLIP_NAMES } from './tabard.js';
import {
  PALETTE, DIVISIONS, CHARGES, BANNER_SHAPES, CHARGE_KINDS, MAX_LAYERS, isOrdinary, normalizeBanner, encodeBanner, generateBanner,
  randomBanner, paintBanner, paintCharge, DEFAULT_BANNER,
} from './banner.js';
import { resolvePreset, migratePreset } from './preset.js';
import { factionSoldier } from './heraldry.js';
import { fmt } from '../../../shared/format.js';

const SLOT_LABEL = { offhand: 'Shield', back: 'Cape', tabard: 'Tabard', chest: 'Chest crest' };
const TRY_ON = { offhand: 'shield_heater', back: 'cape_split_kestrel' };   // put on when the look has nothing to show a banner on
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const clone = b => JSON.parse(JSON.stringify(b));

/** Small canvas helper: a banner drawn in a heater shape (thumbnails, previews). */
function bannerCanvas(b, w, h, shape = 'heater', shade = true) {
  const c = el('canvas'); const dpr = Math.min(2, window.devicePixelRatio || 1); c.width = w * dpr; c.height = h * dpr;
  c.style.width = `${w}px`; c.style.height = `${h}px`;   // dynamic size: inline on purpose
  const g = c.getContext('2d'); g.scale(dpr, dpr); paintBanner(g, b, { w, h, shape, shade }); return c;
}

export function bannerPage(ctx) {
  const { D, view, T, $, chip, chipsInto, clearStage, loading } = ctx;
  let FACTIONS = null;
  const loadFactions = async () => (FACTIONS ||= await fetch(new URL('../data/factions.json', import.meta.url)).then(r => r.json()));

  // ================================================================ the editor
  const ed = { banner: null, sel: 0, undo: [], redo: [], actor: null, view: 'shield', chargeKind: null, colorFor: 0 };
  function save() {
    const a = ed.actor; if (!a) return;
    ctx.keepLookFrom(a);                                  // the look (gear, banner, where it shows) — same store as the dressing room
  }
  function commit(b, { push = true, live = false } = {}) {
    const nb = normalizeBanner(b); if (!nb) return;
    if (push && ed.banner && encodeBanner(ed.banner) !== encodeBanner(nb)) { ed.undo.push(encodeBanner(ed.banner)); if (ed.undo.length > 60) ed.undo.shift(); ed.redo = []; }
    if (nb.layers[ed.sel]?.charge !== ed.banner?.layers[ed.sel]?.charge && !push) ed.chargeKind = null;   // undo / a new banner: the charge list follows the layer
    ed.banner = nb; ed.sel = Math.min(ed.sel, Math.max(0, nb.layers.length - 1));
    ed.actor?.setBanner(nb);
    drawFlat();
    if (!live) { drawEditor(); save(); }
    T.banner = nb; T.bannerCode = encodeBanner(nb);
  }
  const edit = fn => { const b = clone(ed.banner); fn(b); commit(b); };
  /** A new design (randomise, make one, a faction) keeps the shape the traveller picked. */
  const keepShape = b => (ed.banner?.shape ? { ...normalizeBanner(b), shape: ed.banner.shape } : b);
  /** A slider handler: live while dragging (no undo step), one undo step for the whole drag when it is let go. */
  const slide = mutate => (v, live) => {
    const x = clone(ed.banner); mutate(x, v);
    if (live) { ed.dragFrom ??= encodeBanner(ed.banner); commit(x, { push: false, live: true }); return; }
    const before = ed.dragFrom ?? encodeBanner(ed.banner); ed.dragFrom = null;
    if (before !== encodeBanner(x)) { ed.undo.push(before); if (ed.undo.length > 60) ed.undo.shift(); ed.redo = []; }
    commit(x, { push: false });
  };

  async function showBanner() {
    clearStage(); loading(true, 'Dressing your traveller…');
    await loadFactions();
    const p = ctx.getPreset() || migratePreset(null, D);
    ed.banner = normalizeBanner(p.banner) || normalizeBanner(DEFAULT_BANNER);
    const r = resolvePreset(p, { data: D });
    const items = r.items.slice();
    if (!items.some(id => isBrandable(D, id))) {          // nothing to show it on: put on a shield and a cape
      for (const [slot, id] of Object.entries(TRY_ON)) if (!items.some(x => D.items.items[x]?.slot === slot)) items.push(id);
    }
    const a = await createTabard({ body: r.body, items, look: r.look, banner: ed.banner, bannerOn: r.bannerOn, clip: 'idle', calm: 0.6 });
    view.scene.add(a.group); T.actors = [a]; ed.actor = a;
    ctx.setTick(dt => { if (ed.view === 'turn') a.group.rotation.y += dt * 0.5; });
    aim(); loading(false); drawEditor(); drawFlat(); save();
    T.banner = ed.banner; T.bannerCode = encodeBanner(ed.banner);
  }
  function aim() {
    const a = ed.actor; if (!a) return;
    const yaw = { front: 0, back: Math.PI, shield: -0.9, turn: null }[ed.view];
    if (yaw !== null) a.group.rotation.y = yaw;
    view.controls.target.set(0, 1.05, 0); view.camera.position.set(0, 1.35, 3.1); view.controls.update();
  }

  // ---- flat preview: the banner on a heater shield and as a hanging banner
  function drawFlat() {
    const c = $('#b-flat'); if (!c || !ed.banner) return;
    const W = 300, H = 190, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== W * dpr) { c.width = W * dpr; c.height = H * dpr; }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    paintBanner(g, ed.banner, { x: 14, y: 12, w: 136, h: 164, shape: 'heater', shade: true });
    g.fillStyle = '#6b5a3a'; g.fillRect(170, 8, 118, 6);                                   // the pole of the hanging banner
    paintBanner(g, ed.banner, { x: 180, y: 14, w: 98, h: 168, shape: ed.banner.shape || 'pennon', shade: true });   // the shape it takes on cloth
  }

  // ---- controls. Everything is redrawn after a step; the focused control (data-k) keeps focus (keyboard / controller)
  function keepFocus(fn) {
    const k = document.activeElement?.dataset?.k; fn();
    if (k) document.querySelector(`[data-pane="banner"] [data-k="${CSS.escape(k)}"]`)?.focus();
  }
  function btn(label, k, onClick, { on = false, cls = 'tb-chip', aria } = {}) {
    const b = el('button', cls + (on ? ' on' : ''), label); b.dataset.k = k; b.type = 'button';
    if (aria) b.setAttribute('aria-label', aria);
    b.addEventListener('click', onClick); return b;
  }
  /** A row of palette swatches + a custom colour. */
  function colorRow(k, cur, pick, { exclude = [] } = {}) {
    const row = el('div', 'tb-bn-colors');
    for (const [id, c] of Object.entries(PALETTE)) {
      if (exclude.includes(c.hex)) continue;
      const b = btn('', `${k}:${id}`, () => pick(c.hex), { cls: 'tb-bn-col', on: cur === c.hex, aria: c.name });
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(cur === c.hex));
      const i = el('i'); i.style.background = c.hex;   // dynamic colour: inline on purpose
      b.append(i, el('span', null, c.name)); row.append(b);
    }
    const custom = el('label', 'tb-bn-col tb-bn-custom' + (cur && !Object.values(PALETTE).some(c => c.hex === cur) ? ' on' : ''));
    const inp = el('input'); inp.type = 'color'; inp.value = cur || '#888888'; inp.dataset.k = `${k}:custom`; inp.setAttribute('aria-label', 'Any colour');
    inp.addEventListener('change', () => pick(inp.value.toLowerCase()));
    custom.append(inp, el('span', null, 'Any')); row.append(custom);
    return row;
  }
  function slider(label, k, value, min, max, step, show, onInput) {
    const wrap = el('label', 'tb-range'); wrap.append(label);
    const out = el('output', null, show(value)); wrap.append(out);
    const r = el('input'); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = value; r.dataset.k = k;
    r.addEventListener('input', () => { out.textContent = show(+r.value); onInput(+r.value, true); });
    r.addEventListener('change', () => onInput(+r.value, false));
    wrap.append(r); return wrap;
  }

  function drawEditor() {
    if (!ed.banner) return;
    keepFocus(() => { drawTools(); drawField(); drawShape(); drawLayers(); drawBorder(); drawShowsOn(); drawStarts(); drawViews(); });
  }
  function drawTools() {
    const b = ed.banner;
    $('#b-name').value = b.name || '';
    $('#b-tools').replaceChildren(
      btn('Undo', 'undo', () => { if (!ed.undo.length) return; ed.redo.push(encodeBanner(ed.banner)); commit(ed.undo.pop(), { push: false }); }, { aria: 'Undo' }),
      btn('Redo', 'redo', () => { if (!ed.redo.length) return; ed.undo.push(encodeBanner(ed.banner)); commit(ed.redo.pop(), { push: false }); }),
      btn('Randomise', 'random', () => commit(keepShape(randomBanner()))),
      btn('Start over', 'reset', () => commit(DEFAULT_BANNER)));
    $('#b-tools').querySelector('[data-k="undo"]').disabled = !ed.undo.length;
    $('#b-tools').querySelector('[data-k="redo"]').disabled = !ed.redo.length;
    $('#b-code').textContent = encodeBanner(b);
  }
  function drawField() {
    const b = ed.banner, cols = b.field.colors;
    $('#b-div').replaceChildren(...Object.entries(DIVISIONS).map(([id, d]) => {
      const t = btn('', `div:${id}`, () => edit(x => { x.field.division = id; const want = d.colors; const pool = [...x.field.colors, PALETTE.gold.hex, PALETTE.silver.hex, PALETTE.red.hex]; x.field.colors = [...new Set(pool)].slice(0, want); }), { cls: 'tb-bn-tile', on: id === b.field.division, aria: d.name });
      t.append(bannerCanvas({ field: { division: id, colors: [cols[0], cols[1] || PALETTE.gold.hex, cols[2] || PALETTE.silver.hex] }, layers: [] }, 38, 46, 'heater', false), el('span', null, d.name));
      return t;
    }));
    const n = DIVISIONS[b.field.division].colors; ed.colorFor = Math.min(ed.colorFor, n - 1);
    const pick = $('#b-col-pick');
    pick.replaceChildren(...(n > 1 ? Array.from({ length: n }, (_, i) => {
      const c = btn(`Colour ${i + 1}`, `colfor:${i}`, () => { ed.colorFor = i; drawEditor(); }, { on: ed.colorFor === i });
      const sw = el('i', 'tb-bn-dot'); sw.style.background = cols[i]; c.prepend(sw); return c;
    }) : []));
    $('#b-cols').replaceChildren(colorRow('fieldcol', cols[ed.colorFor], hex => edit(x => { x.field.colors[ed.colorFor] = hex; })));
  }
  /** Shape on cloth (F5): the item's own outline (no shape: older banners) or one of BANNER_SHAPES. */
  function drawShape() {
    const b = ed.banner, plain = { field: b.field, layers: [] };
    const tile = (id, name, shape) => {
      const t = btn('', `shape:${id || 'own'}`, () => edit(x => { if (id) x.shape = id; else delete x.shape; }), { cls: 'tb-bn-tile', on: (b.shape || null) === id, aria: name });
      t.append(bannerCanvas(plain, 38, 46, shape, false), el('span', null, name)); return t;
    };
    $('#b-shape').replaceChildren(tile(null, "Item's own", 'heater'), ...Object.entries(BANNER_SHAPES).map(([id, sh]) => tile(id, sh.name, id)));
  }
  function layerName(l) { return CHARGES[l.charge]?.name || l.charge; }
  function drawLayers() {
    const b = ed.banner, list = $('#b-layers');
    list.replaceChildren(...b.layers.map((l, i) => {
      const li = el('li', 'tb-bn-layer' + (i === ed.sel ? ' on' : ''));
      const pickB = btn('', `layer:${i}`, () => { ed.sel = i; ed.chargeKind = null; drawEditor(); }, { cls: 'tb-bn-layer-pick', aria: `Charge ${i + 1}: ${layerName(l)}` });
      const th = el('canvas'); th.width = th.height = 64; th.style.width = th.style.height = '32px';
      const g = th.getContext('2d'); g.fillStyle = b.field.colors[0]; g.fillRect(0, 0, 64, 64);
      if (isOrdinary(l.charge)) paintBanner(g, { field: { division: 'plain', colors: [b.field.colors[0]] }, layers: [l] }, { w: 64, h: 64, shape: 'rect', edge: false });
      else paintCharge(g, l.charge, l.color, 32, 32, 56);
      pickB.append(th, el('span', null, `${i + 1}. ${layerName(l)}`));
      const tools = el('span', 'tb-bn-layer-tools');
      tools.append(
        btn('Up', `up:${i}`, () => edit(x => { if (i > 0) { [x.layers[i - 1], x.layers[i]] = [x.layers[i], x.layers[i - 1]]; ed.sel = i - 1; } }), { cls: 'tb-chip tb-mini', aria: 'Draw earlier' }),
        btn('Down', `down:${i}`, () => edit(x => { if (i < x.layers.length - 1) { [x.layers[i + 1], x.layers[i]] = [x.layers[i], x.layers[i + 1]]; ed.sel = i + 1; } }), { cls: 'tb-chip tb-mini', aria: 'Draw later' }),
        btn('Remove', `rm:${i}`, () => edit(x => { x.layers.splice(i, 1); }), { cls: 'tb-chip tb-mini' }));
      li.append(pickB, tools); return li;
    }));
    const add = $('#b-add');
    add.disabled = b.layers.length >= MAX_LAYERS;
    add.textContent = b.layers.length >= MAX_LAYERS ? `Charges: ${fmt(MAX_LAYERS, { decimals: 0 })} of ${fmt(MAX_LAYERS, { decimals: 0 })}` : 'Add a charge';
    drawLayerEdit();
  }
  function drawLayerEdit() {
    const box = $('#b-layer-edit'), b = ed.banner, l = b.layers[ed.sel];
    if (!l) { box.replaceChildren(el('p', 'tb-note', 'No charges: the field alone.')); return; }
    const kinds = el('div', 'tb-chips');
    const kind = ed.chargeKind || CHARGES[l.charge]?.kind;   // the list shows the selected charge's kind until another is picked
    for (const [k, name] of Object.entries(CHARGE_KINDS)) kinds.append(btn(name, `kind:${k}`, () => { ed.chargeKind = k; drawEditor(); }, { on: kind === k }));
    const grid = el('div', 'tb-bn-grid');
    for (const [id, c] of Object.entries(CHARGES)) {
      if (c.kind !== kind) continue;
      const t = btn('', `charge:${id}`, () => edit(x => { const L = x.layers[ed.sel]; const was = isOrdinary(L.charge); L.charge = id; if (was && !isOrdinary(id)) Object.assign(L, { x: 0.5, y: 0.46, scale: 0.6 }); }), { cls: 'tb-bn-tile', on: id === l.charge, aria: c.name });
      const cv = el('canvas'); cv.width = cv.height = 96; cv.style.width = cv.style.height = '48px';
      const g = cv.getContext('2d'); g.fillStyle = b.field.colors[0]; g.fillRect(0, 0, 96, 96);
      if (c.kind === 'ordinary') paintBanner(g, { field: { division: 'plain', colors: [b.field.colors[0]] }, layers: [{ charge: id, color: l.color }] }, { w: 96, h: 96, shape: 'rect', edge: false });
      else paintCharge(g, id, l.color, 48, 48, 84);
      t.append(cv, el('span', null, c.name)); grid.append(t);
    }
    const parts = [el('h3', 'tb-bn-sub', `Charge ${ed.sel + 1}`), kinds, grid, el('h3', 'tb-bn-sub', 'Colour'), colorRow('chargecol', l.color, hex => edit(x => { x.layers[ed.sel].color = hex; }))];
    if (!isOrdinary(l.charge)) {
      const drag = key => slide((x, v) => { x.layers[ed.sel][key] = v; });
      const spots = [['Middle', 0.5, 0.46], ['Top', 0.5, 0.2], ['Bottom', 0.5, 0.74], ['Top left', 0.27, 0.22], ['Top right', 0.73, 0.22]];
      const place = el('div', 'tb-chips');
      for (const [n, x, y] of spots) place.append(btn(n, `spot:${n}`, () => edit(b2 => { Object.assign(b2.layers[ed.sel], { x, y }); }), { on: Math.abs(l.x - x) < 0.01 && Math.abs(l.y - y) < 0.01 }));
      const pctShow = v => `${fmt(v, { decimals: 0 })}%`;
      parts.push(el('h3', 'tb-bn-sub', 'Place'), place,
        slider('Across', 'sx', Math.round(l.x * 100), 0, 100, 1, pctShow, (v, live) => drag('x')(v / 100, live)),
        slider('Up and down', 'sy', Math.round(l.y * 100), 0, 100, 1, pctShow, (v, live) => drag('y')(v / 100, live)),
        slider('Size', 'ss', Math.round(l.scale * 100), 8, 120, 1, pctShow, (v, live) => drag('scale')(v / 100, live)),
        slider('Turn', 'sr', l.rot || 0, -180, 180, 5, v => `${fmt(v, { decimals: 0 })}°`, (v, live) => drag('rot')(v, live)));
    }
    parts.push(el('div', 'tb-chips tb-gap', null));
    parts[parts.length - 1].append(btn(l.mirror ? 'Mirrored' : 'Mirror', 'mirror', () => edit(x => { x.layers[ed.sel].mirror = !x.layers[ed.sel].mirror; }), { on: l.mirror }));
    box.replaceChildren(...parts);
  }
  function drawBorder() {
    const b = ed.banner, row = el('div', 'tb-chips');
    row.append(btn('No border', 'border:none', () => edit(x => { x.border = null; }), { on: !b.border }));
    $('#b-border').replaceChildren(row, colorRow('bordercol', b.border?.color, hex => edit(x => { x.border = { color: hex, width: x.border?.width ?? 0.07 }; })));
    if (b.border) $('#b-border').append(slider('Width', 'bw', Math.round(b.border.width * 100), 3, 16, 1, v => `${fmt(v, { decimals: 0 })}%`,
      slide((x, v) => { x.border.width = v / 100; })));
  }
  /** Where it shows: per piece, on / off, and which brandable item is worn there (equipping changes the saved look). */
  function drawShowsOn() {
    const a = ed.actor; if (!a) return;
    const on = new Set(a.bannerOn), box = $('#b-on'); box.replaceChildren();
    for (const slot of BANNER_SLOTS) {
      const row = el('div', 'tb-slot'), name = el('span', null, SLOT_LABEL[slot]), chips = el('div', 'tb-chips');
      const worn = a.worn[slot];
      const tog = btn(on.has(slot) ? 'Banner shown' : 'Banner hidden', `on:${slot}`, () => { const s = new Set(a.bannerOn); s.has(slot) ? s.delete(slot) : s.add(slot); a.setBanner(ed.banner, [...s]); drawEditor(); save(); }, { cls: 'tb-bn-toggle', on: on.has(slot) });
      tog.setAttribute('aria-pressed', String(on.has(slot)));
      const items = el('div', 'tb-chips');
      const opts = Object.entries(D.items.items).filter(([id, it]) => it.slot === slot && isBrandable(D, id));
      items.append(btn('None', `wear:${slot}:none`, async () => { await a.equip(slot, null); drawEditor(); save(); }, { on: !worn }));
      for (const [id, it] of opts) items.append(btn(it.name, `wear:${slot}:${id}`, async () => { await a.equip(slot, id); drawEditor(); save(); }, { on: worn === id }));
      if (worn && !isBrandable(D, worn)) items.append(el('span', 'tb-note', `${D.items.items[worn]?.name || worn}: no place for a banner`));
      chips.append(tog, items); chips.className = 'tb-bn-on'; row.append(name, chips); box.append(row);
    }
  }
  function drawStarts() {
    const F = FACTIONS, box = $('#b-factions'); if (!F) return;
    box.replaceChildren(...Object.entries(F.factions).map(([id, f]) => {
      const b = btn('', `faction:${id}`, () => commit(keepShape(f.banner)), { cls: 'tb-bn-tile tb-bn-faction', aria: f.name });
      b.append(bannerCanvas(f.banner, 40, 48), el('span', null, f.name)); return b;
    }));
  }
  function drawViews() {
    chipsInto($('#b-view'), [['shield', 'Shield side'], ['front', 'Front'], ['back', 'Back'], ['turn', 'Turn']], id => id === ed.view, id => { ed.view = id; aim(); });
  }
  // static controls (built once)
  $('#b-name').addEventListener('change', e => edit(x => { x.name = e.target.value.trim().slice(0, 40) || undefined; }));
  $('#b-add').addEventListener('click', () => edit(x => {
    if (x.layers.length >= MAX_LAYERS) return;
    const metal = x.field.colors.some(c => PALETTE.gold.hex === c) ? PALETTE.silver.hex : PALETTE.gold.hex;
    x.layers.push({ charge: 'star', color: metal, x: 0.5, y: 0.46, scale: 0.35 }); ed.sel = x.layers.length - 1; ed.chargeKind = 'sky';
  }));
  let variant = 0;
  const gen = () => { const t = $('#b-gen').value.trim() || ed.banner?.name || 'Traveller'; commit(keepShape(generateBanner(t, { variant, name: t }))); };
  $('#b-gen-go').addEventListener('click', () => { variant = 0; gen(); });
  $('#b-gen-again').addEventListener('click', () => { variant++; gen(); });
  $('#b-gen').addEventListener('keydown', e => { if (e.key === 'Enter') { variant = 0; gen(); } });

  // ================================================================ faction soldiers
  const fac = { set: 'highmoor', view: 'turn', clip: 'idle' };
  function nameplate(text, x, z, wide) {
    const c = el('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
    g.fillStyle = '#1b1710e6'; g.strokeStyle = '#e2b45a'; g.lineWidth = 5; g.beginPath(); g.roundRect(4, 4, 504, 88, 30); g.fill(); g.stroke();
    let size = 44; g.font = `bold ${size}px Georgia`; while (g.measureText(text).width > 470 && size > 20) { size -= 2; g.font = `bold ${size}px Georgia`; }
    g.fillStyle = '#f3d38c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 50);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide * 96 / 512), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
    m.position.set(x, 0.09, z); m.userData.tbExtra = true; view.scene.add(m);
  }
  async function showFactions() {
    clearStage(); loading(true, 'Lining up the soldiers…');
    const F = await loadFactions(); if (!facSets(F).some(([id]) => id === fac.set)) fac.set = Object.keys(F.soldierSets)[0];
    const ids = Object.keys(F.factions);
    const wide = view.renderer.domElement.clientWidth >= view.renderer.domElement.clientHeight * 0.9;
    const spots = wide ? ids.map((_, i) => [(i - (ids.length - 1) / 2) * 0.98, 0])
      : ids.map((_, i) => [((i % 3) - 1) * 0.95, i < 3 ? -0.75 : 0.75]);
    const kits = await Promise.all(ids.map(fid => factionSoldier(fid, fac.set, D)));   // js/heraldry.js — what a game calls
    const actors = await Promise.all(ids.map((fid, i) => createTabard({ body: i % 2 ? 'female' : 'male', items: kits[i].items, banner: kits[i].banner, clip: fac.clip, calm: 0.6 })));
    actors.forEach((a, i) => {
      a.group.position.set(spots[i][0], 0, spots[i][1]); view.scene.add(a.group); T.actors.push(a);
      nameplate(F.factions[ids[i]].name, spots[i][0], spots[i][1] + 0.42, wide ? 0.86 : 0.8);
    });
    T.factionActors = actors.map((a, i) => ({ faction: ids[i], body: a.body, worn: a.worn }));
    aimFactions(wide); loading(false); drawFactions(F);
    ctx.setTick(dt => { if (fac.view === 'turn') for (const a of T.actors) a.group.rotation.y += dt * 0.45; });
  }
  function aimFactions(wide) {
    const yaw = { front: 0, back: Math.PI, shield: -0.9, turn: null }[fac.view];
    if (yaw !== null) for (const a of T.actors) a.group.rotation.y = yaw;
    view.controls.target.set(0, 0.95, 0);
    if (wide) view.camera.position.set(0, 1.7, 8.4); else view.camera.position.set(0, 2.6, 7.4);
    view.controls.update();
  }
  // the sets on offer: every faction's own coloured armour (F6: 'faction:<type>', once every faction has it and it is
  // finished), then the plain sets of soldierSets worn by every faction
  const TYPE_NAMES = { plate: 'Plate', mail: 'Mail', leather: 'Leather', cloth: 'Cloth' };
  function facSets(F) {
    const own = Object.keys(TYPE_NAMES).filter(t => Object.values(F.factions).every(f => D.items.sets[f.armour?.[t]]))
      .map(t => [`faction:${t}`, `${TYPE_NAMES[t]} guard — faction colours`]);
    return [...own, ...Object.keys(F.soldierSets).filter(id => D.items.sets[id]).map(id => [id, D.items.sets[id].name])];
  }
  function drawFactions(F) {
    chipsInto($('#f-sets'), facSets(F), id => id === fac.set, id => { fac.set = id; url(); showFactions(); });
    const wide = view.renderer.domElement.clientWidth >= view.renderer.domElement.clientHeight * 0.9;
    chipsInto($('#f-view'), [['turn', 'Turn'], ['front', 'Front'], ['back', 'Back'], ['shield', 'Shield side']], id => id === fac.view, id => { fac.view = id; url(); aimFactions(wide); });
    chipsInto($('#f-clips'), ['idle', 'walk', 'run', 'attack'].map(c => [c, CLIP_NAMES[c]]), id => id === fac.clip, id => { fac.clip = id; url(); for (const a of T.actors) a.play(id); });
    $('#f-list').replaceChildren(...Object.entries(F.factions).map(([id, f], i) => {
      const li = el('li', 'tb-faction');
      const num = el('b', null, String(i + 1));
      const body = el('div', 'tb-faction-body');
      const head = el('div', 'tb-faction-head');
      head.append(bannerCanvas(f.banner, 44, 52), Object.assign(el('div'), {}));
      const txt = head.lastChild; txt.append(el('strong', null, f.name), el('small', null, `“${f.motto}”`));
      const sw = el('div', 'tb-faction-cols');
      for (const k of ['primary', 'secondary', 'accent']) { const i2 = el('i'); i2.style.background = f.colors[k]; sw.append(i2); }   // dynamic colour: inline
      const kit = [D.items.items[f.cape]?.name, f.tabard ? D.items.items[f.tabard]?.name : null].filter(Boolean).join(' · ');
      body.append(head, el('p', 'tb-note', f.about), sw, el('p', 'tb-note', kit));
      const use = btn('Wear this banner', `fwear:${id}`, () => { ctx.setBannerInLook(f.banner); ctx.goTab('banner'); });
      body.append(use);
      li.append(num, body); return li;
    }));
  }
  function url() { const u = new URL(location.href); u.searchParams.set('fset', fac.set); u.searchParams.set('fview', fac.view); u.searchParams.set('fclip', fac.clip); history.replaceState(null, '', u); }
  const q = new URLSearchParams(location.search);
  if (q.get('fset')) fac.set = q.get('fset'); if (q.get('fview')) fac.view = q.get('fview'); if (q.get('fclip')) fac.clip = q.get('fclip');
  if (q.get('bview')) ed.view = q.get('bview');

  return { showBanner, showFactions };
}
