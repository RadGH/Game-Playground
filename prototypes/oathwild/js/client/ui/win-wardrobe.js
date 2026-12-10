// The wardrobe (Tabard P2a, 2026-12-04): a hero already out in the world changes their looks — build, skin, face, hair
// and colours, their banner (pattern, colours, emblem, outline, where it shows) and the show helmet / cape / face cover
// switches. The armour stays as equipped: the hero on the stage wears what they wear now. Reached from ☰ Menu →
// "Change your look" anywhere in a world, and from the inn's mirror (the Innkeeper: "May I use the mirror upstairs?").
// Save sends act 'wardrobe' (the clean look + the Tabard preset); the server keeps both and everyone near redraws the hero.
// Reuses the creator's pieces: its 3D stage (createPreview), its look rows (lookRows / lookRowHtml) and their CSS.
// Town clothes (O14b, 2026-12-06): tab "Town clothes" — any profession or town outfit from Tabard's town & trades wardrobe,
// one of its colours and a hat, worn OVER the armour look with the "Show armour" / "Town clothes" switch (look.town +
// look.townOn, saved with the look; the switch is also in Settings like the helmet and cape). Looks only: stats unchanged.
// O21 (2026-12-10): the civilian tier clothes (Plain → Splendid) are bought at the clothier (win-clothier.js); the Town
// clothes tab lists those only once owned (char.clothes); the free town and trade outfits stay as they were.
// Mouse, touch, keys and controller (the pad walks the buttons; the right stick turns the hero; B closes).
import { openWin, esc, ask } from './kit.js';
import { glyph } from './icons.js';
import { fmt } from '../../../../../shared/format.js';
import { createPreview, lookRows, lookRowHtml, pauseButton } from '../screens/creator.js';
import { tabardItems } from '../../game/gear.js';
import { charPreset, bannerOf, displayOfLook } from '../../game/tabard-look.js';
import { cleanLook } from '../../net/protocol.js';
import { heroItems, townOutfits, townHats, tierName } from '../../game/npc-dress.js';
import { isBoughtClothes, ownsClothes } from '../../rules/clothier.js';
import { loadTrades } from '../../../../../avatar-3d/tabard/js/trades.js';
import { loadTabardData } from '../../../../../avatar-3d/tabard/js/tabard.js';
import { readTraveller, writeTraveller, withLook } from '../../../../../avatar-3d/tabard/js/preset.js';
import { PALETTE, DIVISIONS, CHARGES, BANNER_SHAPES, isOrdinary, normalizeBanner, encodeBanner, generateBanner, randomBanner, paintBanner } from '../../../../../avatar-3d/tabard/js/banner.js';

const TABS = [['body', 'Body'], ['face', 'Face'], ['hair', 'Hair'], ['banner', 'Banner'], ['town', 'Town clothes'], ['show', 'Helmet and cape']];
const SHOWS_ON = [['offhand', 'Shield'], ['back', 'Cape'], ['tabard', 'Tabard'], ['chest', 'Chest crest']];
const SWATCHES = Object.values(PALETTE).map(c => [c.hex, c.name]);
const EMBLEMS = [['none', 'None'], ...Object.entries(CHARGES).filter(([id]) => !isOrdinary(id)).map(([id, c]) => [id, c.name])];
const PATTERNS = Object.entries(DIVISIONS).map(([id, d]) => [id, d.name]);
const OUTLINES = [['own', "The item's own"], ...Object.entries(BANNER_SHAPES).map(([id, s]) => [id, s.name])];
const BORDERS = [['none', 'None'], ...SWATCHES];
const clone = o => JSON.parse(JSON.stringify(o));

