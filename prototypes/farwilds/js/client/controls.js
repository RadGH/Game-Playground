// Far Wilds — every input to the same few intents: move, look, Attack (down / up), Skill (down / aim / up), Jump, Dodge,
// Ultimate, and the windows. Phone first: a stick on the left, the three buttons where the right thumb rests (Attack
// biggest, Skill above-left of it, Dodge below-right), the Ultimate above them only when charged; a drag anywhere else
// turns the camera. Holding Skill and dragging off it aims the big spell (the drag's direction and length, turned by
// the camera, put the mark on the ground); letting go casts. Keys + mouse and a controller do the same (UI Kit bindings:
// one owner per key, rebindable in Settings → Controls).
//
//   const C = createControls({ host, T, B, onAct })     C.state: { move:{x,y}, device, aim:{dx,dy}|null, cursor:{nx,ny}|null }
//   C.showTouch(on)  C.setUlt(on, charge)  C.pollPad(dt)  C.takeLook() → [dx, dy]   C.keysDown(id)
//   onAct(name, phase, extra) — name: attack | skill | jump | dodge | ult | use | mount | bag | map | menu; phase: 'down' | 'up' | 'press'
import { createStick, bindButtons, freshTouchReset } from '../../../../uikit/js/touch.js';
import { icon } from './icons.js';

export const PLAY_KEYS = [
  { group: 'Move', id: 'north', name: 'Forward', keys: ['KeyW', 'ArrowUp'], pad: [] },
  { group: 'Move', id: 'south', name: 'Back', keys: ['KeyS', 'ArrowDown'], pad: [] },
  { group: 'Move', id: 'west', name: 'Left', keys: ['KeyA', 'ArrowLeft'], pad: [] },
  { group: 'Move', id: 'east', name: 'Right', keys: ['KeyD', 'ArrowRight'], pad: [] },
  { group: 'Move', id: 'camLeft', name: 'Turn the camera left', keys: ['KeyQ'], pad: [14] },
  { group: 'Move', id: 'camRight', name: 'Turn the camera right', keys: ['KeyE'], pad: [15] },
  { group: 'Fight', id: 'attack', name: 'Attack (tap: combo, hold: heavy)', keys: ['Mouse0', 'KeyJ'], pad: [2] },
  { group: 'Fight', id: 'skill', name: 'Skill (tap: quick, hold: aim the big one)', keys: ['Mouse2', 'KeyK'], pad: [3] },
  // #360: Jump and Dodge are two buttons
  { group: 'Move', id: 'jump', name: 'Jump (in the air: glide; at a wall: climb)', keys: ['Space'], pad: [0] },
  { group: 'Fight', id: 'dodge', name: 'Dodge', keys: ['ShiftLeft', 'KeyL'], pad: [4, 6] },
  { group: 'Move', id: 'mount', name: 'Call your mount, or get off', keys: ['KeyG'], pad: [13] },
  { group: 'Fight', id: 'ult', name: 'Ultimate', keys: ['KeyR'], pad: [5, 7] },
  { group: 'Fight', id: 'use', name: 'Use (talk, the board, a waystone, feed, ride, sail)', keys: ['KeyF'], pad: [1] },
  { group: 'Fight', id: 'potion', name: 'Drink from the belt', keys: ['Digit1'], pad: [12] },
  { group: 'Fight', id: 'portal', name: 'Town portal (home, and back again)', keys: ['KeyT'], pad: [11] },
  { group: 'Windows', id: 'achievements', name: 'Achievements', keys: ['KeyH'], pad: [] },
  { group: 'Windows', id: 'bag', name: 'Bag and gear', keys: ['KeyI', 'KeyB'], pad: [8] },
  { group: 'Windows', id: 'map', name: 'Map', keys: ['KeyM'], pad: [10] },
  { group: 'Windows', id: 'menu', name: 'Menu', keys: ['Escape'], pad: [9] },
];
const FIGHT = new Set(['attack', 'skill', 'jump', 'dodge', 'ult']);
const PRESS = ['bag', 'map', 'menu', 'use', 'mount', 'achievements', 'potion', 'portal'], IN_PLAY = ['use', 'mount', 'potion', 'portal'];

