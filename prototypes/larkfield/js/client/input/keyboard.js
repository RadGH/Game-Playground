// Larkfield — keys and the mouse (PLAN §3.7; Lead L5). Feeds the shared input state (index.js): held keys, pressed
// actions, the context action held for hold-to-row, mouse clicks on the world (left = act there, right = inspect), the
// wheel (previous / next tool). Typing in a text box never moves the farmer. Keys the game owns in play don't do their
// browser thing (Tab focus jumps, Space scrolling).
//   attachKeyboard(st, B, { target, canvas }) → detach()
const typing = e => { const t = e.target; return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '')); };

export function attachKeyboard(st, B, { target = window, canvas = null } = {}) {
  const isAct = code => B.actionForKey(code, st.ctx)?.id === 'act';
  const down = e => {
    if (typing(e)) return;
    st.use('keys');
    const a = B.actionForKey(e.code, st.ctx);
    if (e.repeat) { if (a) e.preventDefault(); return; }
    st.keys.add(e.code);
    if (!a) return;
    if (st.ctx === 'play' || a.id === 'menu') e.preventDefault();
    if (a.id === 'act') st.actPress(true, 'keys');
    else if (!a.axis && a.id !== 'walk') st.fire(a.id);
  };
  const up = e => {
    st.keys.delete(e.code);
    if (isAct(e.code) && ![...st.keys].some(isAct)) st.actPress(false, 'keys');
  };
  const blur = () => { st.keys.clear(); st.actPress(false, 'keys'); };
  // the mouse on the world (the canvas): left = the context action at that spot, right = look closer
  const mdown = e => {
    if (e.pointerType !== 'mouse') return;
    st.use('mouse');
    const which = e.button === 2 ? 'right' : e.button === 0 ? 'left' : null;
    if (which) st.tap = { x: e.clientX, y: e.clientY, button: which };
  };
  const ctxMenu = e => e.preventDefault();
  const wheel = e => {
    if (st.ctx !== 'play') return;
    st.use('mouse');
    const a = B.actionForMouse(e.deltaY < 0 ? 'wheel_up' : 'wheel_down', st.ctx);
    if (a) { e.preventDefault(); st.fire(a.id); }
  };
  const move = e => { if (e.pointerType === 'mouse') { st.pointer = { x: e.clientX, y: e.clientY }; st.use('mouse'); } };
  target.addEventListener('keydown', down); target.addEventListener('keyup', up); window.addEventListener('blur', blur);
  if (canvas) {
    canvas.addEventListener('pointerdown', mdown); canvas.addEventListener('contextmenu', ctxMenu);
    canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('pointermove', move);
  }
  return () => {
    target.removeEventListener('keydown', down); target.removeEventListener('keyup', up); window.removeEventListener('blur', blur);
    if (canvas) {
      canvas.removeEventListener('pointerdown', mdown); canvas.removeEventListener('contextmenu', ctxMenu);
      canvas.removeEventListener('wheel', wheel); canvas.removeEventListener('pointermove', move);
    }
  };
}
