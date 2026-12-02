// The play HUD (PLAN §3.6, owner: "essential features only"). Always on screen: the clock pill (day, time, weather),
// ☰, the held-item chip, on touch devices the context button whose label IS the action, and the stick where the thumb
// lands. Only when it matters: the money slide (3 s after a change), the energy bar (below 30 % or while changing), one
// toast under the clock, the tool strip (tap the chip), the 3-day outlook (long-press the clock). No minimap.
// Every rectangle comes from hudLayout(w, h, opts) — pure, tested at phone and desktop sizes (no overlap, ≥ 48 px).
// Layering: canvas → touch layer → HUD (#hud: pointer-events none, its buttons auto) → windows → dialogs → toasts.
//
// For the lead (input): ui.on('hud', e) gets { act: 'act', down: true|false } from the context button (it acts on
// RELEASE; holding = along the row), { act: 'slot', slot } from the tool strip / a swipe on the chip, { act: 'map' }.
// ui.input({ device, stick: { active, cx, cy, x, y } }) draws the stick; ui.hud.marker(x, y, show) places the desktop
// "E Water" label by the tile marker (screen px).
import { fmt, sign } from '../../../../../shared/format.js';
import { esc } from './kit.js';
import { glyph, weatherIcon, itemIcon } from './icons.js';
import { itemName, weekdayName, clockText, weatherWord, sureWord, seasonName, verbName } from './names.js';
import { toastHtml } from './notify.js';

export const HUD = { pad: 12, gap: 8, touch: 48, act: 72, chipW: 84, chipH: 56, energyW: 14, slot: 52, moneyH: 30, toastH: 44, clockH: 48 };

/**
 * Pure layout in CSS px. opts: { touch, leftHanded, safe: { top, right, bottom, left }, strip: bool, hotbar: bool }
 * → { clock, menu, money, toast, chip, act?, energy, strip?, hotbar?, stickZone, outlook } as { x, y, w, h }.
 */
export function hudLayout(w, h, { touch = true, leftHanded = false, safe = {}, strip = false, hotbar = false } = {}) {
  const S = { top: 0, right: 0, bottom: 0, left: 0, ...safe };
  const P = HUD.pad, portrait = h > w;
  const L = S.left + P, R = w - S.right - P, T = S.top + 10, B = h - S.bottom - (touch ? 16 : P);
  const r = (x, y, ww, hh) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(ww), h: Math.round(hh) });
  const out = {};
  out.menu = r(R - HUD.touch, T, HUD.touch, HUD.touch);
  out.clock = r(L, T, Math.min(216, out.menu.x - HUD.gap - L), HUD.clockH);
  out.money = r(L, out.clock.y + out.clock.h + 6, 150, HUD.moneyH);
  const tw = Math.min(w - S.left - S.right - 2 * P, 420);
  out.toast = r(portrait || touch ? L : (w - tw) / 2, out.money.y + out.money.h + 6, portrait || touch ? Math.min(tw, out.menu.x + HUD.touch - L) : tw, HUD.toastH);
  out.outlook = r(L, out.clock.y + out.clock.h + 6, Math.min(300, w - L - S.right - P), 132);
  if (touch) {
    const ax = leftHanded ? L : R - HUD.act;
    out.act = r(ax, B - HUD.act, HUD.act, HUD.act);
    out.chip = r(leftHanded ? ax + HUD.act + HUD.gap + HUD.energyW + HUD.gap : ax - HUD.gap - HUD.chipW, B - HUD.chipH, HUD.chipW, HUD.chipH);
    out.energy = r(leftHanded ? ax + HUD.act + HUD.gap : out.chip.x - HUD.gap - HUD.energyW, B - HUD.chipH, HUD.energyW, HUD.chipH);
    const sw = 5 * HUD.slot + 4 * 4 + 16, sh = 2 * HUD.slot + 4 + 16;
    if (strip) {
      out.strip = portrait
        ? r(leftHanded ? L : R - sw, out.act.y - HUD.gap - sh, sw, sh)
        : r(leftHanded ? out.chip.x + out.chip.w + HUD.gap : out.energy.x - HUD.gap - sw, B - sh, sw, sh);
    }
    out.stickZone = leftHanded ? r(w / 2, h * 0.35, w / 2, h * 0.65) : r(0, h * 0.35, w / 2, h * 0.65);
  } else {
    const n = hotbar ? 10 : 1, cw = hotbar ? n * HUD.slot + (n - 1) * 4 + 16 : HUD.chipW;
    out.chip = r((w - cw) / 2, B - HUD.chipH, cw, HUD.chipH);
    out.energy = r(out.chip.x + out.chip.w + HUD.gap, B - HUD.chipH, HUD.energyW, HUD.chipH);
    out.stickZone = null;
  }
  return out;
}

