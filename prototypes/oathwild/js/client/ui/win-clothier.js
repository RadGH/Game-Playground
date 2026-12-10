// The clothier (O21, 2026-12-10): the Weaver in Larkford sells everyday clothes by quality — Tabard's civilian clothing
// tiers Plain, Common, Fine, Rich and Splendid (data/clothier.json, js/rules/clothier.js). Server 'win' kind 'clothier':
// { npc, name, stock: [{ id, name, tier, tierName, price, dress, colours }], owned: [ids], tiers: [{ tier, name, look }] }.
// LOOK, THEN BUY (lessons rule 47): the hero stands on a stage (the wardrobe's 3D preview) and a tap on an outfit only
// TRIES IT ON; a colour can be tried too; the one button in the footer commits — "Buy and wear — N gold" (greyed with
// the gold still missing), "Wear it" for an outfit already owned, or "You are wearing it". Bought clothes are town clothes:
// looks only (stats never change), the weapons stay in hand, and Change your look / Settings switch back to the armour.
// Mouse, touch, keys and controller (the pad walks the buttons; the right stick turns the hero; B closes).
import { openWin, findWin, esc } from './kit.js';
import { glyph } from './icons.js';
import { fmt } from '../../../../../shared/format.js';
import { createPreview, pauseButton } from '../screens/creator.js';
import { tabardItems } from '../../game/gear.js';
import { heroItems } from '../../game/npc-dress.js';
import { cleanLook } from '../../net/protocol.js';
import { goldOf, goldLine } from './win-services.js';
import { loadTrades } from '../../../../../avatar-3d/tabard/js/trades.js';
import { loadTabardData } from '../../../../../avatar-3d/tabard/js/tabard.js';

