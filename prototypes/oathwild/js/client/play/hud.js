// The play HUD (DOM over the 3D view): your frame (health with barrier, mana, stamina, buffs and debuffs with timers),
// the party, the target frame, the action bar (icons, the key on every button for the device in use, cooldown sweeps,
// not-enough-mana dim), the XP bar and the glowing Level up button, the quest tracker, the minimap, the crosshair and
// the interact prompt under it, damage numbers and name tags, the log, the downed/respawn panel, and the window
// buttons. Text is only rewritten when it changes (lessons H3: a HUD rewriting itself every frame stutters).
// Bars that come and go float over the play area and never push it (rule 68). Corner buttons own their corner.
import { withArenaRewards } from './arena-quests.js';
import { fmt, hp as fmtHp, secs } from '../../../../../shared/format.js';
import { castRow, spellSources, barFor } from '../../rules/classes.js';
import { xpToReach } from '../../rules/levels.js';
import { questLog } from '../../world/quests.js';
import { esc, findWin } from '../ui/kit.js';
import { tipAttrs, hideTip } from '../ui/tip.js';
import { targetKind } from '../../rules/spells.js';
import { foeLines } from '../../rules/foes.js';
import { elementLines } from '../../rules/elements.js';
import { waiting, bubble, WAIT_LABEL } from '../ui/alerts.js';
import { uiIcon, glyph, spellIcon } from '../ui/icons.js';
import { UF } from '../../net/protocol.js';
import { hintFor } from '../input/bindings.js';
import { createMinimap } from './minimap.js';
import { followed, guideFor, markQuest, questRegion, regionLabel, tone, loadRoutes, handIn } from './quest-guide.js';
import { Vector3 } from 'three';

const set = (el, prop, v) => { if (el && el[prop] !== v) el[prop] = v; };
const width = (el, k) => { const v = `${Math.max(0, Math.min(1, k)) * 100}%`; if (el && el.style.width !== v) el.style.width = v; };

// the phone's Use button: one word per kind of thing (the full sentence is its label for screen readers)
const LONG_PRESS = 500;   // ms a bar button is held to open its spell's card (report #174)
const SHORT = {
  talk: () => 'Talk', loot: it => (/^Open/.test(it.text) ? 'Open' : 'Loot'), chest: () => 'Open', use: it => (/^Search/.test(it.text) ? 'Search' : 'Use'),
  dungeon: it => (/^Pull|^Push/.test(it.text) ? 'Pull' : /^Lift/.test(it.text) ? 'Lift' : /^Search/.test(it.text) ? 'Search' : /^Take/.test(it.text) ? 'Take' : 'Unlock'),   // a kit dungeon's levers, bar, key, cracked wall
  shrine: () => 'Shrine', arena: it => (/chest/i.test(it.text) ? 'Open' : 'Board'), gate: () => 'Travel', grave: () => 'Dig', revive: () => 'Revive',
};

