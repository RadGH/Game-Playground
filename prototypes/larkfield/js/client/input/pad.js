// Larkfield — the controller (PLAN §3.7 pad table; Lead L5): standard mapping, polled once a frame. Left stick moves
// (a radial dead zone; part-way = walk), A = the context action (held = along the row), every other button fires its
// action once on press. In menus only ☰ and B act here — the menus' own pad navigation (helper C) moves the
// highlight. Analogue triggers count as pressed past half way.
//   const pad = createPad(st, B); pad.poll() each frame; pad.id → the controller's name (hint glyphs)
import { PAD_BUTTONS } from './bindings.js';

export function createPad(st, B, { dead = 0.18 } = {}) {
  const was = new Array(PAD_BUTTONS.length).fill(false);
  const api = {
    id: '',
    poll() {
      const list = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()] : [];
      const p = list.find(g => g && g.connected && g.mapping === 'standard') || list.find(g => g && g.connected);
      if (!p) { st.padVec = [0, 0]; return; }
      api.id = p.id;
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0, m = Math.hypot(ax, ay);
      const k = m < dead ? 0 : Math.min(1, (m - dead) / (1 - dead)) / (m || 1);
      st.padVec = [ax * k, -ay * k];
      if (m > dead) st.use('pad');
      p.buttons.forEach((b, i) => {
        const on = typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5, name = PAD_BUTTONS[i];
        if (on === was[i]) return;
        was[i] = on;
        if (!name) return;
        st.use('pad');
        const a = B.actionForPad(name, st.ctx);
        if (!a) return;
        if (a.id === 'act') st.actPress(on, 'pad');
        else if (on) st.fire(a.id);
      });
    },
  };
  return api;
}