export function open(app, opts = {}) {
  // the server's answer to a buy: the same window takes the new list (the stage keeps turning)
  const was = findWin('clothier');
  if (was?.refreshList) { app.lastClothier = opts; was.refreshList(); return was; }
  app.lastClothier = opts;
  const char = app.me?.char;
  if (!char) return null;
  const data = () => app.lastClothier || opts;
  const stock = () => data().stock || [];
  const owned = id => (app.me?.char?.clothes || data().owned || []).includes(id);
  const wearing = id => { const L = app.me?.char?.look; return !!(L?.townOn && L.town?.id === id); };
  const tiers = () => [...new Set(stock().map(o => o.tier))].sort((a, b) => a - b);
  const st = { tier: null, sel: null, colour: '', preview: null };
  // start on what the hero wears now (when it is sold here), else the cheapest tier
  const now = app.me?.char?.look?.town?.id, nowRow = stock().find(o => o.id === now);
  st.tier = nowRow?.tier ?? tiers()[0] ?? 1;
  st.sel = nowRow?.id ?? null; st.colour = nowRow ? (app.me.char.look.town.colour || '') : '';

  // Tabard's tables for the try-on (loaded once; until then the hero shows what they wear)
  let T = null;
  Promise.all([loadTrades(), loadTabardData()]).then(([W, D]) => { T = { W, I: D.items }; if (w?.open) redress(); }).catch(e => console.warn('clothier', e?.message || e));
  const tryLook = () => {
    const L = cleanLook(app.me?.char?.look || char.look || { body: 'male' }) || { body: 'male' };
    if (st.sel) { L.town = { id: st.sel, ...(st.colour ? { colour: st.colour } : {}), ...(L.town?.hat ? { hat: L.town.hat } : {}) }; L.townOn = true; }
    return L;
  };
  const items = L => { const gear = tabardItems(app.rules, app.me?.char || char); return T ? heroItems(gear, L, T.W, T.I) : gear; };
  function redress() { const L = tryLook(); st.preview?.show(L, items(L), { name: char?.name }); }

  let w = null;
  w = openWin({
    id: 'clothier', title: opts.name || 'Clothier', sub: 'Everyday clothes, plain to splendid', size: 'wide', cls: 'ow-wardrobe ow-clothier',
    render(body, tab, win) {
      w = win;
      st.preview?.dispose(); st.preview = null;
      body.innerHTML = `<div class="ow-wd">
        <div class="ow-wd-stage"><canvas class="ow-wd-canvas" aria-label="Your hero trying the clothes on"></canvas>
          <div class="ow-wd-spin"><button type="button" class="ow-btn ow-small ow-ghost" data-cl="spin" aria-pressed="true">${glyph('refresh', 18)}<span>Turn</span></button>
          <button type="button" class="ow-btn ow-small ow-ghost" data-cl="pause" aria-pressed="false">${glyph('pause', 18)}<span>Pause</span></button></div></div>
        <div class="ow-wd-panel"></div></div>`;
      st.preview = createPreview(body.querySelector('.ow-wd-canvas'), { quality: app.settings.quality });
      redress(); panel();
    },
    foot: (f, win) => { w = win; foot(); },
    onClose: () => { st.preview?.dispose(); st.preview = null; app.lastClothier = null; },
  });

  function panel() {
    const p = w.body?.querySelector('.ow-wd-panel'); if (!p) return;
    const keep = w.body.scrollTop;
    const list = stock();
    if (!list.length) { p.innerHTML = '<p class="ow-empty">Nothing on the rails today.</p>'; return; }
    const tierRow = (data().tiers || []).find(t => t.tier === st.tier);
    const gold = goldOf(app);
    const tabs = `<nav class="ow-tabs ow-wd-tabs ow-cl-tiers" role="tablist" aria-label="Quality">${tiers().map(t => {
      const row = list.find(o => o.tier === t);
      return `<button type="button" class="ow-tab" role="tab" data-cl-tier="${t}" aria-selected="${t === st.tier}">${esc(row?.tierName || `Tier ${t}`)}</button>`;
    }).join('')}</nav>`;
    const cards = list.filter(o => o.tier === st.tier).map(o => {
      const mine = owned(o.id), on = wearing(o.id), short = !mine && gold < o.price;
      const tag = on ? `<span class="ow-cl-tag ow-good">${glyph('check', 14)}Wearing</span>` : mine ? `<span class="ow-cl-tag ow-good">Yours</span>`
        : `<span class="ow-cl-price${short ? ' ow-bad' : ''}">${glyph('coin', 14)}${fmt(o.price)}</span>`;
      return `<button type="button" class="ow-cl-item${st.sel === o.id ? ' is-sel' : ''}" data-cl-pick="${esc(o.id)}" aria-pressed="${st.sel === o.id}">
        <span class="ow-cl-name">${esc(o.name)}</span>${tag}${short ? `<small class="ow-cl-why">${fmt(o.price - gold)} gold short</small>` : ''}</button>`;
    }).join('');
    const sel = list.find(o => o.id === st.sel);
    const colours = sel?.colours?.length ? `<section class="ow-section ow-cl-colours"><h3>Colour</h3><div class="ow-cl-chips" role="group" aria-label="Colour">
        ${[{ id: '', name: 'As made' }, ...sel.colours.map(id => ({ id, name: T?.W.palette?.[id]?.name || id.replace(/_/g, ' ').replace(/^./, x => x.toUpperCase()) }))].map(c => `<button type="button" class="ow-chip${st.colour === c.id ? ' is-on' : ''}" data-cl-colour="${esc(c.id)}" aria-pressed="${st.colour === c.id}">${esc(c.name)}</button>`).join('')}</div></section>` : '';
    p.innerHTML = `${tabs}${tierRow ? `<p class="ow-wd-hint ow-cl-look">${esc(tierRow.look)}</p>` : ''}
      <div class="ow-cl-list">${cards}</div>${colours}
      <p class="ow-wd-hint">Tap an outfit to try it on. Clothes are only a look: your armour still counts and your weapons stay in your hands. Switch back to your armour in Change your look or Settings; clothes you own are there too.</p>`;
    w.body.scrollTop = keep;
  }

  function foot() {
    const f = w?.footEl; if (!f) return;
    const sel = stock().find(o => o.id === st.sel);
    const gold = goldOf(app);
    let btn;
    if (!sel) btn = `<button type="button" class="ow-btn ow-primary" disabled>${glyph('coin', 18)}<span>Pick an outfit to try on</span></button>`;
    else if (wearing(sel.id) && (app.me?.char?.look?.town?.colour || '') === st.colour) btn = `<button type="button" class="ow-btn ow-primary" disabled>${glyph('check', 18)}<span>You are wearing it</span></button>`;
    else if (owned(sel.id)) btn = `<button type="button" class="ow-btn ow-primary" data-cl="buy" data-primary>${glyph('check', 18)}<span>Wear it</span></button>`;
    else {
      const short = gold < sel.price;
      btn = `<button type="button" class="ow-btn ow-primary ow-pick-go" data-cl="buy" ${short ? 'disabled' : 'data-primary'}>${glyph('coin', 18)}<span class="ow-pick-go-text"><b>Buy and wear — ${fmt(sel.price)} gold</b>${short ? `<small>${fmt(sel.price - gold)} gold short</small>` : ''}</span></button>`;
    }
    f.innerHTML = `${goldLine(app)}<span class="ow-spacer"></span>${btn}`;
  }

  function refresh() { panel(); foot(); }
  w.el.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t || !w.el.contains(t)) return;
    if (t.dataset.clTier) { st.tier = +t.dataset.clTier; return refresh(); }
    if (t.dataset.clPick) { if (st.sel !== t.dataset.clPick) { st.sel = t.dataset.clPick; st.colour = ''; } redress(); return refresh(); }
    if (t.dataset.clColour != null && t.closest('.ow-cl-chips')) { st.colour = t.dataset.clColour; redress(); return refresh(); }
    const a = t.dataset.cl;
    if (a === 'spin') { st.preview.spin = !st.preview.spin; t.setAttribute('aria-pressed', String(st.preview.spin)); return; }
    if (a === 'pause') { st.preview.paused = !st.preview.paused; pauseButton(t, st.preview.paused); return; }
    if (a === 'buy' && st.sel) app.act('clothes', { npc: data().npc, outfit: st.sel, ...(st.colour ? { colour: st.colour } : {}) });
  });
  // gold or what I own / wear changed (a buy came back, loot picked up): the list and the button follow
  // (the list and the footer only — never the stage, so the hero keeps turning)
  const sig = () => { const c = app.me?.char; return c ? JSON.stringify([c.gold, c.clothes, c.look?.town, c.look?.townOn]) : ''; };
  let last = sig();
  const off = app.on('me', () => { if (!w.open) return; const s = sig(); if (s !== last) { last = s; refresh(); } });
  const close0 = w.close; w.close = () => { off(); close0(); };
  w.preview = () => st.preview;
  w.refreshList = refresh;
  return w;
}