export function createHud(app, play) {
  const root = document.getElementById('hud');
  root.innerHTML = `
  <div class="hud-me" data-hud="me">
    <div class="hud-name"><b class="hud-me-name"></b><span class="hud-me-level"></span><button type="button" class="hud-me-up" hidden aria-label="Level up waiting: open the level-up window"><i aria-hidden="true"></i></button></div>
    <div class="hud-bar hud-hp"><i class="hud-fill"></i><i class="hud-barrier"></i><span></span></div>
    <div class="hud-bar hud-mp"><i class="hud-fill"></i><span></span></div>
    <div class="hud-bar hud-st"><i class="hud-fill"></i><span></span><em class="hud-st-notches" aria-hidden="true"></em></div>
    <div class="hud-auras" data-auras="me"></div>
  </div>
  <div class="hud-party"></div>
  <div class="hud-target" hidden>
    <div class="hud-name"><b class="hud-tg-name"></b><span class="hud-tg-level"></span></div>
    <div class="hud-bar hud-hp"><i class="hud-fill"></i><i class="hud-barrier"></i><span></span></div>
    <div class="hud-tg-foe" hidden></div>
    <div class="hud-auras" data-auras="target"></div>
  </div>
  <button type="button" class="hud-menu" data-act="menu" aria-label="Menu">${uiIcon("menu", 26)}</button>
  <div class="hud-mini"><canvas width="168" height="168" aria-label="Minimap"></canvas><div class="hud-mini-place"></div></div>
  <div class="hud-tracker"></div>
  <div class="hud-goal" hidden aria-hidden="true"><i></i><b></b></div>
  <div class="hud-cross" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b></div>
  <button type="button" class="hud-prompt" data-act="use" hidden></button>
  <div class="hud-bottom">
    <div class="hud-cast" hidden aria-live="off"><i></i><span></span><b></b></div>
    <div class="hud-xp"><i></i><span></span></div>
    <div class="hud-bar-row"><button type="button" class="hud-potion" data-potion aria-label="Drink a healing draught">${glyph('flask', 30)}<i class="hud-cd"></i><b class="hud-cd-t"></b><small class="hud-potion-n"></small><span class="hud-key"></span></button><div class="hud-slots"></div></div>
  </div>
  <div class="hud-wins"></div>
  <div class="hud-log" aria-live="polite"></div>
  <div class="hud-down" hidden></div>
  <div class="hud-plates" aria-hidden="true"></div>
  <div class="hud-nums" aria-hidden="true"></div>
  <div class="hud-net" hidden></div>`;
  const $ = s => root.querySelector(s);
  const el = {
    meName: $('.hud-me-name'), meLevel: $('.hud-me-level'), meUp: $('.hud-me-up'), hp: $('.hud-me .hud-hp .hud-fill'), barrier: $('.hud-me .hud-barrier'), hpT: $('.hud-me .hud-hp span'),
    mp: $('.hud-me .hud-mp .hud-fill'), mpT: $('.hud-me .hud-mp span'), st: $('.hud-me .hud-st .hud-fill'), stT: $('.hud-me .hud-st span'),
    meAuras: $('[data-auras="me"]'), party: $('.hud-party'), target: $('.hud-target'), tgName: $('.hud-tg-name'), tgLevel: $('.hud-tg-level'),
    tgHp: $('.hud-target .hud-fill'), tgHpT: $('.hud-target .hud-hp span'), tgAuras: $('[data-auras="target"]'),
    tracker: $('.hud-tracker'), prompt: $('.hud-prompt'), cast: $('.hud-cast'), slots: $('.hud-slots'), xp: $('.hud-xp i'), xpT: $('.hud-xp span'),
    menu: $('.hud-menu'), wins: $('.hud-wins'), log: $('.hud-log'), down: $('.hud-down'), plates: $('.hud-plates'), nums: $('.hud-nums'), cross: $('.hud-cross'),
    net: $('.hud-net'), miniPlace: $('.hud-mini-place'), goal: $('.hud-goal'), goalDist: $('.hud-goal b'),
    stBar: $('.hud-me .hud-st'), stNotch: $('.hud-st-notches'), tgBarrier: $('.hud-target .hud-barrier'), tgFoe: $('.hud-tg-foe'),
  };
  // D9 the healing draught: the flask by the action bar (and the phone's, touch.js) — cooldown sweep, seconds, sips left
  const P = () => app.rules.data.combat.potion || {};
  function wirePotion(b) {
    b.style.pointerEvents = 'auto';
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); play.drink?.(); });
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  for (const b of root.querySelectorAll('[data-potion]')) wirePotion(b);
  let potionKey = '';
  function drawPotion(S, me) {
    const list = document.querySelectorAll('#hud [data-potion]');
    const pt = S.potion, Pd = P();
    const ready = pt ? Math.max(0, pt.ready - (performance.now() - pt.at) / 1000) : 0;
    const hint = hintFor(app.bindings, 'potion', app.device);
    const k = `${list.length}|${pt?.left}|${pt?.max}|${hint}`;
    for (const b of list) {
      if (k !== potionKey) {
        set(b.querySelector('.hud-potion-n'), 'textContent', pt ? `${fmt(pt.left)}/${fmt(pt.max)}` : '');
        set(b.querySelector('.hud-key'), 'textContent', hint || '');
        b.setAttribute('aria-label', `${Pd.name || 'Healing Draught'}: ${pt ? `${pt.left} of ${pt.max} left` : ''}`);
        if (!b.dataset.tip) for (const [a, v] of Object.entries(tipAttrsObj('text', { title: Pd.name || 'Healing Draught', text: `Heals ${Math.round((Pd.heal ?? 0.35) * 100)}% of your health at once, then ${fmt(Pd.cooldown ?? 20)} s before the next sip. ${fmt(Pd.charges ?? 3)} sips; one comes back every ${fmt(Pd.refillSeconds ?? 25)} s out of a fight, all of them at a shrine. Health does not come back by itself in a fight.${hint ? ` Key: ${hint}` : ''}` }))) b.setAttribute(a, v);
      }
      b.querySelector('.hud-cd').style.height = `${Math.min(1, ready / Math.max(1, Pd.cooldown ?? 20)) * 100}%`;   // lint-ok: a computed sweep
      set(b.querySelector('.hud-cd-t'), 'textContent', ready > 0.05 ? (ready >= 10 ? fmt(Math.ceil(ready)) : secs(ready)) : '');
      b.classList.toggle('empty', !!pt && pt.left <= 0);
      b.classList.toggle('low', !!me && me.hp < me.mh * 0.4 && !!pt && pt.left > 0 && ready <= 0.05);
    }
    potionKey = k;
  }
  /** The attribute pairs tipAttrs() writes, as an object (for a button made once in the markup above). */
  function tipAttrsObj(kind, data) {
    const out = {}; const html = tipAttrs(kind, data);
    for (const m of html.matchAll(/([\w-]+)="([^"]*)"/g)) out[m[1]] = m[2].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
    return out;
  }
  // the tracker: tap a quest to make it the marked one (the gold diamond); tap the marked one for the Quests window
  el.tracker.addEventListener('click', e => {
    const b = e.target.closest('[data-mark]'); if (!b) return;
    if (b.classList.contains('on')) { app.openWindow('quests', { sel: b.dataset.mark }); return; }
    markQuest(app, b.dataset.mark, lastLog); lastTrack = '';
  });
  loadRoutes(app);
  root.querySelector('[data-act="menu"]').onclick = () => app.openWindow('menu', { where: 'play' });
  for (const n of root.querySelectorAll('button')) n.style.pointerEvents = 'auto';
  // the interact prompt is a button too: tap / click = Use, hold = bring a fallen friend back (phones have no E key)
  // Use acts when the finger LIFTS (a tap), like any button; holding it down keeps 'interact' held (bringing a fallen
  // friend back). Acting on the finger going DOWN opened the travel window at once and the tap's own click then landed
  // on the window's backdrop and closed it again (found 2026-11-27 by tests/ui/travel-shots.mjs --phone).
  const T0 = () => app.input?.touch;
  let downAt = -1e9, downOn = false;
  // the waiting-level arrow opens the level-up window (tap, click or the pad's focus + A)
  el.meUp.addEventListener('click', e => { e.stopPropagation(); if (!findWin('levelup')) app.openWindow('levelup'); });
  el.prompt.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); downAt = performance.now(); downOn = true; T0()?.held.add('interact'); });
  el.prompt.addEventListener('pointerup', e => { e.stopPropagation(); if (downOn) T0()?.presses.add('interact'); downOn = false; T0()?.held.delete('interact'); });
  for (const ev of ['pointercancel', 'pointerleave']) el.prompt.addEventListener(ev, () => { downOn = false; T0()?.held.delete('interact'); });
  // a device that sends only a click (no pointer events) still uses it — never twice for one tap
  el.prompt.addEventListener('click', e => { e.stopPropagation(); if (performance.now() - downAt < 1500) return; T0()?.presses.add('interact'); });
  const minimap = createMinimap(app, root.querySelector('.hud-mini canvas'));

  // ---- window buttons (bottom right; on phones they live in the ☰ menu)
  const WINS = [['bag', 'bag', 'Bag'], ['sheet', 'sheet', 'Character'], ['classes', 'skills', 'Classes'], ['talents', 'perks', 'Talents'], ['spellbook', 'journal', 'Spellbook'], ['quests', 'callboard', 'Quests'], ['trade', 'prof_enchanting', 'Trade skills'], ['map', 'map', 'Map']];
  // the window a waiting count belongs to (#151): Character holds the Level up button and the attribute plus buttons
  const WAIT_OF = { sheet: ['levelup', 'sheet'], classes: ['classes'], talents: ['talents'] };
  const waitFor = (W, id) => (WAIT_OF[id] || []).reduce((s, k) => s + (W[k] || 0), 0);
  const waitText = (W, id) => (WAIT_OF[id] || []).filter(k => W[k]).map(k => WAIT_LABEL[k](W[k])).join(', ');
  let waitKey = '', waitMe = null;
  /** The ☰ count bubble and the window buttons' bubbles + highlight (live report #151: no Level up button in the
   *  control area — the menu button says something is waiting, the button that spends it is lit). */
  function drawWaiting() {
    if (app.me === waitMe && waitKey) return;   // only when the server sent my character again (not every frame)
    waitMe = app.me;
    const W = waiting(app);
    const k = JSON.stringify(W);
    if (k === waitKey) return;
    waitKey = k;
    el.menu.querySelector('.ow-bubble')?.remove();
    if (W.total) el.menu.insertAdjacentHTML('beforeend', bubble(W.total, Object.keys(WAIT_LABEL).filter(x => W[x]).map(x => WAIT_LABEL[x](W[x])).join(', ')));
    el.menu.classList.toggle('is-due', W.total > 0);
    el.menu.setAttribute('aria-label', W.total ? `Menu (${Object.keys(WAIT_LABEL).filter(x => W[x]).map(x => WAIT_LABEL[x](W[x])).join(', ')})` : 'Menu');
    for (const b of el.wins.querySelectorAll('[data-win]')) {
      const n = waitFor(W, b.dataset.win);
      b.querySelector('.ow-bubble')?.remove();
      if (n) b.insertAdjacentHTML('beforeend', bubble(n, waitText(W, b.dataset.win)));
      b.classList.toggle('is-due', n > 0);
    }
  }
  function drawWins() {
    waitKey = ''; waitMe = null;
    el.wins.innerHTML = WINS.map(([id, ic, name]) => `<button type="button" class="hud-win-btn" data-win="${id}" ${tipAttrs('text', { title: name, text: hintFor(app.bindings, id, app.device) ? `Key: ${hintFor(app.bindings, id, app.device)}` : name })} aria-label="${name}">${uiIcon(ic, 24)}<span class="hud-key">${esc(hintFor(app.bindings, id, app.device))}</span></button>`).join('');
    for (const b of el.wins.querySelectorAll('[data-win]')) b.onclick = () => app.openWindow(b.dataset.win);
  }
  drawWins();

  // ---- the action bar (8 slots): the key on each for the device in use (rule 18)
  let barKey = '';
  // the Icon Kit lands a moment after boot: redraw the bar with its pictures (ui/icons.js loadIconKit)
  const onIcons = () => { barKey = ''; drawBar(); };
  window.addEventListener('ow:icons', onIcons);
  function drawBar() {
    const c = app.me?.char; if (!c) return;
    const bar = barFor(app.rules, c, play.myForm?.() || null); while (bar.length < 8) bar.push(null);   // a shape's own abilities while in it (report #162)
    const k = JSON.stringify([bar, app.device, app.bindings]);
    if (k === barKey) return;
    barKey = k;
    const known = spellSources(app.rules, c);
    el.slots.innerHTML = bar.map((s, i) => {
      const hint = hintFor(app.bindings, `slot${i + 1}`, app.device);
      if (!s) return `<button type="button" class="hud-slot empty" data-slot="${i}" aria-label="Empty slot ${i + 1}"><span class="hud-key">${esc(hint)}</span></button>`;
      const src = known[s] || castRow(app.rules, c, s);
      return `<button type="button" class="hud-slot" data-slot="${i}" data-spell="${esc(s)}" ${tipAttrs('spell', { id: s })} aria-label="Spell ${i + 1}">${spellIcon(s, 50, { cls: src?.cls })}<i class="hud-cd"></i><b class="hud-cd-t"></b><span class="hud-key">${esc(hint)}</span></button>`;
    }).join('');
    for (const b of el.slots.querySelectorAll('[data-slot]')) wireSlot(b);
  }
  // A press on a bar button (touch and mouse). A long press (LONG_PRESS ms, owner report #174) opens the spellbook on
  // that spell with its whole card and casts nothing; a short tap still casts. So a spell that goes off at once casts
  // when the finger lifts (a tap is well under the long-press time); a ground spell still enters placing on the press
  // (the long press then cancels the placing), and a held (channelled) spell starts on the press as before — holding it
  // IS the spell, so it has no long press. No browser menu or text selection on the long press (contextmenu stopped,
  // CSS -webkit-touch-callout: none). The pad and keys cast from their bindings and are not touched here.
  function wireSlot(b) {
    const slot = +b.dataset.slot;
    let held = null;
    const stop = () => { if (held) { clearTimeout(held.timer); held = null; } };
    b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (!b.dataset.spell) { app.openWindow('spellbook', { slot }); return; }
      if (e.button > 0) return;
      stop();
      const spell = b.dataset.spell, mode = pressMode(spell);
      try { b.setPointerCapture(e.pointerId); } catch { /* an old browser: pointerleave still ends the press */ }
      held = { id: e.pointerId, x: e.clientX, y: e.clientY, mode, long: false };
      if (mode !== 'tap') play.slotDown(slot, 'touch');        // placing / channelling start on the press
      if (mode === 'channel') return;
      held.timer = setTimeout(() => {
        if (!held) return;
        held.long = true;
        if (mode === 'place' && play.placing()) play.cancelPlace();
        hideTip();
        app.sfx?.('ui.click');
        app.openWindow('spellbook', { spell });
      }, LONG_PRESS);
    });
    b.addEventListener('pointermove', e => { if (held && !held.long && held.timer && Math.hypot(e.clientX - held.x, e.clientY - held.y) > 14) { clearTimeout(held.timer); held.timer = 0; } });   // a slide is not a long press
    const end = cast => e => {
      if (!held || (e.pointerId != null && e.pointerId !== held.id)) return;
      const h = held; stop();
      if (h.long) return;
      if (h.mode === 'tap') { if (cast) play.slotDown(slot, 'touch'); }
      else play.slotUp(slot, { cancel: !cast });
    };
    b.addEventListener('pointerup', end(true));
    b.addEventListener('pointercancel', end(false));
    b.addEventListener('lostpointercapture', end(true));
  }
  /** How a bar press behaves for `spell`: 'tap' (casts on release), 'place' (a ground spell: placing starts on the press) or 'channel' (held). */
  function pressMode(spell) {
    let row = null;
    try { row = castRow(app.rules, app.me.char, spell); } catch { row = null; }
    if (!row) return 'tap';
    return targetKind(row) === 'ground' ? 'place' : 'tap';
  }

  // ---- auras row
  function drawAuras(box, list, unitId) {
    const rows = list || [];
    const k = rows.map(a => `${a.id}:${a.s}:${a.k}`).join('|');
    if (box.dataset.k !== k) {
      box.dataset.k = k;
      box.innerHTML = rows.slice(0, 14).map(a => `<span class="hud-aura ${a.k}" ${tipAttrs('aura', { unit: unitId, id: a.id })}><b>${esc(abbr(a.n))}</b>${a.s > 1 ? `<i>${fmt(a.s)}</i>` : ''}<small></small></span>`).join('');
    }
    [...box.children].forEach((n, i) => { const a = rows[i]; if (a) set(n.querySelector('small'), 'textContent', a.r > 3600 ? '' : a.r >= 60 ? `${Math.ceil(a.r / 60)}m` : `${Math.ceil(a.r)}`); });
  }
  const abbr = n => { const w = String(n || '').split(/\s+/); return (w.length > 1 ? w[0][0] + w[1][0] : String(n).slice(0, 2)).toUpperCase(); };

  // ---- damage numbers and name tags (pools of DOM nodes moved with transforms)
  const nums = [];
  function number(x, y, z, text, kind) {
    if (!app.settings.numbers) return;
    // a word (Dodged, Miss, Evaded…) repeated on the same spot within a second joins the one already rising, with a
    // count, instead of stacking copies over the name (they overlapped into "DDodged" in the telegraph shots, 2026-11-29)
    // Same for "Blocked" (a shield bearer's blocks piled into "BBlocked" in the foe shots): with an amount ("Blocked 11")
    // the amounts add up on the one word instead of a count
    const word = kind === 'miss' || kind === 'block' ? text.replace(/\s[\d,.]+$/, '') : null;
    const amount = word && word !== text ? Number(text.slice(word.length).replace(/,/g, '')) : 0;
    if (word) {
      const same = nums.find(m => m.busy && m.t < 0.5 && m.word === word && Math.hypot(m.x - x, m.z - z) < 2.5);
      if (same) {
        same.count++; same.sum += amount;   // its clock runs on: a long fight shows fresh words, not one '×54' that never fades
        same.d.textContent = same.sum ? `${word} ${fmt(same.sum)}` : `${word} ×${same.count}`;
        return;
      }
    }
    let n = nums.find(m => !m.busy);
    if (!n) { if (nums.length > 40) n = nums.reduce((a, b) => (a.t > b.t ? a : b)); else { const d = document.createElement('div'); d.className = 'hud-num'; el.nums.append(d); n = { d }; nums.push(n); } }
    n.busy = true; n.t = 0; n.x = x; n.y = y; n.z = z; n.dx = (Math.random() - 0.5) * 30; n.word = word; n.count = 1; n.sum = amount;
    n.d.className = `hud-num ${kind}`; n.d.textContent = text; n.d.hidden = false;
  }
  const plates = new Map();
  function plate(id) {
    let p = plates.get(id);
    if (!p) { const d = document.createElement('div'); d.className = 'hud-plate'; d.innerHTML = '<em class="hud-qmark" hidden></em><b></b><i><s></s></i>'; el.plates.append(d); p = { d, mark: d.querySelector('em'), name: d.querySelector('b'), bar: d.querySelector('s'), barBox: d.querySelector('i'), k: '' }; plates.set(id, p); }
    return p;
  }

  // ---- log
  const logLines = [];
  // The message log: newest at the bottom, each line fades after LOG_FADE_MS and leaves at LOG_GONE_MS; the panel
  // hides when empty. A place that is also a shrine is announced once (the server says "Found: X" and "Shrine found: X").
  const LOG_FADE_MS = 12000, LOG_GONE_MS = 14000;
  function drawLog() {
    const now = performance.now();
    while (logLines.length && now - logLines[0].at > LOG_GONE_MS) logLines.shift();
    el.log.innerHTML = logLines.map(l => `<p class="${l.kind}${now - l.at > LOG_FADE_MS ? ' old' : ''}">${esc(l.text)}</p>`).join('');
    el.log.hidden = !logLines.length;
  }
  function log(text, kind = 'info') {
    const now = performance.now();
    const named = t => (t.match(/^(?:Shrine found|Found): ([^.]+)/) || [])[1];
    const name = named(text);
    if (name && logLines.some(l => now - l.at < 4000 && named(l.text) === name && l.text.length >= text.length)) return;
    if (name) for (let i = logLines.length - 1; i >= 0; i--) if (now - logLines[i].at < 4000 && named(logLines[i].text) === name) logLines.splice(i, 1);
    logLines.push({ text, kind, at: now });
    if (logLines.length > 6) logLines.shift();
    drawLog();
    setTimeout(drawLog, LOG_FADE_MS + 50); setTimeout(drawLog, LOG_GONE_MS + 50);
  }

  let slow = 0, lastTrack = '', lastLog = null;
  // the marked quest's next spot here (quest-guide.js), the other tracked goals, and the floating marker over the spot
  let guide = null, guideTitle = '', others = [];
  const metres = d => (d < 100 ? Math.round(d) : Math.round(d / 5) * 5);
  const v3 = new Vector3();
  /** The goal marker: over its spot when on screen, else on the screen's edge pointing the way (rule 67). Fades within ~8 m. */
  function drawGoal(project) {
    const me = playMe();
    const cam = app.view?.camera, size = app.view?.size;
    if (!guide?.at || !me || !cam || !size) { el.goal.hidden = true; return; }
    const d = Math.hypot(guide.at[0] - me.x, guide.at[1] - me.z);
    const fade = Math.max(0, Math.min(1, (d - 3) / 5));
    if (fade <= 0) { el.goal.hidden = true; return; }
    const y = (app.ground?.y?.(guide.at[0], guide.at[1]) ?? 0) + 3.2;
    let p = project(guide.at[0], y, guide.at[1]), edge = false, ang = 0;
    if (!p) {
      v3.set(guide.at[0], y, guide.at[1]).project(cam);
      let nx = v3.x, ny = v3.y;
      if (v3.z > 1) { nx = -nx; ny = -ny; }                                   // behind the camera: the other way
      const m = Math.max(Math.abs(nx), Math.abs(ny)) || 1;
      nx /= m; ny /= m;
      const W = size.w, H = size.h, pad = 46;
      p = { x: Math.min(W - pad, Math.max(pad, (nx + 1) / 2 * W)), y: Math.min(H - pad, Math.max(pad + 80, (1 - ny) / 2 * H)) };
      edge = true; ang = Math.atan2(-ny, nx);
    }
    el.goal.hidden = false;
    el.goal.classList.toggle('edge', edge);
    el.goal.style.opacity = String(fade);
    el.goal.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -50%)`;
    el.goal.style.setProperty('--ang', `${ang}rad`);
    set(el.goalDist, 'textContent', `${fmt(metres(d))} m`);
    el.goal.dataset.quest = guideTitle;
  }
  const playMe = () => app.play?.S?.drawnMe || null;
  const hud = {
    root, number, log, drawBar, minimap, drawWins,
    /** Every frame. `S` = the play state (units, me, target …), `cam` = the camera. */
    update(dt, S, project) {
      const me = S.meUnit, c = app.me?.char;
      // name tags + damage numbers follow the 3D world every frame
      for (const n of nums) {
        if (!n.busy) continue;
        n.t += dt;
        const p = project(n.x, n.y + 2.1 + n.t * 1.2, n.z);
        if (!p || n.t > 1.1) { n.busy = false; n.d.hidden = true; continue; }
        n.d.style.transform = `translate(${Math.round(p.x + n.dx * n.t)}px, ${Math.round(p.y)}px) translate(-50%, -50%) scale(${n.t < 0.12 ? 1.35 - n.t * 2.5 : 1})`;
        n.d.style.opacity = String(Math.min(1, (1.1 - n.t) * 2.5));
      }
      const seen = new Set();
      if (app.settings.names !== false) {
        const placed = [];
        for (const t of S.tags) {
          const p = project(t.x, t.y + t.h + 0.35, t.z);
          if (!p) continue;
          let y = p.y;
          for (const q of placed) if (Math.abs(q.x - p.x) < 90 && Math.abs(q.y - y) < 18) y = q.y - 18;   // declutter: stack instead of overlap
          placed.push({ x: p.x, y });
          seen.add(t.id);
          const P = plate(t.id);
          const k = `${t.name}|${t.cls}|${t.mark || ''}`;
          if (P.k !== k) {
            P.k = k; P.name.textContent = t.name; P.name.hidden = !t.name; P.d.className = `hud-plate ${t.cls}`;
            // a quest mark over the head (#188): ! = a quest to pick up, ? = one to hand in
            P.mark.hidden = !t.mark; P.mark.textContent = t.mark || ''; P.mark.className = `hud-qmark ${t.mark === '?' ? 'turnin' : 'offer'}`;
          }
          P.barBox.hidden = t.hp == null;
          if (t.hp != null) width(P.bar, t.hp);
          P.d.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
          P.d.hidden = false;
        }
      }
      for (const [id, P] of plates) if (!seen.has(id)) { P.d.hidden = true; if (!S.units.has(id) && !String(id).startsWith('npc:')) { P.d.remove(); plates.delete(id); } }
      minimap.draw(S, { guide, others, points: S.points });
      drawGoal(project);
      slow += dt;
      if (slow < 0.066) return;                         // text and bars ~15 times a second
      slow = 0;
      if (!me || !c) return;
      set(el.meName, 'textContent', c.name);
      set(el.meLevel, 'textContent', `Level ${c.level}`);
      // a level is waiting (owner #265): a small up-arrow beside "Level N" instead of a chat line on every kill
      set(el.meUp, 'hidden', !((app.me?.pending || 0) > 0));
      width(el.hp, me.hp / Math.max(1, me.mh)); width(el.barrier, (S.barrier || 0) / Math.max(1, me.mh));
      set(el.hpT, 'textContent', `${fmtHp(me.hp)} / ${fmtHp(me.mh)}`);
      width(el.mp, me.mp / Math.max(1, me.mm)); set(el.mpT, 'textContent', `${fmtHp(me.mp)} / ${fmtHp(me.mm)}`);
      width(el.st, me.st / Math.max(1, me.ms)); set(el.stT, 'textContent', `${fmtHp(me.st)} / ${fmtHp(me.ms)}`);
      // D9: three rolls to a bar (notches at each third); spent to empty = winded until full (js/rules/stamina.js)
      const charges = app.rules.data.combat.stamina?.dodgeCharges || 0;
      if (el.stNotch.dataset.n !== String(charges)) { el.stNotch.dataset.n = String(charges); el.stNotch.innerHTML = Array.from({ length: Math.max(0, charges - 1) }, (_, i) => `<i style="left:${Math.round((i + 1) / charges * 1000) / 10}%"></i>`).join(''); }   // lint-ok: computed notch positions
      el.stBar.classList.toggle('winded', !!(me.fl & 256));
      drawPotion(S, me);
      drawAuras(el.meAuras, S.auras.get(me.id), me.id);
      // party
      const party = [...S.units.values()].filter(u => u.info.k === 'player' && u.id !== me.id);
      const pk = party.map(u => u.id).join(',');
      if (el.party.dataset.k !== pk) { el.party.dataset.k = pk; el.party.innerHTML = party.map(u => `<div class="hud-pm" data-id="${esc(u.id)}"><b>${esc(u.info.n)}</b><span></span><div class="hud-bar hud-hp sm"><i class="hud-fill"></i></div></div>`).join(''); }
      for (const u of party) { const n = el.party.querySelector(`[data-id="${CSS.escape(u.id)}"]`); if (!n) continue; width(n.querySelector('.hud-fill'), u.hp / Math.max(1, u.info.mh)); set(n.querySelector('span'), 'textContent', u.downed ? 'Fallen' : `Level ${u.info.lv}`); n.classList.toggle('down', !!u.downed); }
      // target
      const tg = S.target && S.units.get(S.target);
      el.target.hidden = !tg;
      if (tg) {
        set(el.tgName, 'textContent', tg.info.n);
        set(el.tgLevel, 'textContent', `Level ${tg.info.lv}${tg.info.rank && tg.info.rank !== 'normal' ? ` · ${tg.info.ax?.length ? 'Elite' : { boss: 'Boss', champion: 'Champion', elite: 'Elite' }[tg.info.rank] || ''}` : ''}`);
        el.target.className = `hud-target ${tg.hostile ? 'foe' : 'friend'} ${tg.info.rank || ''}`;
        width(el.tgHp, tg.hp / Math.max(1, tg.info.mh)); set(el.tgHpT, 'textContent', `${fmtHp(tg.hp)} / ${fmtHp(tg.info.mh)}${tg.ba > 0 ? ` +${fmtHp(tg.ba)} ward` : ''}`);
        width(el.tgBarrier, (tg.ba || 0) / Math.max(1, tg.info.mh));
        // D9: an elite's affixes and a foe's traits, each a chip whose tip has its numbers (js/rules/foes.js foeLines)
        const fk = JSON.stringify([tg.id, tg.info.ax, tg.info.tr, tg.info.def]);
        if (el.tgFoe.dataset.k !== fk) {
          el.tgFoe.dataset.k = fk;
          // + report #201: what it is weak to / resists (js/rules/elements.js), same chips with the numbers in the tip
          const lines = [...foeLines(app.rules, { ax: tg.info.ax || [], tr: tg.info.tr || [] }), ...(tg.hostile ? elementLines(app.rules, tg.info.def) : [])];
          el.tgFoe.hidden = !lines.length;
          el.tgFoe.innerHTML = lines.map(l => `<button type="button" class="hud-foe-chip ${l.id}" ${tipAttrs('text', { title: l.name, text: l.text })} aria-label="${esc(`${l.name}: ${l.text}`)}">${esc(l.name)}</button>`).join('');
          for (const n of el.tgFoe.querySelectorAll('button')) n.style.pointerEvents = 'auto';
        }
        drawAuras(el.tgAuras, S.auras.get(tg.id), tg.id);
      }
      // action bar: cooldowns + mana
      drawBar();
      const known = spellSources(app.rules, c);
      for (const b of el.slots.querySelectorAll('[data-spell]')) {
        const id = b.dataset.spell, cd = S.cooldowns[id] || 0;
        let row = null; try { row = known[id] ? castRow(app.rules, c, id) : null; } catch { row = null; }
        const total = row?.cooldown || 1;
        b.querySelector('.hud-cd').style.height = `${Math.min(1, cd / total) * 100}%`;
        set(b.querySelector('.hud-cd-t'), 'textContent', cd > 0.05 ? (cd >= 10 ? fmt(Math.ceil(cd)) : secs(cd)) : '');
        b.classList.toggle('nomana', !!row && me.mp < row.mp);
        b.classList.toggle('aiming', S.aimingSlot === +b.dataset.slot);
      }
      // xp and level up
      const next = xpToReach(app.rules, c.level + 1), prev = xpToReach(app.rules, c.level);
      width(el.xp, next ? (c.xp - prev) / Math.max(1, next - prev) : 1);
      set(el.xpT, 'textContent', next ? `${fmt(c.xp)} / ${fmt(next)} experience` : 'Highest level for now');
      drawWaiting();
      // quest tracker (≤ 3 quests: name, region, the step with its counts, distance; coloured by level) + the guide
      if (app.ws && app.W) {
        const wsLike = { quests: app.ws.quests || {}, flags: app.ws.flags || [], playerFlags: { [c.id]: app.ws.my || [] } };
        const L = withArenaRewards(app, questLog(app.W.book, wsLike, { playerId: c.id, level: c.level, flags: app.me?.flags || [] }));
        lastLog = L;
        const pos = S.drawnMe;
        const { list, marked } = followed(app, L);
        const rows = list.map(q => ({ q, g: guideFor(app, q, pos), region: questRegion(app, q) }));
        guide = marked ? rows.find(r => r.q.id === marked.id)?.g || null : null;
        guideTitle = marked?.title || '';
        others = rows.filter(r => r.q.id !== marked?.id && r.g?.at && !r.g.far).map(r => ({ at: r.g.at, radius: r.g.radius, title: r.q.title }));
        const k = JSON.stringify([rows.map(r => [r.q.id, r.q.progress, r.q.steps.find(s => s.current)?.text, r.q.status, r.region, r.g?.via, r.g?.label]), marked?.id, c.level]);
        if (k !== lastTrack) {
          lastTrack = k;
          el.tracker.innerHTML = rows.length ? `<h4>Quests</h4>${rows.map(({ q, g, region }) => {
            const step = q.status === 'ready' ? `Return to ${handIn(q, pos)?.name || 'the quest giver'}` : q.steps.find(s => s.current)?.text || '';
            const where = q.kind === 'arena' ? 'The Arena Court' : g?.far ? g.via : regionLabel(app, region);
            return `<button type="button" class="hud-q ${q.kind} lv-${tone(q.level, q.level, c.level)}${q.id === marked?.id ? ' on' : ''}" data-mark="${esc(q.id)}" aria-label="${esc(q.kind === 'main' ? `Main story: ${q.title}` : q.title)}"><b><i class="hud-q-dia"></i>${q.kind === 'main' ? '<i class="ow-seal" aria-hidden="true"></i>' : ''}${esc(q.title)}</b><small><span class="hud-q-where">${esc(where)}</span><span class="hud-q-dist" data-dist="${esc(q.id)}"></span></small><span class="hud-q-step">${esc(step)}${q.progress ? ` <em>${esc(q.progress)}</em>` : ''}</span></button>`;
          }).join('')}` : '';
          for (const n of el.tracker.querySelectorAll('button')) n.style.pointerEvents = 'auto';
        }
        for (const r of rows) { const n = el.tracker.querySelector(`[data-dist="${CSS.escape(r.q.id)}"]`); if (n) set(n, 'textContent', r.g?.dist != null ? ` · ${fmt(metres(r.g.dist))} m` : ''); }
      }
      // place name under the minimap
      const place = S.placeName || '';
      set(el.miniPlace, 'textContent', place);
      // interact prompt (under the crosshair, never on it)
      const it = S.interact;
      el.prompt.hidden = !it;
      // on a phone it is a small round button above Dodge with one word (owner 2026-11-27: "a smaller button with less
      // text above Dodge and only when the interaction is available"); with keys or a pad, the key and the full line
      const touch = document.body.classList.contains('ow-touch');
      const word = SHORT[it?.kind] ? SHORT[it.kind](it) : 'Use';
      if (it) set(el.prompt, 'innerHTML', touch
        ? `<b>${esc(word)}</b>${it.progress != null ? `<i style="--k:${Math.round(it.progress * 100)}%"></i>` : ''}`   // lint-ok: a computed progress number
        : `<span class="hud-key">${esc(hintFor(app.bindings, 'interact', app.device) || 'Tap')}</span> ${esc(it.text)}${it.progress != null ? `<i style="--k:${Math.round(it.progress * 100)}%"></i>` : ''}`);   // lint-ok: a computed progress number
      if (it) el.prompt.setAttribute('aria-label', it.text);
      // a bag or chest takes the colour of the best thing inside (report #172; the same colour as its glow in the world)
      set(el.prompt.dataset, 'rar', it?.rarity || '');
      // channel / revive bar
      // downed panel
      const down = me.downed;
      el.down.hidden = !down;
      document.body.classList.toggle('ow-fallen', !!down);
      document.body.classList.toggle('ow-riding', !!(me.fl & UF.mounted));   // #291: no roll on horseback — the Dodge button dims
      if (down) {
        // built once: a countdown that rewrote the whole panel every second also replaced the button mid-tap
        if (!el.down.firstChild) {
          el.down.innerHTML = `<h3>You have fallen</h3><p class="hud-down-left"></p><button type="button" class="ow-btn ow-primary hud-down-wake" data-act="respawn">${glyph('shrine', 18)} Wake at the shrine</button><p class="ow-dim">You keep all your gold; your worn gear takes some wear.</p>`;
          const b = el.down.querySelector('[data-act="respawn"]');
          b.style.pointerEvents = 'auto';
          b.onclick = () => { b.disabled = true; app.act('respawn'); setTimeout(() => { b.disabled = false; }, 1500); };
        }
        const left = S.downLeft ?? 0;
        set(el.down.querySelector('.hud-down-left'), 'textContent', left > 0 ? `A friend can bring you back for ${fmt(Math.ceil(left))} more seconds.` : 'Nobody came in time.');
      } else if (el.down.firstChild) el.down.textContent = '';
      // connection
      const st = app.net?.state;
      el.net.hidden = st === 'open';
      if (st !== 'open') set(el.net, 'textContent', 'Connection lost — reconnecting…');
    },
    /** The marked quest's spot in this region (tests and game-eye read it). */
    get guide() { return guide; },
    crosshair(kind) { el.cross.className = `hud-cross ${kind || ''}`; },
    /** D3: the cast bar over the action bar. k = 0..1 filled (a wind-up fills, a channel drains); left = seconds to go. */
    castBar(name, k, { left = null, kind = 'cast' } = {}) {
      el.cast.hidden = k == null;
      if (k == null) return;
      set(el.cast.dataset, 'kind', kind);
      set(el.cast.querySelector('span'), 'textContent', name || '');
      set(el.cast.querySelector('b'), 'textContent', left != null ? `${fmt(Math.max(0, left), { decimals: 1 })} s` : '');
      el.cast.querySelector('i').style.width = `${Math.round(Math.max(0, Math.min(1, k)) * 100)}%`;   // lint-ok: a computed fill
    },
    destroy() { root.innerHTML = ''; minimap.destroy?.(); window.removeEventListener('ow:icons', onIcons); },
  };
  return hud;
}