/** Rectangles overlap (touching edges do not). */
export const overlaps = (a, b) => !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The clock pill's words: "Fri 5 · 9:40". */
export const clockLine = c => (c ? `${weekdayName(c.weekday, true)} ${fmt(c.day)} · ${clockText(c.minute)}` : '');
/** Should the energy bar show? Below 30 % or within 2.5 s of a change. */
export const energyShows = (me, changedAt, now) => !!me && (me.energy / (me.max || 100) < 0.3 || now - changedAt < 2500);

export function createHud(ui) {
  const root = ui.hudRoot;
  const el = document.createElement('div');
  el.className = 'lf-hud';
  el.hidden = true;
  el.innerHTML = `
    <button type="button" class="lf-hud-clock" data-hud="clock"></button>
    <button type="button" class="lf-hud-menu" data-hud="menu" aria-label="Menu">${glyph('menu', 24)}</button>
    <div class="lf-hud-money" aria-live="off"></div>
    <div class="lf-hud-toast"></div>
    <div class="lf-hud-outlook" hidden></div>
    <div class="lf-hud-energy" role="meter" aria-label="Energy" aria-valuemin="0" aria-valuemax="100"><i></i></div>
    <button type="button" class="lf-hud-chip" data-hud="chip"></button>
    <div class="lf-hud-strip" hidden role="listbox" aria-label="Tools"></div>
    <button type="button" class="lf-hud-act" data-hud="act"></button>
    <div class="lf-hud-label" hidden></div>
    <div class="lf-hud-stick" hidden><i></i></div>`;
  root.append(el);
  const $ = s => el.querySelector(s);
  const S = { strip: false, hotbarUntil: 0, purse: null, moneyUntil: 0, moneyText: '', energy: null, energyAt: -1e9, sig: '', layoutSig: '' };
  const isTouch = () => (ui.inputState?.device || (globalThis.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'keys')) === 'touch';
  const place = (node, r) => { if (!r) { node.hidden = true; return; } Object.assign(node.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` }); };

  function layout() {
    const cs = getComputedStyle(document.documentElement);
    const safe = { top: parseFloat(cs.getPropertyValue('--lf-safe-top')) || 0, bottom: parseFloat(cs.getPropertyValue('--lf-safe-bottom')) || 0, left: 0, right: 0 };
    const touch = isTouch(), now = performance.now();
    const L = hudLayout(innerWidth, innerHeight, { touch, leftHanded: !!ui.settings.leftHanded, safe, strip: S.strip && touch, hotbar: !touch && now < S.hotbarUntil });
    const sig = JSON.stringify(L);
    if (sig === S.layoutSig) return L;
    S.layoutSig = sig;
    place($('.lf-hud-clock'), L.clock); place($('.lf-hud-menu'), L.menu); place($('.lf-hud-money'), L.money);
    place($('.lf-hud-toast'), L.toast); place($('.lf-hud-outlook'), L.outlook); place($('.lf-hud-chip'), L.chip); place($('.lf-hud-energy'), L.energy);
    $('.lf-hud-act').hidden = !L.act; if (L.act) place($('.lf-hud-act'), L.act);
    $('.lf-hud-strip').hidden = !L.strip; if (L.strip) place($('.lf-hud-strip'), L.strip);
    el.classList.toggle('is-touch', touch);
    return L;
  }

  function draw(now = performance.now()) {
    const v = ui.state.v, me = v.me, c = v.clock, wx = v.weather;
    if (!me || !c) return;
    // money slide: +120 ◉ for 3 s whenever the purse changes
    const purse = me.purse ?? v.farm?.purse;
    if (S.purse != null && purse != null && purse !== S.purse) { S.moneyText = `${sign(purse - S.purse, { decimals: 0 })} ◉`; S.moneyUntil = now + 3000; S.moneyUp = purse > S.purse; }
    S.purse = purse;
    if (S.energy != null && me.energy !== S.energy) S.energyAt = now;
    S.energy = me.energy;
    const held = me.held, act = me.act || {};
    const sig = JSON.stringify([clockLine(c), wx?.kind, held, act.label, act.ok, act.why, S.moneyUntil > now, S.moneyText, energyShows(me, S.energyAt, now), Math.round(me.energy), me.max, S.strip, me.hotbar, me.bag?.length, now < S.hotbarUntil, me.vehicle?.implement]);
    layout();
    if (sig === S.sig) return;
    S.sig = sig;
    $('.lf-hud-clock').innerHTML = `<span class="lf-hud-clock-t">${esc(clockLine(c))}</span>${weatherIcon(wx?.kind, 22, weatherWord(wx?.kind), { night: c?.minute != null && (c.minute % 1440 < 360 || c.minute % 1440 >= 1230) })}`;
    $('.lf-hud-clock').setAttribute('aria-label', `${seasonName(c.season)} ${c.day}, ${clockText(c.minute)}, ${weatherWord(wx?.kind)}. Open the journal; hold for the 3-day outlook.`);
    const money = $('.lf-hud-money');
    money.textContent = S.moneyText; money.classList.toggle('is-on', now < S.moneyUntil); money.classList.toggle('is-down', !S.moneyUp);
    const en = $('.lf-hud-energy'), pct = Math.max(0, Math.min(1, me.energy / (me.max || 100)));
    en.classList.toggle('is-on', energyShows(me, S.energyAt, now)); en.classList.toggle('is-low', pct < 0.3);
    en.querySelector('i').style.height = `${Math.round(pct * 100)}%`; en.setAttribute('aria-valuenow', String(Math.round(pct * 100)));
    // the item chip (in a vehicle: the implement chip), grown into the 10-slot hotbar on desktop for 2 s after a change
    const chip = $('.lf-hud-chip');
    if (me.vehicle?.implement) chip.innerHTML = `<span class="lf-hud-chip-t">${esc(me.vehicle.implement)}</span>`;
    else if (!isTouch() && now < S.hotbarUntil) chip.innerHTML = slotsHtml(me, true);
    else chip.innerHTML = held?.item ? `${itemIcon(held.item, 34, ui.data)}<b class="lf-hud-chip-n">${held.n > 1 ? fmt(held.n) : ''}</b>` : `<span class="lf-hud-chip-t">Hands</span>`;
    chip.setAttribute('aria-label', held?.item ? `${itemName(held.item)}${held.n > 1 ? `, ${held.n}` : ''}. Tap for tools.` : 'Empty hands. Tap for tools.');
    if (S.strip) $('.lf-hud-strip').innerHTML = slotsHtml(me, false);
    // the context button: its label IS the action; greyed with the reason when it can't
    const ab = $('.lf-hud-act');
    ab.innerHTML = `<span class="lf-hud-act-t">${esc(act.label || verbName(act.verb) || '')}</span>${act.ok === false && act.why ? `<small>${esc(act.why)}</small>` : ''}`;
    ab.classList.toggle('is-off', act.ok === false);
    ab.setAttribute('aria-disabled', String(act.ok === false));
    $('.lf-hud-label').textContent = act.label ? `${keyHint()} ${act.label}` : '';
  }
  const keyHint = () => (ui.inputState?.device === 'pad' ? 'A' : 'E');
  function slotsHtml(me, inline) {
    const n = 10, bag = me.bag || [];
    let h = '';
    for (let i = 0; i < n; i++) {
      const s = bag[i];
      h += `<button type="button" class="lf-hud-slot${i === (me.held?.slot ?? me.hotbar) ? ' is-on' : ''}" data-slot="${i}" role="option" aria-selected="${i === me.held?.slot}" aria-label="${s ? esc(itemName(s.item)) : 'Empty'}">${s ? itemIcon(s.item, 30, ui.data) : ''}${s && s.n > 1 ? `<b>${fmt(s.n)}</b>` : ''}<i>${(i + 1) % 10}</i></button>`;
    }
    return inline ? `<span class="lf-hud-bar">${h}</span>` : h;
  }

  // a hotbar pick goes to the sim (ui settings { hotbar }) and to the lead's input as an event
  function pickSlot(slot) { ui.send({ type: 'ui', op: 'settings', value: { hotbar: slot } }); ui.emit('hud', { act: 'slot', slot }); }
  // ---- taps (buttons act on release; the context button reports down + up for hold-to-row)
  let longT = 0, longDone = false, swipe = null;
  el.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-hud]'); if (!b) return;
    if (b.dataset.hud === 'act') { b.setPointerCapture?.(e.pointerId); b.classList.add('is-down'); ui.emit('hud', { act: 'act', down: true }); }
    if (b.dataset.hud === 'clock') { longDone = false; longT = setTimeout(() => { longDone = true; outlook(true); }, 500); }
    if (b.dataset.hud === 'chip') swipe = { x: e.clientX, t: performance.now() };
  });
  const up = e => {
    const b = e.target.closest?.('[data-hud]');
    clearTimeout(longT);
    const ab = $('.lf-hud-act');
    if (ab.classList.contains('is-down')) { ab.classList.remove('is-down'); ui.emit('hud', { act: 'act', down: false, cancel: e.type === 'pointercancel' }); }
    if (b?.dataset.hud === 'chip' && swipe) {
      const dx = e.clientX - swipe.x; swipe = null;
      if (Math.abs(dx) > 36) { const me = ui.state.v.me, cur = me?.held?.slot ?? me?.hotbar ?? 0; pickSlot((cur + (dx < 0 ? 1 : 9)) % 10); e.preventDefault(); b.dataset.swiped = '1'; }
    }
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('click', e => {
    const s = e.target.closest('[data-slot]');
    if (s) { pickSlot(+s.dataset.slot); S.strip = false; draw(); return; }
    const b = e.target.closest('[data-hud]'); if (!b) return;
    switch (b.dataset.hud) {
      case 'clock': if (longDone) { longDone = false; return; } outlook(false); ui.emit('hud', { act: 'clock' }); ui.open('journal', { tab: 'today' }); break;
      case 'menu': ui.open('menu'); break;
      case 'chip': if (b.dataset.swiped) { delete b.dataset.swiped; return; } S.strip = !S.strip; S.sig = ''; draw(); break;
    }
  });
  function outlook(on) {
    const o = $('.lf-hud-outlook');
    if (!on) { o.hidden = true; return; }
    const days = ui.state.v.weather?.outlook || [];
    o.innerHTML = `<p class="lf-hud-outlook-h">Next 3 days</p>${days.map(d => `<div class="lf-hud-outlook-d">${weatherIcon(d.kind, 22)}<span>${esc(seasonName(d.season))} ${fmt(d.day)}</span><b>${esc(weatherWord(d.kind))}</b><small>${esc(sureWord(d.sure))}</small></div>`).join('')}`;
    o.hidden = false;
    clearTimeout(o._t); o._t = setTimeout(() => { o.hidden = true; }, 4000);
  }
  ui.frames.add(t => { if (!el.hidden) draw(t); });
  addEventListener('resize', () => { S.layoutSig = ''; });

  return {
    el,
    show() { el.hidden = false; S.sig = ''; S.layoutSig = ''; draw(); },
    hide() { el.hidden = true; },
    toast(cur) { $('.lf-hud-toast').innerHTML = toastHtml(cur); const g = $('.lf-hud-toast [data-go]'); if (g) g.onclick = () => ui.emit('go', cur.ev); },
    /** The desktop "E Water" label by the tile marker (screen px); show false hides it. */
    marker(x, y, show = true) { const lb = $('.lf-hud-label'); lb.hidden = !show || isTouch() || !lb.textContent; if (!lb.hidden) { lb.style.left = `${Math.round(x)}px`; lb.style.top = `${Math.round(y)}px`; } },
    /** Desktop: the chip grows into the hotbar for 2 s after a slot change (keys 1–0, wheel, Q / R). */
    hotbarPeek() { S.hotbarUntil = performance.now() + 2000; S.sig = ''; },
    input(s) {
      const st = $('.lf-hud-stick'), k = s?.stick;
      el.classList.toggle('is-touch', isTouch());
      if (!k?.active) { st.hidden = true; return; }
      st.hidden = false;
      Object.assign(st.style, { left: `${Math.round(k.cx)}px`, top: `${Math.round(k.cy)}px` });
      st.querySelector('i').style.transform = `translate(${Math.round((k.x || 0) * 36)}px, ${Math.round((k.y || 0) * 36)}px)`;
    },
    layout,
  };
}
