// The minimap and the mission map (owner report 2026-11-18: "There are no indicators. There is no minimap"). The city
// drawn as a small diamond turned the same way as the screen (up on the map = up on the screen): buildings, your frame,
// teammates, enemies, and the mission's targets from render/targets.js pulsing in their colour. The corner minimap is
// for wide screens; the mission map (Tab / M / controller View / the Map button) fills the screen on any device and
// doesn't pause the mission.
import { toScreen } from '../../../../citykit/js/iso.js';
import { objectiveTargets } from '../render/targets.js';
import { drawMapGround } from '../render/city-ground.js';   // round 7: a city layout's water, rails, parks
import { jamFields, inJam } from '../sim/jam.js';             // #119: radar static round army jammers

/** One tile of radar static (grey speckle + faint scan bands), made once and scrolled about so it crawls. */
let NOISE = null;
function noise() {
  if (NOISE) return NOISE;
  const n = 96, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n * n; i++) { const band = 0.75 + 0.25 * Math.sin(Math.floor(i / n) * 0.9), v = rnd() < 0.5 ? 40 + rnd() * 50 : 150 + rnd() * 105; im.data[i * 4] = v * band; im.data[i * 4 + 1] = v * band; im.data[i * 4 + 2] = Math.min(255, v * band + 12); im.data[i * 4 + 3] = rnd() < 0.18 ? 0 : 255; }
  g.putImageData(im, 0, 0); return (NOISE = c);
}

export class MiniMap {
  constructor(root) {
    this.small = document.createElement('canvas'); this.small.className = 'of-minimap-hud'; this.small.setAttribute('aria-hidden', 'true');
    this.big = document.createElement('div'); this.big.className = 'of-mapsheet'; this.big.hidden = true; this.big.setAttribute('role', 'dialog'); this.big.setAttribute('aria-label', 'Mission map');
    this.big.innerHTML = `<div class="of-mapsheet-card"><header><h2>Mission map</h2><button type="button" class="of-btn of-small" data-a="close">Close</button></header><canvas></canvas>
      <ul class="of-map-key"><li><i style="--c:#ffb02e"></i>You</li><li><i style="--c:#3ff0ff"></i>Team</li><li><i style="--c:#ff4a3a"></i>Enemies</li><li><i style="--c:#ffd34a" class="of-ring"></i>Targets</li><li><i style="--c:#5fffb0" class="of-ring"></i>Dropship</li><li class="of-key-jam" hidden><i class="of-static"></i>Jammed</li></ul></div>`;
    this.bigCv = this.big.querySelector('canvas');
    this.big.querySelector('[data-a="close"]').addEventListener('click', () => this.toggle(false));
    this.big.addEventListener('click', e => { if (e.target === this.big) this.toggle(false); });
    root.append(this.small); document.body.append(this.big);   // the sheet over everything (the phone's touch buttons too)
    this.n = 0; this.cacheKey = '';
  }
  get open() { return !this.big.hidden; }
  // the controls and weapon list under the sheet are hidden while it is open: through the dim backing their words ran
  // into the map's legend on a phone (walk 2026-11-28: "Left pod" over "Enemies")
  toggle(on = !this.open) { this.big.hidden = !on; document.body.classList.toggle('of-map-open', on); if (on) this.n = 0; }

  /** Called every frame by the HUD; redraws a few times a second. */
  frame(S, me, t) {
    if (!S?.world) return;
    if (this.n++ % 5) return;
    if (this.small.offsetParent) this._draw(this.small, S, me, t, 180, 120);
    if (this.open) { const r = this.big.querySelector('.of-mapsheet-card').getBoundingClientRect(); this._draw(this.bigCv, S, me, t, Math.max(200, r.width - 32), Math.max(160, Math.min(innerHeight * 0.7, r.width * 0.62))); }
  }