export function open(app, opts = {}) {
  const char = app.me?.char;
  if (!char) { app.toast?.('Your look can be changed once you are in a world.'); return null; }
  const saved = cleanLook(char.look || { body: 'male' });
  const st = { look: clone(saved), tab: 'body', variant: 0, preview: null };
  const keyOf = L => JSON.stringify(cleanLook(L));
  const dirty = () => keyOf(st.look) !== keyOf(saved);
  const gearItems = () => tabardItems(app.rules, app.me?.char || char);
  // Tabard's town & trades table (loaded once; until then the town tab says so and the hero shows the armour)
  let T = null;
  Promise.all([loadTrades(), loadTabardData()]).then(([W, D]) => { T = { W, I: D.items }; if (!w?.open) return; redress(); if (st.tab === 'town') panel(); }).catch(e => console.warn('town clothes', e?.message || e));
  const items = () => (T ? heroItems(gearItems(), st.look, T.W, T.I) : gearItems());

  let w = null;
  w = openWin({
    id: 'wardrobe', title: opts.npc ? 'The mirror' : 'Change your look', sub: char.name || '', size: 'wide', cls: 'ow-wardrobe',
    render(body, tab, win) {
      w = win;                                       // (render runs inside openWin, before it returns)
      st.preview?.dispose(); st.preview = null;
      body.innerHTML = `<div class="ow-wd">
        <div class="ow-wd-stage"><canvas class="ow-wd-canvas" aria-label="Your hero"></canvas>
          <div class="ow-wd-spin"><button type="button" class="ow-btn ow-small ow-ghost" data-wd="spin" aria-pressed="true">${glyph('refresh', 18)}<span>Turn</span></button>
          <button type="button" class="ow-btn ow-small ow-ghost" data-wd="pause" aria-pressed="false">${glyph('pause', 18)}<span>Pause</span></button></div></div>
        <div class="ow-wd-panel"></div></div>`;
      st.preview = createPreview(body.querySelector('.ow-wd-canvas'), { quality: app.settings.quality });
      redress(); panel();
    },
    foot: () => `<p class="ow-wd-note" role="status"></p><button type="button" class="ow-btn" data-wd="undo">${glyph('refresh', 18)}<span>Undo changes</span></button>
      <button type="button" class="ow-btn ow-primary" data-wd="save" data-primary>${glyph('check', 18)}<span>Save look</span></button>`,
    onClose: () => { st.preview?.dispose(); st.preview = null; },
  });
  // closing with changes not saved asks first (a styled question, never a browser popup)
  const close0 = w.close;
  w.close = async () => {
    if (dirty() && w.open && !w.asking) {
      w.asking = true;
      const keep = await ask({ title: 'Save your new look?', text: 'You changed your look. Save it, or leave it as it was.', ok: 'Save', cancel: 'Leave it' });
      w.asking = false;
      if (keep) save();
    }
    close0();
  };

  function redress() { st.preview?.show(st.look, items(), { name: char?.name }); }
  function note(t) { const n = w.footEl?.querySelector('.ow-wd-note'); if (n) n.textContent = t || ''; }
  function footState() {
    const d = dirty();
    w.footEl?.querySelectorAll('[data-wd="undo"], [data-wd="save"]').forEach(b => { b.disabled = !d; });
    if (!d) note('');
  }

  // ---- the banner, as an object (null = none)
  const banner = () => bannerOf(st.look).banner;
  function setBanner(b, on) {
    if (!b) { delete st.look.banner; delete st.look.bannerOn; }
    else { st.look.banner = encodeBanner(normalizeBanner(b)); st.look.bannerOn = on || st.look.bannerOn || SHOWS_ON.map(s => s[0]); }
  }
  const mainCharge = b => b.layers.find(l => !isOrdinary(l.charge))?.charge || 'none';
  function bannerRows(b) {
    const r = (key, label, list, get, set, kind = 'step') => ({ key, label, list, get, set, kind });
    const rows = [r('pattern', 'Pattern', PATTERNS, () => b.field.division, v => { b.field.division = v; })];
    const n = DIVISIONS[b.field.division].colors;
    for (let i = 0; i < n; i++) rows.push(r('field' + i, n === 1 ? 'Field colour' : `Field colour ${fmt(i + 1)}`, SWATCHES, () => b.field.colors[i], v => { b.field.colors[i] = v; }, 'swatch'));
    rows.push(r('emblem', 'Emblem', EMBLEMS, () => mainCharge(b), v => {
      const cur = mainCharge(b);
      if (v === 'none') b.layers = b.layers.filter(l => isOrdinary(l.charge));
      else if (cur === 'none') b.layers.push({ charge: v, color: isLight(b.field.colors[0]) ? PALETTE.black.hex : PALETTE.gold.hex, x: 0.5, y: 0.46, scale: 0.6 });
      else for (const l of b.layers) if (l.charge === cur) l.charge = v;   // three of a kind stay three of a kind
    }));
    if (mainCharge(b) !== 'none') rows.push(r('emblemColor', 'Emblem colour', SWATCHES, () => b.layers.find(l => l.charge === mainCharge(b))?.color, v => { const c = mainCharge(b); for (const l of b.layers) if (l.charge === c) l.color = v; }, 'swatch'));
    rows.push(r('border', 'Border', BORDERS, () => b.border?.color || 'none', v => { b.border = v === 'none' ? null : { color: v, width: b.border?.width || 0.07 }; }));
    rows.push(r('outline', 'Outline on cloth', OUTLINES, () => b.shape || 'own', v => { if (v === 'own') delete b.shape; else b.shape = v; }));
    return rows;
  }
  const isLight = hex => { const n = parseInt(String(hex).slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.55; };

  function rowsNow() {
    if (st.tab === 'banner') { const b = banner(); return b ? bannerRows(b) : []; }
    if (st.tab === 'town') return townRows();
    return lookRows(st.look, st.tab);
  }

  function panel() {
    const p = w.body?.querySelector('.ow-wd-panel'); if (!p) return;
    const keep = w.body.scrollTop;
    const tabs = `<nav class="ow-tabs ow-wd-tabs" role="tablist">${TABS.map(([id, label]) => `<button type="button" class="ow-tab" role="tab" data-wd-tab="${id}" aria-selected="${id === st.tab}">${esc(label)}</button>`).join('')}</nav>`;
    let html = '';
    if (st.tab === 'banner') html = bannerHtml();
    else if (st.tab === 'show') html = showHtml();
    else if (st.tab === 'town') html = townHtml();
    else html = `<div class="scr-creator-rows">${lookRows(st.look, st.tab).map(lookRowHtml).join('')}</div>`;
    p.innerHTML = tabs + html;
    st.preview?.setFocus(st.tab === 'face' || st.tab === 'hair' ? 'face' : 'body');   // close on the face for face and hair
    if (st.tab === 'banner') drawFlat(p.querySelector('.ow-wd-flag'));
    w.body.scrollTop = keep;
    footState();
  }

  function bannerHtml() {
    const b = banner();
    const tools = `<div class="ow-wd-tools">
      <button type="button" class="ow-btn ow-small" data-wd="bname">${glyph('star', 18)}<span>${b ? 'Another from my name' : 'Make one from my name'}</span></button>
      <button type="button" class="ow-btn ow-small" data-wd="brandom">${glyph('refresh', 18)}<span>Random design</span></button>
      ${b ? `<button type="button" class="ow-btn ow-small ow-ghost" data-wd="bnone">${glyph('trash', 18)}<span>No banner</span></button>` : ''}</div>`;
    if (!b) return `<div class="ow-wd-banner-empty"><p>No banner yet. A banner shows on your shield, cape, tabard and some chest armour.</p>${tools}</div>`;
    const on = new Set(st.look.bannerOn || []);
    return `<div class="ow-wd-banner"><canvas class="ow-wd-flag" width="120" height="144" aria-label="Your banner"></canvas>${tools}</div>
      <div class="scr-creator-rows">${bannerRows(b).map(lookRowHtml).join('')}</div>
      <section class="ow-section"><h3>Shows on</h3>${SHOWS_ON.map(([k, label]) => `<label class="ow-check ow-set-row"><input type="checkbox" data-wd-on="${k}" ${on.has(k) ? 'checked' : ''}><span><b>${esc(label)}</b></span></label>`).join('')}</section>`;
  }
  function drawFlat(c) {
    const b = banner(); if (!c || !b) return;
    const dpr = Math.min(2, devicePixelRatio || 1); c.width = 120 * dpr; c.height = 144 * dpr;
    const g = c.getContext('2d'); g.scale(dpr, dpr); paintBanner(g, b, { w: 120, h: 144, shape: b.shape || 'heater', shade: true });
  }

  // ---- town clothes: the outfit, its colour, a hat, and the switch
  function townRows() {
    if (!T) return [];
    // O21: the civilian tier clothes are bought at the clothier (the Weaver in Larkford); only owned ones are listed here
    const sold = app.rules.data.clothier, me = app.me?.char || char;
    const outfits = townOutfits(T.W).filter(o => !isBoughtClothes(sold, o.id) || ownsClothes(me, o.id));
    // O20: the everyday clothes by tier (Plain -> Splendid: town + civil outfits), then the trades
    const trade = outfits.filter(o => o.category === 'trade'), town = outfits.filter(o => o.category !== 'trade');
    const t = st.look.town || { id: (town[0] || outfits[0]).id };
    const o = outfits.find(x => x.id === t.id) || outfits[0];
    const r = (key, label, list, get, set) => ({ key, label, list, get, set, kind: 'step' });
    const put = patch => { st.look.town = { ...t, ...patch }; if (!st.look.town.colour) delete st.look.town.colour; st.look.townOn = true; };
    const colourName = c => T.W.palette?.[c]?.name || c;
    return [
      r('townOutfit', 'Outfit', [...town, ...trade].map(x => [x.id, x.tier && x.category !== 'trade' ? `${tierName(T.W, x.tier)} · ${x.name}` : x.name]), () => o.id, v => put({ id: v, colour: null })),
      r('townColour', 'Colour', [['', 'As made'], ...o.colours.map(c => [c, colourName(c)])], () => t.colour || '', v => put({ colour: v || null })),
      r('townHat', 'Hat', [['own', "The outfit's own"], ['none', 'No hat'], ...townHats(T.W, T.I).map(h => [h.id, h.name])], () => t.hat || 'own', v => put({ hat: v === 'own' ? undefined : v })),
    ];
  }
  function townHtml() {
    if (!T) return `<p class="ow-wd-hint">The town clothes are still loading…</p>`;
    const on = !!(st.look.townOn && st.look.town);
    const pick = (v, label, icon) => `<button type="button" class="ow-btn ow-wd-wear" data-wd-wear="${v}" aria-pressed="${on === (v === 'town')}">${glyph(icon, 18)}<span>${esc(label)}</span></button>`;
    return `<div class="ow-wd-wears" role="group" aria-label="What you wear">${pick('armour', 'Show armour', 'plate')}${pick('town', 'Town clothes', 'people')}</div>
      <div class="scr-creator-rows">${townRows().map(lookRowHtml).join('')}</div>
      <p class="ow-wd-hint">Town clothes are only a look: your armour still counts, and your weapons stay in your hands. Everyone near you sees what you wear. The same switch is in Settings.</p>
      <p class="ow-wd-hint">Finer clothes, from plain homespun to cloth of gold, are sold by the Weaver in Larkford. The ones you buy are listed here.</p>`;
  }

  function showHtml() {
    const d = displayOfLook(st.look);
    const row = (k, label, help, on) => `<label class="ow-check ow-set-row"><input type="checkbox" data-wd-show="${k}" ${on ? 'checked' : ''}><span><b>${esc(label)}</b><small>${esc(help)}</small></span></label>`;
    return `<section class="ow-section">
      ${row('showHelm', 'Show helmet', 'Off: the helmet still counts, only your hair shows', d.showHelm)}
      ${row('showCape', 'Show cape', 'Off: the cape still counts, it is just not drawn', d.showCape)}
      ${d.showHelm ? row('faceOpen', 'Face cover open', 'A visor tips up and a mask is pulled down to the neck. Closed great helms stay shut', d.faceOpen) : ''}
    </section><p class="ow-wd-hint">Your armour stays as it is: change it in your bag.</p>`;
  }

  function changed() { note(''); redress(); panel(); }

  function openList(r) {
    const lw = openWin({
      id: 'wardrobe-list', title: r.label, size: 'narrow', cls: 'scr-creator-pickwin',
      render: () => `<div class="scr-creator-pick">${r.list.map(([v, n]) => `<button type="button" class="ow-btn scr-creator-pick-item" data-pick="${esc(v)}" aria-pressed="${v === r.get()}" ${v === r.get() ? 'data-primary' : ''}>${esc(n)}</button>`).join('')}</div>`,
    });
    lw.body.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (!b) return; apply(r, b.dataset.pick); lw.close(); });
  }
  /** One row's new value: banner rows edit a copy of the banner and store it back. */
  function apply(r, v) {
    if (st.tab === 'banner') { const b = banner(); const row = bannerRows(b).find(x => x.key === r.key); row?.set(v); setBanner(b); }
    else r.set(v);
    changed();
  }

  function save() {
    const look = cleanLook(st.look); if (!look) return;
    const preset = withLook(charPreset(app.me?.char || char), charPreset({ name: char.name, look }));
    app.act('wardrobe', { look, preset });
    const me = app.me?.char; if (me) me.look = look;            // at once here; the server's copy comes back with the next update
    Object.assign(saved, clone(look)); for (const k of Object.keys(saved)) if (!(k in look)) delete saved[k];
    writeTraveller(withLook(readTraveller(), preset));          // the same face in the dressing room and the other games
    footState(); note('Saved. Everyone near you sees your new look.');
    app.toast?.('Your new look is saved.', 'good');
  }

  w.el.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t || !w.el.contains(t)) return;
    if (t.dataset.wdTab) { st.tab = t.dataset.wdTab; panel(); w.body.querySelector('.ow-wd-panel')?.scrollIntoView({ block: 'nearest' }); return; }
    const a = t.dataset.wd;
    if (a === 'spin') { st.preview.spin = !st.preview.spin; t.setAttribute('aria-pressed', String(st.preview.spin)); return; }
    if (a === 'pause') { st.preview.paused = !st.preview.paused; pauseButton(t, st.preview.paused); return; }
    if (a === 'save') return save();
    if (a === 'undo') { st.look = clone(saved); return changed(); }
    if (a === 'bname') { const b = generateBanner(char.name || 'Hero', { variant: st.variant++, name: '' }); const old = banner(); if (old?.shape) b.shape = old.shape; setBanner(b); return changed(); }
    if (a === 'brandom') { const b = randomBanner(); const old = banner(); if (old?.shape) b.shape = old.shape; setBanner(b); return changed(); }
    if (a === 'bnone') { setBanner(null); return changed(); }
    if (t.dataset.wdWear) {                          // Show armour / Town clothes
      if (t.dataset.wdWear === 'town') { if (!st.look.town) { const r = townRows()[0]; r?.set(r.get()); } st.look.townOn = true; }
      else delete st.look.townOn;
      return changed();
    }
    if (t.dataset.swatch) { const r = rowsNow().find(x => x.key === t.closest('[data-row]').dataset.row); if (r) apply(r, t.dataset.swatch); return; }
    if (t.dataset.list) { const r = rowsNow().find(x => x.key === t.dataset.list); if (r) openList(r); return; }
    if (t.dataset.step) {
      const r = rowsNow().find(x => x.key === t.closest('[data-row]').dataset.row); if (!r) return;
      const i = Math.max(0, r.list.findIndex(o => o[0] === r.get()));
      apply(r, r.list[(i + +t.dataset.step + r.list.length) % r.list.length][0]);
    }
  });
  w.el.addEventListener('change', e => {
    const i = e.target;
    if (i.dataset.wdShow) { st.look[i.dataset.wdShow] = i.checked; if (i.dataset.wdShow === 'showHelm') return changed(); redress(); footState(); return; }
    if (i.dataset.wdOn) {
      const on = new Set(st.look.bannerOn || []); if (i.checked) on.add(i.dataset.wdOn); else on.delete(i.dataset.wdOn);
      st.look.bannerOn = SHOWS_ON.map(s => s[0]).filter(s => on.has(s)); redress(); footState();
    }
  });
  footState();
  w.preview = () => st.preview;                    // checks: the turn is kept while picking (#268)
  return w;
}
