// Larkfield — the input door (PLAN §3.7; Lead L5). app.js makes one and polls it once a frame BEFORE stepping the sim
// (PLAN §5.3 frame order: read input → step → draw).
//
//   import { createInput } from './input/index.js';
//   const I = createInput({ bindings: json, canvas, touchEl, stickZone: () => hudLayout(...).stickZone, overrides });
//   const f = I.poll(dt) → {
//     move: [mx, mz]            world direction, |m| ≤ 1 (mz < 0 = north = up the screen; W / stick up)
//     walk: bool                Shift held, or the stick / pad pushed part-way (jogging is the default)
//     act: { down, pressed, released, held (seconds), row }   row = held long enough to work along the row (hold-to-row)
//     actions: [ids]            fired this frame: tool_prev, tool_next, slot_1…slot_10, backpack, journal, map, people,
//                               skills, menu, cancel, zoom_in, zoom_out, recentre, chat, perf, tune
//     tap: { x, y, button } | null   a tap / click on the world (CSS px): R.groundAt(x, y) → walk there and act (left)
//                               or look closer (right)
//     device: keys | mouse | pad | touch,   stick: { active, cx, cy, x, y }  (helper C's HUD draws it: ui.input(...))
//   }
//   I.press('act', down)         the HUD's context button (ui.on('hud', e) → e.act === 'act')
//   I.setContext('play' | 'menu')  a window open: no moving, menus take the keys (only ☰ / B / Esc act here)
//   I.hint(actionId) → 'E' | 'A' | '' (touch)   for labels ("E Water"); I.B (the binding table) · I.dispose()
// The sim's `in` message (js/net/protocol.js): { seq, mx: f.move[0], mz: f.move[1], act: f.act.down, held: f.act.row }.
import { createBindings, MOVE_KEYS } from './bindings.js';
import { attachKeyboard } from './keyboard.js';
import { attachTouch } from './touch.js';
import { createPad } from './pad.js';
import { hintFor, padFamily } from './hints.js';
import { createCursor } from './cursor.js';

export const ROW_AFTER = 0.35;           // seconds the context action is held before it works along the row

/** The pure part: combine the sources into one move (tests use this). */
export function combineMove({ keys = [], stick = [0, 0], pad = [0, 0], shift = false }) {
  let kx = 0, ky = 0;
  for (const k of keys) { const v = MOVE_KEYS[k]; if (v) { kx += v[0]; ky += v[1]; } }
  const kl = Math.hypot(kx, ky);
  let x = 0, y = 0, partial = false;
  if (kl > 0) { x = kx / kl; y = ky / kl; }
  else {
    const s = Math.hypot(stick[0], stick[1]) > Math.hypot(pad[0], pad[1]) ? stick : pad, m = Math.hypot(s[0], s[1]);
    if (m > 0.05) { const c = Math.min(1, m); x = s[0] / m * c; y = s[1] / m * c; partial = m < 0.6; }
  }
  return { move: [x, -y], walk: shift || partial };
}

export function createInput({ bindings, canvas = null, touchEl = canvas, stickZone = () => null, overrides = {}, target = typeof window !== 'undefined' ? window : null } = {}) {
  const B = createBindings(bindings, overrides);
  const cursor = typeof document !== 'undefined' ? createCursor() : { device() {} };
  const fired = [];
  const st = {
    ctx: 'play', device: 'keys', keys: new Set(), stick: { active: false, cx: 0, cy: 0, x: 0, y: 0 }, stickVec: [0, 0], padVec: [0, 0],
    tap: null, pointer: null, act: { down: false, src: new Set(), pressed: false, released: false, held: 0 },
    use(d) { if (st.device !== d) { st.device = d; cursor.device(d); } },
    fire(id) { fired.push(id); },
    actPress(on, src) {
      const A = st.act, was = A.src.size > 0;
      if (on) A.src.add(src); else A.src.delete(src);
      const now = A.src.size > 0;
      if (now && !was) A.pressed = true;
      if (!now && was) A.released = true;
    },
  };
  const off = [];
  if (target) off.push(attachKeyboard(st, B, { target, canvas }));
  if (touchEl) off.push(attachTouch(st, { el: touchEl, zone: stickZone }));
  const pad = createPad(st, B);
  return {
    B, state: st,
    setContext(c) { st.ctx = c; if (c !== 'play') { st.actPress(false, 'keys'); st.actPress(false, 'hud'); st.actPress(false, 'pad'); } },
    press(id, down) { if (id === 'act') st.actPress(down, 'hud'); else if (down) st.fire(id); },
    hint: id => hintFor(B, id, st.device, padFamily(pad.id)),
    poll(dt) {
      pad.poll();
      const A = st.act;
      A.down = A.src.size > 0;
      A.held = A.down ? A.held + dt : 0;
      const shift = st.keys.has('ShiftLeft') || st.keys.has('ShiftRight');
      const m = st.ctx === 'play' ? combineMove({ keys: [...st.keys], stick: st.stickVec, pad: st.padVec, shift }) : { move: [0, 0], walk: false };
      const out = {
        move: m.move, walk: m.walk,
        act: { down: A.down, pressed: A.pressed, released: A.released, held: A.held, row: A.down && A.held >= ROW_AFTER },
        actions: st.ctx === 'play' ? fired.splice(0) : fired.splice(0).filter(id => B.get(id)?.ctx.includes(st.ctx)),
        tap: st.ctx === 'play' ? st.tap : null, device: st.device, stick: { ...st.stick }, pointer: st.pointer,
      };
      A.pressed = A.released = false; st.tap = null;
      return out;
    },
    dispose() { for (const f of off) f(); },
  };
}
