// On-screen touch controls: a virtual stick and named action buttons (game-standards §1: a stick + big buttons with
// the action's name on them), with the iPhone rules built in (lessons rule 30):
//   - a fresh touch (the first finger of a new gesture) clears every finger iOS forgot to end — on `pointerdown` in the
//     capture phase, BEFORE the stick takes the new finger (a reset on touchstart wiped the stick's own finger: Wyrmroad
//     2026-11-20);
//   - pointer capture that throws (the finger already lifted) never breaks the control;
//   - buttons act on press for game actions, and report release so held actions (block, a channelled spell) work.
// Merged from Oathwild js/client/play/touch.js, Wyrmroad js/input/touch.js, Overdrive Frame, Rogueloot, Roverlands,
// Knockabout, Oddhaven, Thousandvale and Larkfield's copies of the same stick.
//
//   const stick = createStick(el, { radius: 56, dead: [0.18, 0.22], onMove: (x, y) => … })   x right +, y DOWN + (screen)
//   const btns  = bindButtons(root, { attr: 'data-a', onDown: (id, e) => …, onUp: (id, e) => … })
//   const off   = freshTouchReset(root, () => { stick.reset(); btns.reset(); })
//   const tc    = createTouchControls({ host, layout, onMove, onDown, onUp })   builds both from data (below)
//
// Layout data (configurable per game; the kit CSS places them in the safe areas, env(safe-area-inset-*)):
//   { stick: { side: 'left', size: 132 }, buttons: [{ id: 'attack', label: 'Attack', icon: '<svg…>', big: true, hold: false }],
//     side: 'right', prefix: 'uk' }

/** Clamp a drag (dx, dy px from the stick centre) to the ring and scale it to −1…1, with a dead zone per axis. */
export function stickVector(dx, dy, radius, dead = 0) {
  const [dzx, dzy] = Array.isArray(dead) ? dead : [dead, dead];
  const l = Math.hypot(dx, dy);
  if (l > radius) { dx = dx / l * radius; dy = dy / l * radius; }
  let x = dx / radius, y = dy / radius;
  if (Math.abs(x) < dzx) x = 0;
  if (Math.abs(y) < dzy) y = 0;
  return { x, y, knob: [dx, dy] };
}

const capture = (el, e) => { try { el.setPointerCapture?.(e.pointerId); } catch { /* the finger already lifted */ } };

/**
 * A stick on `el` (its first child `i` / the `knob` element moves with the finger). `radius` in px or a function of
 * the element (Wyrmroad: 36% of its width). onMove(x, y) with y DOWN the screen positive; onMove(0, 0) on release.
 */
export function createStick(el, { radius = 56, dead = 0, knob = el.querySelector('[data-knob]') || el.querySelector('i:last-child') || el.querySelector('i'), onMove = () => {}, onStart = null } = {}) {
  let id = null, cx = 0, cy = 0;
  const R = () => (typeof radius === 'function' ? radius(el) : radius);
  const move = e => {
    if (e.pointerId !== id) return;
    const v = stickVector(e.clientX - cx, e.clientY - cy, R(), dead);
    if (knob) knob.style.transform = `translate(${v.knob[0]}px, ${v.knob[1]}px)`;
    onMove(v.x, v.y);
  };
  const end = e => { if (!e || e.pointerId === id) reset(); };
  function reset() { if (id === null && !knob?.style.transform) return; id = null; if (knob) knob.style.transform = ''; onMove(0, 0); }
  el.addEventListener('pointerdown', e => {
    onStart?.(e);
    e.preventDefault(); capture(el, e);
    const r = el.getBoundingClientRect(); id = e.pointerId; cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    move(e);
  });
  el.addEventListener('pointermove', move);
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, end);
  return { el, reset, get active() { return id !== null; }, get pointer() { return id; } };
}

/**
 * Buttons under `root` carrying `attr` (default data-a). onDown(id, e) as the finger lands, onUp(id, e) as it lifts or
 * slides off. A button stays "on" (class `on`) while any finger holds it. `slideOff`: no pointer capture, and sliding
 * the finger off the button lets it go (Oathwild's Attack / Dodge); default: the button keeps the finger until it lifts.
 */
