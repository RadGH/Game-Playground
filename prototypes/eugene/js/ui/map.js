// Eugene Drive — the map: the whole area from the map data (what covers the ground, every road by kind, the rail lines,
// the places), where you are and which way you face. Drag to move, wheel / pinch / the buttons to zoom; tap a spot for
// its street and a Go there.
import { decodeLine } from '../world/format.js';
import { fmt } from '../../../../shared/format.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROAD_STYLE = {
  motorway1: ['#f2a35a', 3.2], freeway: ['#f2a35a', 3.6], ramp: ['#e8a060', 1.8], carriage: ['#f5d27a', 2.4], avenue: ['#f5d27a', 2.8], highway4: ['#f5d27a', 2.6], expressway: ['#f2a35a', 3],
  rural: ['#f7e3a2', 2], collector: ['#ffffff', 2], oneway: ['#ffffff', 1.9], boulevard: ['#ffffff', 2.4], street: ['#ffffff', 1.3], alley: ['#e6e1d8', 0.8], dirt: ['#c9b28a', 0.9], gravel: ['#d4c9b0', 0.9], path: ['#8fb879', 0.7],
};
let mapData = null;

export async function openMap(app) {
  if (!mapData) mapData = fetch(app.base + 'map.json').then(r => r.json()).then(m => ({ roads: m.roads.map(([k, n, p]) => ({ kind: app.world.kinds[k], name: app.world.names[n], pts: decodeLine(p) })), rail: m.rail.map(p => decodeLine(p)) }));
  const W = app.world, B = W.bounds;
  const me = () => { const p = app.car.seated ? app.car.seated.state.pos : app.walker.pos; return { x: p[0], z: p[2] }; };
  const v = { cx: me().x, cz: me().z, scale: 0.35, pick: null };          // pixels a metre
  let cv, ctx, data = null, landImg = app.far.landTexture.image;
  const win = app.windows.open({
    id: 'map', title: 'Map', size: 'full', cls: 'eu-win eu-mapwin',
    render(body) {
      body.innerHTML = `<div class="eu-map"><canvas aria-label="Map of the area"></canvas>
        <div class="eu-map-zoom"><button type="button" data-z="1.5" aria-label="Zoom in">+</button><button type="button" data-z="0.667" aria-label="Zoom out">−</button><button type="button" data-me>You</button></div>
        <div class="eu-map-card" hidden></div>
        <p class="eu-map-credit">Map data © OpenStreetMap contributors</p></div>`;
      cv = body.querySelector('canvas'); ctx = cv.getContext('2d');
      const card = body.querySelector('.eu-map-card');
      body.querySelector('.eu-map-zoom').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.me != null) { const m = me(); v.cx = m.x; v.cz = m.z; } else v.scale = Math.max(0.02, Math.min(6, v.scale * Number(b.dataset.z))); draw(); };
      // pan / pinch / tap
      const pts = new Map(); let moved = 0, pinch = null;
      cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture?.(e.pointerId); moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: v.scale }; } });
      cv.addEventListener('pointermove', e => {
        const p = pts.get(e.pointerId); if (!p) return;
        if (pts.size === 2 && pinch) { pts.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...pts.values()]; v.scale = Math.max(0.02, Math.min(6, pinch.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d)); moved = 99; draw(); return; }
        const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy);
        v.cx -= dx / v.scale; v.cz -= dy / v.scale; pts.set(e.pointerId, [e.clientX, e.clientY]); draw();
      });
      const up = e => {
        if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
        if (moved < 6 && pts.size === 0) {
          const r = cv.getBoundingClientRect(), x = v.cx + (e.clientX - r.left - r.width / 2) / v.scale, z = v.cz + (e.clientY - r.top - r.height / 2) / v.scale;
          v.pick = { x, z }; showCard(card); draw();
        }
      };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      cv.addEventListener('wheel', e => { e.preventDefault(); v.scale = Math.max(0.02, Math.min(6, v.scale * (e.deltaY < 0 ? 1.15 : 0.87))); draw(); }, { passive: false });
      card.onclick = e => { const b = e.target.closest('[data-go]'); if (!b || !v.pick) return; app.goTo(v.pick.x, v.pick.z, v.pick.label || 'the spot you picked', { foot: b.dataset.go === 'foot' }); };
      new ResizeObserver(draw).observe(cv);
      mapData.then(d => { data = d; draw(); });
      draw();
    },
  });
  function nearestRoad(x, z) {
    if (!data) return null;
    let best = null, bd = 60;
    for (const r of data.roads) { if (!r.name) continue; const P = r.pts; for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i]; if (Math.min(ax, bx) - bd > x || Math.max(ax, bx) + bd < x || Math.min(az, bz) - bd > z || Math.max(az, bz) + bd < z) continue; const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < bd) { bd = d; best = r; } } }
    return best;
  }
  function showCard(card) {
    const p = v.pick, road = nearestRoad(p.x, p.z);
    let place = null, pd = Infinity;
    for (const q of W.places) { if (!q.name) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < pd) { pd = d; place = q; } }
    p.label = road?.name || (pd < 600 ? place.name : 'the spot you picked');
    const m = me(), d = Math.hypot(p.x - m.x, p.z - m.z);
    card.hidden = false;
    card.innerHTML = `<b>${esc(road?.name || 'Off the road')}</b><span>${pd < 1500 && place ? 'Near ' + esc(place.name) + ' · ' : ''}${fmt(d / 1000, { decimals: 1 })} km from you</span>
      <div class="eu-map-go"><button type="button" class="eu-primary" data-go="car">Go there${app.car.seated ? '' : ' (car)'}</button><button type="button" data-go="foot">On foot</button></div>`;
  }
  function draw() {
    if (!cv) return;
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    if (!r.width) return;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#20282d'; ctx.fillRect(0, 0, r.width, r.height);
    const X = x => r.width / 2 + (x - v.cx) * v.scale, Z = z => r.height / 2 + (z - v.cz) * v.scale;
    const L = W.land;
    ctx.imageSmoothingEnabled = v.scale < 0.2;
    ctx.drawImage(landImg, X(L.x0), Z(L.z0), L.w * L.step * v.scale, L.h * L.step * v.scale);
    if (data) {
      const minW = v.scale < 0.08 ? new Set(['motorway1', 'freeway', 'ramp', 'carriage', 'avenue', 'highway4', 'rural', 'expressway']) : v.scale < 0.25 ? new Set(['motorway1', 'freeway', 'ramp', 'carriage', 'avenue', 'highway4', 'rural', 'expressway', 'collector', 'oneway', 'street']) : null;
      const x0 = v.cx - r.width / 2 / v.scale - 50, x1 = v.cx + r.width / 2 / v.scale + 50, z0 = v.cz - r.height / 2 / v.scale - 50, z1 = v.cz + r.height / 2 / v.scale + 50;
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.strokeStyle = '#4a3f36'; ctx.lineWidth = Math.max(1, 2.2 * Math.min(1, v.scale * 3)); ctx.setLineDash([4, 3]);
      for (const P of data.rail) { if (!P.some(([x, z]) => x > x0 && x < x1 && z > z0 && z < z1)) continue; ctx.beginPath(); P.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Z(z)) : ctx.moveTo(X(x), Z(z)))); ctx.stroke(); }
      ctx.setLineDash([]);
      for (const pass of [0, 1]) for (const rd of data.roads) {
        if (minW && !minW.has(rd.kind)) continue;
        const P = rd.pts; if (!P.some(([x, z]) => x > x0 && x < x1 && z > z0 && z < z1)) continue;
        const [col, w] = ROAD_STYLE[rd.kind] || ['#ffffff', 1];
        const px = Math.max(0.8, w * Math.min(2.4, Math.max(0.5, v.scale * 4)));
        ctx.strokeStyle = pass ? col : 'rgba(30,30,30,0.55)'; ctx.lineWidth = pass ? px : px + 1.6;
        ctx.beginPath(); P.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Z(z)) : ctx.moveTo(X(x), Z(z)))); ctx.stroke();
      }
    }
    // places
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const shown = [];
    const BIG = { city: 1, town: 1, village: 2, suburb: 2, neighbourhood: 3, park: 3, university: 2, peak: 3, stadium: 3, mall: 3, retail: 3, golf_course: 4, hamlet: 4 };
    for (const p of [...W.places].sort((a, b) => (BIG[a.kind] || 9) - (BIG[b.kind] || 9))) {
      const lvl = BIG[p.kind]; if (!lvl || !p.name) continue;
      if (lvl >= 3 && v.scale < 0.12) continue; if (lvl >= 4 && v.scale < 0.3) continue;
      const x = X(p.x), y = Z(p.z); if (x < -50 || y < -20 || x > r.width + 50 || y > r.height + 20) continue;
      if (shown.some(([a, b]) => Math.abs(a - x) < 90 && Math.abs(b - y) < 18)) continue;
      shown.push([x, y]);
      ctx.font = `${lvl <= 1 ? 700 : 600} ${lvl <= 1 ? 17 : lvl === 2 ? 14 : 12}px Barlow, system-ui, sans-serif`;
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(15,20,25,0.85)'; ctx.strokeText(p.name, x, y); ctx.fillStyle = p.kind === 'peak' ? '#f3e3c4' : '#ffffff'; ctx.fillText(p.name, x, y);
    }
    // the picked spot and you
    if (v.pick) { ctx.fillStyle = '#ff7a62'; ctx.beginPath(); ctx.arc(X(v.pick.x), Z(v.pick.z), 6, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
    const m = me(), yaw = app.car.seated ? (() => { const q = app.car.seated.pose.quat; return Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] * q[1] + q[0] * q[0])); })() : app.walker.yaw;
    ctx.save(); ctx.translate(X(m.x), Z(m.z)); ctx.rotate(-yaw + Math.PI);
    ctx.fillStyle = '#5fc1a0'; ctx.strokeStyle = '#06231a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  return win;
}