export function createControls({ host, T, B, onAct = () => {} }) {
  let bindings = B.load();
  const state = { move: { x: 0, y: 0 }, device: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', aim: null, cursor: null, look: [0, 0], skillHeld: false };
  const keys = new Set();
  const held = new Set();                        // fight buttons held (any device): one down → one up
  const down = (name, extra) => { if (held.has(name)) return; held.add(name); onAct(name, 'down', extra); };
  const up = (name, extra) => { if (!held.has(name)) return; held.delete(name); onAct(name, 'up', extra); };

  // ---------------------------------------------------------------- touch
  const el = document.createElement('div');
  el.className = 'fw-touch';
  el.innerHTML = `
    <div class="fw-stick" aria-label="Move"><i class="fw-stick-ring"></i><i class="fw-stick-knob" data-knob></i></div>
    <div class="fw-btns">
      <button type="button" class="fw-use" data-use hidden aria-label="Use">${icon('talk', 22)}<span data-uselabel>Use</span></button>
      <button type="button" class="fw-tb fw-tb-ult" data-a="ult" hidden aria-label="Ultimate">${icon('ult', 30)}<span>Ultimate</span></button>
      <button type="button" class="fw-tb fw-tb-skill" data-skill aria-label="Skill">${icon('skill', 28)}<span>Skill</span><i class="fw-cd" data-cd="tap"></i></button>
      <button type="button" class="fw-tb fw-tb-attack" data-a="attack" aria-label="Attack">${icon('attack', 34)}<span data-attacklabel>Attack</span><i class="fw-combo" data-combo></i></button>
      <button type="button" class="fw-tb fw-tb-dodge" data-a="dodge" aria-label="Dodge">${icon('dodge', 26)}<span>Dodge</span></button>
      <button type="button" class="fw-tb fw-tb-jump" data-a="jump" aria-label="Jump">${icon('jump', 24)}<span data-jumplabel>Jump</span></button>
      <button type="button" class="fw-tb fw-tb-mount" data-mount hidden aria-label="Mount">${icon('ride', 22)}<span data-mountlabel>Mount</span></button>
    </div>`;
  host.append(el);
  const knobRadius = e => Math.max(36, e.clientWidth * 0.36);
  const stick = createStick(el.querySelector('.fw-stick'), { radius: knobRadius, dead: [0.16, 0.16], onMove: (x, y) => { state.move = { x, y: -y }; if (x || y) state.device = 'touch'; } });
  // Use (talk, the board, a waystone): a plain tap, shown only when something is in reach
  const useBtn = el.querySelector('[data-use]');
  useBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); state.device = 'touch'; onAct('use', 'press'); });
  const mountBtn = el.querySelector('[data-mount]');
  mountBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); state.device = 'touch'; onAct('mount', 'press'); });
  const btns = bindButtons(el.querySelector('.fw-btns'), { onDown: id => { state.device = 'touch'; down(id); }, onUp: id => up(id) });
  // Skill: its own finger — a drag away from the button aims (screen px from where it was pressed)
  const sk = el.querySelector('[data-skill]');
  let skPtr = null, skX = 0, skY = 0;
  sk.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); try { sk.setPointerCapture(e.pointerId); } catch { /* lifted */ }
    skPtr = e.pointerId; skX = e.clientX; skY = e.clientY; state.device = 'touch'; state.aim = { dx: 0, dy: 0 }; sk.classList.add('on'); down('skill');
  });
  sk.addEventListener('pointermove', e => { if (e.pointerId === skPtr) state.aim = { dx: e.clientX - skX, dy: e.clientY - skY }; });
  const skEnd = e => { if (e && e.pointerId !== skPtr) return; skPtr = null; sk.classList.remove('on'); up('skill', { aim: state.aim }); state.aim = null; };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) sk.addEventListener(ev, skEnd);
  freshTouchReset(el, () => { stick.reset(); btns.reset(); if (skPtr != null) skEnd(); });

  // a drag on open ground turns the camera (any pointer not on a control)
  const looks = new Map();
  host.addEventListener('pointerdown', e => {
    if (e.target.closest('.fw-touch .fw-stick, .fw-touch button, #hud button, .fw-npc-tap, .uk-win, .rk-mini, .rk-fullmap')) return;
    if (e.pointerType === 'mouse' && e.button !== 1 && !(e.button === 0 && e.altKey)) return;   // the mouse: middle drag (or Alt + left) turns it
    looks.set(e.pointerId, [e.clientX, e.clientY]);
  });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') state.cursor = { nx: e.clientX / innerWidth * 2 - 1, ny: -(e.clientY / innerHeight) * 2 + 1, at: performance.now() };
    const p = looks.get(e.pointerId); if (!p) return;
    state.look[0] += e.clientX - p[0]; state.look[1] += e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
  });
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, e => looks.delete(e.pointerId));

  // ---------------------------------------------------------------- keys and mouse
  const actionOf = code => Object.keys(bindings).find(id => bindings[id].keys.includes(code));
  const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
  addEventListener('keydown', e => {
    if (typing(e) || e.repeat) return;
    const a = actionOf(e.code); if (!a) return;
    state.device = 'keys';
    keys.add(a);
    if (FIGHT.has(a)) { if (!document.querySelector('.uk-win')) { e.preventDefault(); down(a); } }
    else if (PRESS.includes(a)) { if ((a === 'use' || a === 'mount') && document.querySelector('.uk-win')) return; e.preventDefault(); onAct(a, 'press'); }
  });
  addEventListener('keyup', e => { const a = actionOf(e.code); if (!a) return; keys.delete(a); if (FIGHT.has(a)) up(a); });
  addEventListener('blur', () => { keys.clear(); for (const n of [...held]) up(n); });
  const canvas = host.querySelector('canvas');
  canvas?.addEventListener('mousedown', e => {
    const a = actionOf(`Mouse${e.button}`); if (!a || !FIGHT.has(a) || e.altKey) return;
    state.device = 'keys'; e.preventDefault(); down(a);
  });
  addEventListener('mouseup', e => { const a = actionOf(`Mouse${e.button}`); if (a && FIGHT.has(a)) up(a); });
  canvas?.addEventListener('contextmenu', e => e.preventDefault());
  canvas?.addEventListener('wheel', e => { state.zoom = (state.zoom || 1) * (e.deltaY > 0 ? 1.1 : 0.9); }, { passive: true });

  // ---------------------------------------------------------------- controller
  const padWas = new Set();
  function pollPad() {
    const pad = [...(navigator.getGamepads?.() || [])].find(p => p?.connected);
    if (!pad) return null;
    const dz = v => (Math.abs(v) < 0.18 ? 0 : v);
    const lx = dz(pad.axes[0] || 0), ly = dz(pad.axes[1] || 0), rx = dz(pad.axes[2] || 0), ry = dz(pad.axes[3] || 0);
    const any = lx || ly || rx || ry || pad.buttons.some(b => b.pressed);
    if (any) state.device = 'pad';
    if (state.device !== 'pad') return pad;
    state.move = { x: lx, y: -ly };
    if (state.skillHeld) state.padAim = { x: rx, y: -ry };            // the right stick aims while Skill is held
    else { state.look[0] += rx * 14; state.look[1] += ry * 9; }
    const nowDown = new Set();
    pad.buttons.forEach((b, i) => { if (b.pressed) nowDown.add(i); });
    const winOpen = !!document.querySelector('.uk-win');
    for (const [id, x] of Object.entries(bindings)) {
      for (const i of x.pad) {
        const was = padWas.has(i), is = nowDown.has(i);
        if (is && !was) { if (FIGHT.has(id)) { if (!winOpen) down(id); } else if (['bag', 'map', 'menu', 'achievements'].includes(id) || (IN_PLAY.includes(id) && !winOpen)) onAct(id, 'press'); }
        if (!is && was && FIGHT.has(id)) up(id);
      }
    }
    padWas.clear(); for (const i of nowDown) padWas.add(i);
    return pad;
  }

  return {
    el, state, keys,
    get bindings() { return bindings; },
    reload() { bindings = B.load(); },
    keyMove() {
      const x = (keys.has('east') ? 1 : 0) - (keys.has('west') ? 1 : 0), y = (keys.has('north') ? 1 : 0) - (keys.has('south') ? 1 : 0);
      return x || y ? { x, y } : null;
    },
    takeLook() { const l = state.look; state.look = [0, 0]; if (keys.has('camLeft')) l[0] -= 9; if (keys.has('camRight')) l[0] += 9; return l; },
    takeZoom() { const z = state.zoom || 1; state.zoom = 1; return z; },
    showTouch(on) { el.hidden = !on; if (!on) { stick.reset(); btns.reset(); } },
    /** What Use would do here (a label), or null: the touch button shows / hides; keys + pad read it from the hint. */
    setUse(label) { state.use = label; const on = !!label; if (useBtn.hidden === on) useBtn.hidden = !on; if (on) { const sp = useBtn.querySelector('[data-uselabel]'); if (sp.textContent !== label) sp.textContent = label; } },
    /** F2: what Jump does here (Climb, Glide, Fold, Let go, Leap) — the touch button's word; keys + pad read the bar. */
    setJump(label) { state.jumpWord = label; const sp = el.querySelector('[data-jumplabel]'); if (sp && sp.textContent !== label) { sp.textContent = label; const b = el.querySelector('[data-a=jump]'); b.classList.toggle('fw-ctx', label !== 'Jump'); b.setAttribute('aria-label', label); } },
    /** #361: Mount / Get off, or null (no mount yet): the button shows only when it can do something. */
    setMount(label) { state.mountWord = label; if (mountBtn.hidden === !!label) mountBtn.hidden = !label; if (label) { const sp = mountBtn.querySelector('[data-mountlabel]'); if (sp.textContent !== label) sp.textContent = label; } },
    /** F5: what Attack does here when there is nothing to fight (Mine, Chop, Pick, Cut, Skin), or null for Attack. */
    setAttack(label) { const sp = el.querySelector('[data-attacklabel]'), b = el.querySelector('[data-a=attack]'); const w = label || 'Attack'; if (sp && sp.textContent !== w) { sp.textContent = w; b.classList.toggle('fw-ctx', !!label); b.setAttribute('aria-label', w); } },
    setUlt(on) { const b = el.querySelector('[data-a=ult]'); if (b.hidden === on) b.hidden = !on; },
    releaseAll() { for (const n of [...held]) up(n); keys.clear(); },
    pollPad,
  };
}