export function bindButtons(root, { attr = 'data-a', onDown = () => {}, onUp = () => {}, onStart = null, slideOff = false } = {}) {
  const held = new Map();       // pointerId → id
  const sel = `[${attr}]`, key = attr.replace(/^data-/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  root.addEventListener('pointerdown', e => {
    const b = e.target.closest(sel); if (!b || !root.contains(b)) return;
    onStart?.(e);
    e.preventDefault(); if (!slideOff) capture(b, e);
    const id = b.dataset[key]; held.set(e.pointerId, id); b.classList.add('on');
    onDown(id, e);
  });
  const up = e => {
    const id = held.get(e.pointerId); if (id == null) return;
    held.delete(e.pointerId);
    if (![...held.values()].includes(id)) root.querySelector(`[${attr}="${id}"]`)?.classList.remove('on');
    onUp(id, e);
  };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(ev, up);
  if (slideOff) root.addEventListener('pointerout', e => { const b = e.target.closest?.(sel); if (b && !b.contains(e.relatedTarget)) up(e); });
  root.addEventListener('contextmenu', e => e.preventDefault());
  return {
    held: () => new Set(held.values()),
    reset() { const ids = [...new Set(held.values())]; held.clear(); root.querySelectorAll(`${sel}.on`).forEach(b => b.classList.remove('on')); for (const id of ids) onUp(id, null); },
  };
}

/** A fresh touch (no other finger down) clears whatever iOS forgot. Runs in the capture phase, before any control. */
export function freshTouchReset(root, reset) {
  const fn = e => { if (e.pointerType === 'touch' && e.isPrimary) reset(e); };
  root.addEventListener('pointerdown', fn, { capture: true });
  return () => root.removeEventListener('pointerdown', fn, { capture: true });
}

const escHtml = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/**
 * A whole touch layer from data: the stick on one side, the buttons on the other, inside the safe areas. Returns
 * { el, stick, buttons, show(on), setLabel(id, text), destroy() }. The game reads onMove / onDown / onUp.
 */
export function createTouchControls({ host = document.body, layout = {}, onMove = () => {}, onDown = () => {}, onUp = () => {} } = {}) {
  const p = layout.prefix || 'uk';
  const el = document.createElement('div');
  el.className = `${p}-touch ${p}-touch-${layout.side === 'left' ? 'flip' : 'std'}`;
  const size = layout.stick?.size || 132;
  el.style.setProperty('--uk-stick', `${size}px`);
  el.innerHTML = `${layout.stick === false ? '' : `<div class="${p}-stick" aria-label="Move"><i class="${p}-stick-ring"></i><i class="${p}-stick-knob" data-knob></i></div>`}
    <div class="${p}-tbtns">${(layout.buttons || []).map(b => `<button type="button" class="${p}-tb${b.big ? ` ${p}-tb-big` : ''}" data-a="${escHtml(b.id)}" aria-label="${escHtml(b.label)}">${b.icon || ''}<span>${escHtml(b.label)}</span></button>`).join('')}</div>`;
  host.append(el);
  const stickEl = el.querySelector(`.${p}-stick`);
  const stick = stickEl ? createStick(stickEl, { radius: layout.stick?.radius || (e => Math.max(36, e.clientWidth * 0.36)), dead: layout.stick?.dead ?? [0.18, 0.18], onMove }) : null;
  const buttons = bindButtons(el.querySelector(`.${p}-tbtns`), { onDown, onUp });
  const offFresh = freshTouchReset(el, () => { stick?.reset(); buttons.reset(); });
  return {
    el, stick, buttons,
    show(on) { el.hidden = !on; if (!on) { stick?.reset(); buttons.reset(); } },
    setLabel(id, text) { const s = el.querySelector(`[data-a="${id}"] span`); if (s) s.textContent = text; },
    destroy() { offFresh(); stick?.reset(); buttons.reset(); el.remove(); },
  };
}
