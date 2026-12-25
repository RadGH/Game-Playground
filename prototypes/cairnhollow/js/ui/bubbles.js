// Cairnhollow — what people say, over their heads, one line at a time (kept apart so two never sit on each other).
import * as THREE from 'three';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createBubbles(app) {
  const layer = document.getElementById('bubbles');
  const live = [];            // { talk, i, t, el }
  const v = new THREE.Vector3();
  const LINE = 2.6;
  return {
    talk(t) {
      if (!app.settings.bubbles || app.mode !== 'play' || live.length >= 3) return;
      const a = app.mirror.byId.get(t.a); if (!a || (Math.floor(a.cell / (app.mirror.W * app.mirror.D)) > app.level)) return;
      const el = document.createElement('div'); el.style.opacity = 0; el.style.visibility = 'hidden'; el.className = 'ch-bubble' + (t.topic === 'romance' && t.good ? ' love' : !t.good ? ' bad' : '');
      layer.append(el);
      live.push({ talk: t, i: -1, t: 0, el });
    },
    update(dt) {
      const cam = app.view.camera, W = innerWidth, H = innerHeight, placed = [];
      for (let k = live.length - 1; k >= 0; k--) {
        const b = live[k];
        b.t -= dt;
        if (b.t <= 0) { b.i++; b.t = LINE; if (b.i >= b.talk.lines.length) { b.el.remove(); live.splice(k, 1); continue; } const l = b.talk.lines[b.i], p = app.mirror.byId.get(l.who); b.el.innerHTML = `<b>${esc(p?.short || '')}:</b> ${esc(l.text)}`; b.who = l.who; }
        const pos = app.people.posOf(b.who);
        if (!pos) { b.el.style.opacity = 0; b.el.style.visibility = 'hidden'; continue; }
        const p = app.mirror.byId.get(b.who);
        v.set(pos[0], pos[1] + (p?.look?.scale?.[0] || 1) * 1.95, pos[2]).project(cam);
        let x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
        const off = v.z > 1 || x < 100 || x > W - 100 || y < 150 || y > H - 120;
        for (const q of placed) if (Math.abs(q[0] - x) < 170 && Math.abs(q[1] - y) < 44) y = q[1] - 46;
        placed.push([x, y]);
        b.el.style.left = `${x}px`; b.el.style.top = `${y}px`; const hide = off || app.windows.count() > 0 || app.inspect.isOpen() && W < 760; b.el.style.opacity = hide ? 0 : 1; b.el.style.visibility = hide ? 'hidden' : 'visible';
      }
    },
  };
}
