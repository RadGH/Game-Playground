// Controller navigation for the Tabard page's side panel (banners round, 2026-12-03): the D-pad or left stick moves
// focus to the nearest control in that direction, A presses it, a slider takes left / right as its value, LB / RB
// switch tabs. Keyboards already work (Tab, Enter, Space, arrows on sliders). No-op without a gamepad.
export function padNav({ root, tabs }) {
  const vis = e => e.offsetParent !== null && !e.disabled;
  const list = () => [...root.querySelectorAll('button, input, select, summary')].filter(vis);   // summary: a section header (opens / closes it)
  function move(dx, dy) {
    const cur = document.activeElement, all = list();
    if (!all.includes(cur)) { all[0]?.focus(); return; }
    const r = cur.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    let best = null, bs = Infinity;
    for (const e of all) {
      if (e === cur) continue;
      const q = e.getBoundingClientRect(), ex = q.x + q.width / 2, ey = q.y + q.height / 2;
      const along = dx ? (ex - cx) * dx : (ey - cy) * dy; if (along <= 4) continue;
      const across = dx ? Math.abs(ey - cy) : Math.abs(ex - cx), s = along + across * 2.5;
      if (s < bs) { bs = s; best = e; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
  }
  function nudge(el, dir) {
    const step = Number(el.step) || 1; el.value = String(Math.min(Number(el.max), Math.max(Number(el.min), Number(el.value) + step * dir)));
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const held = new Map();   // button -> next repeat time
  function press(name, on, now, fn) {
    if (!on) { held.delete(name); return; }
    const t = held.get(name);
    if (t === undefined) { held.set(name, now + 380); fn(); } else if (now >= t) { held.set(name, now + 110); fn(); }
  }
  function tabStep(d) {
    const bs = [...tabs.querySelectorAll('button')], i = bs.findIndex(b => b.getAttribute('aria-selected') === 'true');
    bs[(i + d + bs.length) % bs.length]?.click();
  }
  function frame(now) {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const p = pads[0];
    if (p) {
      const b = i => !!p.buttons[i]?.pressed, ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      const el = document.activeElement, range = el?.type === 'range';
      press('up', b(12) || ay < -0.6, now, () => move(0, -1));
      press('down', b(13) || ay > 0.6, now, () => move(0, 1));
      press('left', b(14) || ax < -0.6, now, () => (range ? nudge(el, -1) : move(-1, 0)));
      press('right', b(15) || ax > 0.6, now, () => (range ? nudge(el, 1) : move(1, 0)));
      press('a', b(0), now, () => { if (held.get('a') > now + 300) document.activeElement?.click?.(); });
      press('lb', b(4), now, () => tabStep(-1));
      press('rb', b(5), now, () => tabStep(1));
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
