// Crownmarch — the corner map: the whole March painted once (land, woods, ridges, water, the Burnt Fields, the Keep,
// the towns, the waystones), turned with the camera so up on the map is up the screen (lessons rule 67), your units as
// dots (the chosen ones brighter), the camera's view as a frame, a north mark. Tap or click it to send the camera there.
//
//   const mm = createMinimap({ M, host, app })   mm.draw()  (a few times a second)   mm.resize()
import { KIND } from '../sim/grid.js';

const COL = {
  [KIND.OPEN]: [118, 146, 82], [KIND.WOOD]: [70, 104, 56], [KIND.RIDGE]: [142, 132, 118], [KIND.WATER]: [62, 104, 146],
  [KIND.SHALLOW]: [108, 150, 168], [KIND.BRIDGE]: [182, 150, 104], [KIND.KEEP]: [54, 44, 48], [KIND.TOWN]: [204, 182, 128],
  [KIND.CLIFF]: [112, 104, 96], [KIND.BURNT]: [116, 98, 84], [KIND.CROSSING]: [212, 192, 136],
};

export function paintMarch(M) {
  const { nx, nz, grid } = M, c = document.createElement('canvas');
  c.width = nx; c.height = nz;
  const g = c.getContext('2d'), img = g.createImageData(nx, nz), d = img.data, CX = nx + 1, H = M.heights;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, col = COL[grid.kind[k]] || COL[0];
    const sx = (H[j * CX + i + 1] - H[j * CX + i]) / 4, sz = (H[(j + 1) * CX + i] - H[j * CX + i]) / 4;
    const shade = Math.max(0.6, Math.min(1.3, 1 - 0.4 * (sx + sz)));
    const tree = grid.block[k] & 2;
    d[k * 4] = (tree ? 40 : col[0]) * shade; d[k * 4 + 1] = (tree ? 70 : col[1]) * shade; d[k * 4 + 2] = (tree ? 40 : col[2]) * shade; d[k * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function createMinimap({ M, host, app }) {
  const base = paintMarch(M);
  const wrap = document.createElement('div'); wrap.className = 'cm-mini';
  wrap.innerHTML = '<canvas aria-label="Map of the March: tap to go there"></canvas><b class="cm-mini-n" aria-hidden="true">N</b>';
  host.append(wrap);
  const cv = wrap.querySelector('canvas'), N = wrap.querySelector('.cm-mini-n');
  const ctx = cv.getContext('2d');
  let size = 0, dpr = 1;
  function resize() {
    size = wrap.clientWidth; dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = cv.height = Math.round(size * dpr);
  }
  /** world (x, z) → canvas px, the map turned by the camera's turn (up = the camera's forward) */
  const scale = () => (size * dpr) / (M.size * Math.SQRT2);
  function toMap(x, z) {
    const s = scale(), a = -app.cam.yaw, c = Math.cos(a), sn = Math.sin(a);
    const u = x * c - z * sn, v = x * sn + z * c;
    return [size * dpr / 2 + u * s, size * dpr / 2 + v * s];
  }
  function toWorld(px, py) {
    const s = scale(), u = (px * dpr - size * dpr / 2) / s, v = (py * dpr - size * dpr / 2) / s, a = app.cam.yaw, c = Math.cos(a), sn = Math.sin(a);
    return [u * c - v * sn, u * sn + v * c];
  }
  function draw() {
    if (!size) resize();
    const W = size * dpr, s = scale();
    ctx.clearRect(0, 0, W, W);
    ctx.save();
    ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2 - 1, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#1d2420'; ctx.fillRect(0, 0, W, W);
    ctx.translate(W / 2, W / 2); ctx.rotate(-app.cam.yaw);
    ctx.drawImage(base, -M.size / 2 * s, -M.size / 2 * s, M.size * s, M.size * s);
    ctx.restore();
    // places
    const dot = (x, z, r, fill, stroke) => { const [a, b] = toMap(x, z); ctx.beginPath(); ctx.arc(a, b, r * dpr, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.lineWidth = 1.5 * dpr; ctx.strokeStyle = stroke; ctx.stroke(); } };
    dot(...M.places.keep.at, 5, '#2b1d22', '#e0564a');
    for (const t of M.places.towns) dot(...t.at, 4, '#f3d98d', '#5a4320');
    for (const w of M.places.waystones) dot(...w.at, 3, '#8fe2e0', '#1f4d4c');
    // buildings (yours warm, others' cool), roads a shade lighter
    for (const b of app.town?.buildings.values() || []) {
      const [a, c] = toMap(b.x, b.z), half = Math.max(1.2, b.w * 2 * s) * (b.kind === 'road' ? 0.8 : 1);
      ctx.fillStyle = b.kind === 'road' ? 'rgba(226,206,160,0.9)' : b.seat === app.seat ? (b.site ? '#b8885a' : '#e2c28a') : '#9ab4d8';
      ctx.fillRect(a - half, c - half, half * 2, half * 2);
    }
    // units
    for (const r of app.units.list) {
      if (!r || r.dead || r.gone) continue;
      const sel = app.units.selected.has(r.id);
      const [a, b] = toMap(r.x, r.z);
      // R3: foes red (the Keep's violet-red, creeps orange), your hero a bigger gold dot
      ctx.fillStyle = sel ? '#ffe27a' : r.seat === app.seat ? (r.hero ? '#ffd23a' : '#5aaeff') : r.seat === -3 ? '#ff8a2a' : r.seat < 0 ? '#ff3b50' : r.hero ? '#c8e8ff' : '#8fb4ff';
      const k = r.hero ? 2.6 : r.foe ? 1.8 : 1.4;
      ctx.fillRect(a - k * dpr, b - k * dpr, 2 * k * dpr, 2 * k * dpr);
    }
    // R4 online: the dots for units out of your view (the room sends them every 2 s, one a kind per 8 m)
    const BL = ['#8fb4ff', '#ff3b50', '#ff8a2a', '#5aaeff', '#ffd23a'];
    for (const [x, z, cls] of app.blips?.() || []) {
      const [a, b] = toMap(x, z), k = cls === 4 ? 2.4 : cls === 1 || cls === 2 ? 1.8 : 1.4;
      ctx.fillStyle = BL[cls] || BL[0];
      ctx.fillRect(a - k * dpr, b - k * dpr, 2 * k * dpr, 2 * k * dpr);
    }
    // R7: quest givers (a gold "!"), your quest's targets (a gold diamond), friends' quests (pale), the Black Obelisk (violet),
    // rebel camps (an orange tent), a town under attack (red, pulsing), the cargo wagon (a cream square), the Captains
    const now = performance.now(), pulse = 0.5 + 0.5 * Math.sin(now / 260);
    for (const m of app.mapMarks?.() || []) {
      const [a, b] = toMap(m.x, m.z), k = dpr;
      ctx.lineWidth = 1.6 * k; ctx.strokeStyle = '#1a1208';
      if (m.kind === 'giver') { ctx.font = `900 ${12 * k}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3 * k; ctx.strokeText('!', a, b); ctx.fillStyle = '#ffcf3a'; ctx.fillText('!', a, b); continue; }
      ctx.beginPath();
      if (m.kind === 'quest' || m.kind === 'questOther') { const r = (m.kind === 'quest' ? 4.5 + pulse * 1.2 : 3.5) * k; ctx.moveTo(a, b - r); ctx.lineTo(a + r, b); ctx.lineTo(a, b + r); ctx.lineTo(a - r, b); ctx.closePath(); ctx.fillStyle = m.kind === 'quest' ? '#ffd23a' : '#d8e6ff'; }
      else if (m.kind === 'obelisk') { ctx.moveTo(a, b - 7 * k); ctx.lineTo(a + 3 * k, b + 4 * k); ctx.lineTo(a - 3 * k, b + 4 * k); ctx.closePath(); ctx.fillStyle = '#b46bff'; }
      else if (m.kind === 'rebelCamp') { ctx.moveTo(a, b - 5 * k); ctx.lineTo(a + 5 * k, b + 4 * k); ctx.lineTo(a - 5 * k, b + 4 * k); ctx.closePath(); ctx.fillStyle = '#ff8a2a'; }
      else if (m.kind === 'campAttack') { ctx.arc(a, b, (5 + pulse * 3) * k, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,70,50,0.85)'; }
      else if (m.kind === 'wagon') { ctx.rect(a - 3.5 * k, b - 3.5 * k, 7 * k, 7 * k); ctx.fillStyle = '#fff0c8'; }
      else if (m.kind === 'captain') { ctx.arc(a, b, 5 * k, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,207,58,0.35)'; ctx.strokeStyle = '#ffcf3a'; }
      ctx.fill(); ctx.stroke();
    }
    // R3: pings (a war band coming): rings that grow and fade
    for (let i = pings.length - 1; i >= 0; i--) {
      const p = pings[i], t = (now - p.t0) / 2400; if (t >= 1) { pings.splice(i, 1); continue; }
      const [a, b] = toMap(p.x, p.z);
      for (const off of [0, 0.33]) { const tt = (t + off) % 1; ctx.beginPath(); ctx.arc(a, b, (4 + tt * 16) * dpr, 0, Math.PI * 2); ctx.lineWidth = 2 * dpr; ctx.strokeStyle = p.col; ctx.globalAlpha = 1 - tt; ctx.stroke(); ctx.globalAlpha = 1; }
    }
    // the view: where the screen's corners meet the ground
    const q = app.viewQuad();
    if (q) {
      ctx.beginPath();
      q.forEach(([x, z], i) => { const [a, b] = toMap(x, z); if (i) ctx.lineTo(a, b); else ctx.moveTo(a, b); });
      ctx.closePath(); ctx.lineWidth = 1.6 * dpr; ctx.strokeStyle = 'rgba(255,248,226,0.95)'; ctx.stroke();
    }
    // north: where -z points on the turned map
    const [nx0, nz0] = toMap(0, 0), [nx1, nz1] = toMap(0, -1), L = Math.hypot(nx1 - nx0, nz1 - nz0) || 1;
    const r = size / 2 - 9;
    N.style.transform = `translate(${(nx1 - nx0) / L * r}px, ${(nz1 - nz0) / L * r}px)`;
  }
  wrap.addEventListener('pointerdown', e => {
    e.stopPropagation();
    const b = cv.getBoundingClientRect(), [x, z] = toWorld(e.clientX - b.left, e.clientY - b.top);
    if (Math.abs(x) > M.size / 2 || Math.abs(z) > M.size / 2) return;
    app.jumpTo(x, z);
  });
  addEventListener('resize', () => { size = 0; });
  const pings = [];
  return { draw, resize, el: wrap, toMap, toWorld, ping(x, z, col = '#ff4b3a') { pings.push({ x, z, col, t0: performance.now() }); } };
}