  _draw(cv, S, me, t, w, h) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
    const W = S.world, g = cv.getContext('2d');
    // fit the whole district's diamond into the canvas
    const c = [toScreen(0, 0, 0, 0), toScreen(W.w, 0, 0, 0), toScreen(W.w, W.h, 0, 0), toScreen(0, W.h, 0, 0)];
    const minX = Math.min(...c.map(p => p.sx)), maxX = Math.max(...c.map(p => p.sx)), minY = Math.min(...c.map(p => p.sy)), maxY = Math.max(...c.map(p => p.sy));
    const k = Math.min((w - 12) / (maxX - minX), (h - 12) / (maxY - minY)) * dpr;
    const ox = (cv.width - (maxX - minX) * k) / 2 - minX * k, oy = (cv.height - (maxY - minY) * k) / 2 - minY * k;
    const P = (x, z) => { const s = toScreen(x, z, 0, 0); return [ox + s.sx * k, oy + s.sy * k]; };
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = 'rgba(8, 11, 18, 0.82)'; g.beginPath(); c.forEach((p, i) => { const q = [ox + p.sx * k, oy + p.sy * k]; i ? g.lineTo(...q) : g.moveTo(...q); }); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(120, 140, 170, 0.5)'; g.lineWidth = dpr; g.stroke();
    const foot = (x, z, fw, fd) => { g.beginPath(); [[x, z], [x + fw, z], [x + fw, z + fd], [x, z + fd]].forEach((q, i) => (i ? g.lineTo(...P(...q)) : g.moveTo(...P(...q)))); g.closePath(); };
    drawMapGround(S.def.map, (x, z, fw, fd, col) => { foot(x, z, fw, fd); g.fillStyle = col; g.fill(); });
    for (const l of W.lots) { if (!l.solid && !l.recipe) continue; foot(l.x, l.z, l.w, l.d); g.fillStyle = l.stage >= 3 ? 'rgba(90, 80, 70, 0.55)' : l.natural ? 'rgba(70, 130, 70, 0.8)' : 'rgba(118, 130, 152, 0.85)'; g.fill(); }
    const pulse = 0.5 + 0.5 * Math.sin(t * 5), dot = (x, z, r, col) => { const [px, py] = P(x, z); g.fillStyle = col; g.beginPath(); g.arc(px, py, r * dpr, 0, Math.PI * 2); g.fill(); };
    // targets: the building itself lit, a pulsing ring on the rest
    for (const tg of objectiveTargets(S)) {
      if (tg.lot) { foot(tg.lot.x, tg.lot.z, tg.lot.w, tg.lot.d); g.fillStyle = tg.color; g.globalAlpha = 0.55 + 0.45 * pulse; g.fill(); g.globalAlpha = 1; }
      const [px, py] = P(tg.x, tg.z), rr = (5 + 3 * pulse) * dpr;
      g.strokeStyle = tg.color; g.lineWidth = 2 * dpr; g.beginPath(); g.ellipse(px, py, rr * 1.4, rr * 0.8, 0, 0, Math.PI * 2); g.stroke();
    }
    if (S.phase !== 'extract' && S.def.extract) { const [px, py] = P(S.def.extract.x, S.def.extract.z); g.strokeStyle = 'rgba(95,255,176,0.6)'; g.lineWidth = 1.5 * dpr; g.beginPath(); g.ellipse(px, py, 6 * dpr, 3.5 * dpr, 0, 0, Math.PI * 2); g.stroke(); }   // home, always
    // #119: static over every jammer's field — buildings and enemies inside it don't show (the jammer itself neither)
    const jam = jamFields(S); this._jamStatic(g, jam, P, k, t, dpr);
    for (const e of S.enemies) if (!e.dead && e.state !== 'warn' && !e.hidden && !inJam(jam, e.x, e.z)) dot(e.x, e.z, e.boss ? 4 : (S.kinds[e.kind]?.radius || 0.1) > 0.2 ? 2.2 : 1.3, '#ff4a3a');
    for (const m of S.mechs) { if (m === me) continue; dot(m.x, m.z, 3, m.team === 'enemy' || (me && S.versus && m.team !== me.team) ? '#ff4a3a' : '#3ff0ff'); }
    for (const a of S.allies || []) if (!a.down && !a.arrived) dot(a.x, a.z, 2.6, '#3ff0ff');
    if (me && inJam(jam, me.x, me.z)) {          // your own frame inside a field: the whole picture crackles, a word says why
      g.save(); g.imageSmoothingEnabled = false; g.globalAlpha = 0.16 + 0.06 * Math.sin(t * 23); g.drawImage(noise(), (t * 211) % 64, (t * 97) % 64, 32, 32, 0, 0, cv.width, cv.height); g.restore();
      g.save(); g.font = `700 ${Math.round(10 * dpr)}px "Chakra Petch", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.fillStyle = '#ffb02e';
      g.strokeText('SIGNAL JAMMED', cv.width / 2, cv.height - 3 * dpr); g.fillText('SIGNAL JAMMED', cv.width / 2, cv.height - 3 * dpr); g.restore();
    }
    if (cv === this.bigCv) { const key = this.big.querySelector('.of-key-jam'); if (key.hidden !== !jam.length) key.hidden = !jam.length; }
    if (me) { dot(me.x, me.z, 5, '#ffb02e'); const [px, py] = P(me.x, me.z), [qx, qy] = P(me.x + Math.cos(me.aim) * 1.6, me.z + Math.sin(me.aim) * 1.6); g.strokeStyle = '#ffb02e'; g.lineWidth = 1.5 * dpr; g.beginPath(); g.moveTo(px, py); g.lineTo(qx, qy); g.stroke(); }
  }
  /** Radar static inside each jamming field: the iso circle filled with crawling speckle, a soft fringe of thinner
   *  static round its edge, and a thin amber rim so the edge reads as a field (not a smudge). */
  _jamStatic(g, fields, P, k, t, dpr) {
    if (!fields.length) return;
    const N = noise();
    for (const f of fields) {
      const [cx, cy] = P(f.x, f.z), [ex] = P(f.x + f.r * Math.SQRT1_2, f.z - f.r * Math.SQRT1_2), rx = Math.abs(ex - cx) || f.r * k, ry = rx / 2;
      for (const [s, a] of [[1.12, 0.35], [1, 0.82]]) {     // the fringe, then the solid middle
        g.save(); g.imageSmoothingEnabled = false; g.beginPath(); g.ellipse(cx, cy, rx * s, ry * s, 0, 0, Math.PI * 2); g.clip();
        g.globalAlpha = a * (0.88 + 0.12 * Math.sin(t * 17 + f.x));
        const ox = Math.floor((t * 173 + f.x * 31) % 48), oy = Math.floor((t * 89 + f.z * 17) % 48);
        g.drawImage(N, ox, oy, 48, 48, cx - rx * s, cy - ry * s, rx * s * 2, ry * s * 2);
        g.restore();
      }
      g.save(); g.strokeStyle = 'rgba(255,176,46,0.45)'; g.lineWidth = 1 * dpr; g.setLineDash([3 * dpr, 3 * dpr]); g.lineDashOffset = -t * 10 * dpr;
      g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.stroke(); g.restore();
    }
  }
  dispose() { this.small.remove(); this.big.remove(); document.body.classList.remove('of-map-open'); }
}
