// The drive HUD, phone first (390 × 664): Exit + the objective card + the clock across the top, speed / tank / height
// on the left, a corner minimap on the right (painted once from the mirror, turned so up is the vehicle's nose, dots
// redrawn a few times a second; tap it or press M / Y for a big see-through map that keeps clear of the sticks), the
// current objective's label on screen or an arrow with its distance at the screen edge (lessons 67), small banners for
// what just happened (lessons 42: a few seconds, never over the controls), and the keys of the device in hand (rule 18).
import { icon } from '../ui/icons.js';
import { N, WATER } from '../sim/worldgen.js';
import { fmt } from '../../../../shared/format.js';
import { distText } from './missions.js';
import { makeCanvas } from '../render/canvas.js';

/** "1:05" from seconds. */
export function clock(s) { s = Math.max(0, Math.floor(s)); return `${fmt(Math.floor(s / 60))}:${String(s % 60).padStart(2, '0')}`; }
/** A small helicopter in Lucide's stroke style (this Lucide has none). */
export const HELI_SVG = (size = 20) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h16"/><path d="M11 4v3"/><path d="M6 11c0-2.2 2-4 5-4h3c3 0 5 2 5 4v1a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3"/><path d="M6 12H2"/><path d="M2 10v4"/><path d="M15 7v4h4"/><path d="M9 15l-1 3"/><path d="M16 15l1 3"/><path d="M6 19h13"/></svg>`;
export const vehicleIcon = (v, size = 20) => (v === 'heli' ? HELI_SVG(size) : icon(v === 'hover' ? 'car-front' : 'car', size));
export const VEHICLE_NAME = { car: 'City car', heli: 'Rescue helicopter', hover: 'Hover car' };

const KEYS = {
  keys: { exit: 'Esc', map: 'M', action: 'Space', boost: 'Shift', climb: 'E', descend: 'Q', board: 'B' },
  pad: { exit: 'B', map: 'Y', action: 'A', boost: 'X', climb: 'RT', descend: 'LT', board: '' },
  touch: {},
};

export function createDriveHud({ onExit, onBoard }) {
  const root = document.createElement('div');
  root.className = 'rb-drv'; root.hidden = true;
  root.innerHTML = `
    <div class="rb-drv-top" data-top>
      <button class="rb-drv-btn" data-exit>${icon('log-out', 18)}<span>Exit</span><kbd data-key="exit"></kbd></button>
      <div class="rb-drv-goal" data-goal><i data-goal-ic></i><div class="rb-drv-goal-t"><b data-goal-t></b><small data-goal-s></small><div class="rb-drv-bar" data-bar hidden><u data-bar-fill></u></div></div></div>
      <div class="rb-drv-clock" data-clock hidden><b data-time>0:00</b><small data-medal></small></div>
      <button class="rb-drv-btn" data-board hidden>${icon('clipboard-list', 18)}<span>Missions</span><kbd data-key="board"></kbd></button>
    </div>
    <div class="rb-drv-left" data-left>
      <div class="rb-drv-chip" data-speed>${icon('gauge', 16)}<b data-kmh>0</b><small>km/h</small></div>
      <div class="rb-drv-chip" data-alt hidden>${icon('chevrons-up', 16)}<b data-m>0</b><small>m up</small></div>
      <div class="rb-drv-chip rb-drv-tank" data-tank hidden>${icon('droplet', 16)}<span class="rb-drv-gauge"><u data-tank-fill></u></span><small data-tank-t>Empty</small></div>
      <div class="rb-drv-chip" data-bumps hidden>${icon('circle-alert', 16)}<b data-bump-n>0</b><small>bumps</small></div>
      <div class="rb-drv-chip rb-drv-tunnel" data-tunnel hidden>${icon('mountain', 16)}<small>In the tunnel</small></div>
    </div>
    <button class="rb-drv-map" data-map aria-label="Map"><canvas data-mapcv width="224" height="224"></canvas><kbd data-key="map"></kbd></button>
    <div class="rb-drv-label" data-label hidden><i data-label-ic></i><span data-label-t></span><small data-label-d></small></div>
    <div class="rb-drv-arrow" data-arrow hidden><i data-arrow-rot>${icon('navigation', 30)}</i><small data-arrow-d></small></div>
    <div class="rb-drv-banner" data-banner hidden></div>
    <div class="rb-drv-hint" data-hint></div>
    <div class="rb-drv-flash" data-flash></div>`;
  document.body.append(root);
  const $ = s => root.querySelector(s);
  const top = $('[data-top]'), mapBtn = $('[data-map]'), cv = $('[data-mapcv]'), g = cv.getContext('2d');
  $('[data-exit]').addEventListener('click', () => onExit?.());
  $('[data-board]').addEventListener('click', () => onBoard?.());
  let big = false, device = 'keys', vehicle = 'car', touchH = 0;
  mapBtn.addEventListener('click', () => setBig(!big));

  // ---- placing from measured sizes (lessons 14)
  function layout() {
    const tb = top.getBoundingClientRect().bottom;
    root.style.setProperty('--drv-top', `${Math.round(tb + 8)}px`);
    root.style.setProperty('--drv-bottom', `${Math.round(touchH)}px`);
    const W = innerWidth, H = innerHeight;
    const size = big ? Math.max(160, Math.min(W - 32, H - tb - 24 - touchH, 520)) : (W < 520 ? 104 : 140);
    mapBtn.style.width = mapBtn.style.height = `${Math.round(size)}px`;
    const px = Math.round(size * Math.min(2, devicePixelRatio || 1));
    if (cv.width !== px) { cv.width = cv.height = px; }
  }
  new ResizeObserver(layout).observe(top);
  addEventListener('resize', layout);
  function setBig(v) { big = v; mapBtn.classList.toggle('big', big); root.classList.toggle('rb-drv-mapbig', big); layout(); }

  // ---- the map, painted once: water, land by height, woods, roads, buildings
  const base = makeCanvas(N, N), bg = base.getContext('2d');
  function paintMap(M) {
    const W = M.world, img = bg.createImageData(N, N);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const i = z * N + x, h = W.H[z * (N + 1) + x];
      let c;
      if (M.road[i]) c = M.road[i] === 3 ? [236, 226, 196] : M.road[i] === 2 ? [214, 214, 210] : [188, 190, 192];
      else if (M.bld[i] >= 0) { const b = M.buildings[M.bld[i]]; c = !b ? [150, 150, 150] : b.civic ? [222, 196, 150] : b.kind === 'res' ? [150, 196, 140] : b.kind === 'com' ? [130, 168, 214] : [206, 184, 110]; }
      else if (W.water[i]) c = W.water[i] === WATER.SEA ? [36, 74, 124] : [56, 118, 176];
      else { const k = 0.7 + Math.min(1, Math.max(0, h) / 220) * 0.5; c = (M.trees[i] >= 2 ? [52, 92, 52] : [86, 128, 70]).map(v => Math.min(255, v * k)); if (h > 235) c = [226, 230, 234]; }
      const o = i * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
    bg.putImageData(img, 0, 0);
  }

  /** me: { x, z, yaw }, dots: [{ x, z, color, ring }] */
  function drawMap(me, dots) {
    const S = cv.width, span = big ? 150 : 48, k = S / span;
    const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw), rx = -fz, rz = fx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0b1320'; g.fillRect(0, 0, S, S);
    g.imageSmoothingEnabled = big;
    // canvas = (k·(right·d), −k·(fwd·d)) + centre, d = world − me
    g.setTransform(k * rx, -k * fx, k * rz, -k * fz, S / 2 - k * (rx * me.x + rz * me.z), S / 2 + k * (fx * me.x + fz * me.z));
    g.globalAlpha = big ? 0.85 : 1;
    g.drawImage(base, 0, 0);
    g.globalAlpha = 1;
    g.setTransform(1, 0, 0, 1, 0, 0);
    const P = (x, z) => { const dx = x - me.x, dz = z - me.z; return [S / 2 + k * (rx * dx + rz * dz), S / 2 - k * (fx * dx + fz * dz)]; };
    const r = Math.max(3, S / 40);
    for (const d of dots) {
      let [px, py] = P(d.x, d.z);
      const inside = px > r && py > r && px < S - r && py < S - r;
      if (!inside) { const cx = S / 2, cy = S / 2, t = Math.min(Math.abs((S / 2 - r * 1.5) / ((px - cx) || 1e-6)), Math.abs((S / 2 - r * 1.5) / ((py - cy) || 1e-6))); px = cx + (px - cx) * Math.min(1, t); py = cy + (py - cy) * Math.min(1, t); }
      g.fillStyle = d.color; g.strokeStyle = '#0b1320'; g.lineWidth = Math.max(1.5, S / 110);
      g.beginPath(); g.arc(px, py, d.ring ? r * 1.25 : r, 0, 7); g.fill(); g.stroke();
    }
    // you: an arrow pointing up
    g.fillStyle = '#ffffff'; g.strokeStyle = '#0b1320'; g.lineWidth = Math.max(1.5, S / 100);
    const a = r * 1.9;
    g.beginPath(); g.moveTo(S / 2, S / 2 - a); g.lineTo(S / 2 + a * 0.7, S / 2 + a * 0.75); g.lineTo(S / 2, S / 2 + a * 0.35); g.lineTo(S / 2 - a * 0.7, S / 2 + a * 0.75); g.closePath(); g.fill(); g.stroke();
  }

  // ---- banners (one at a time, a few seconds)
  let bannerT = 0, flashT = 0;
  function banner(text, kind = 'info', secs = 2.2) { const b = $('[data-banner]'); b.textContent = text; b.className = `rb-drv-banner ${kind}`; b.hidden = false; bannerT = secs; }
  function flash() { const f = $('[data-flash]'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); flashT = 0.5; }

  function setDevice(d) {
    device = d;
    root.dataset.device = d;
    for (const el of root.querySelectorAll('[data-key]')) { const k = KEYS[d]?.[el.dataset.key]; el.textContent = k || ''; el.hidden = !k; }
    hint();
  }
  function hint() {
    const h = $('[data-hint]');
    if (device === 'touch') { h.hidden = true; return; }
    const K = KEYS[device];
    const parts = device === 'pad'
      ? (vehicle === 'heli' ? ['Left stick fly', `${K.climb} climb`, `${K.descend} descend`, `${K.boost} boost`] : ['Left stick drive', `${K.boost} boost`])
      : (vehicle === 'heli' ? ['W A S D fly', `${K.climb} climb`, `${K.descend} descend`, `${K.boost} boost`] : ['W A S D drive', `${K.boost} boost`]);
    if (root.dataset.action) parts.push(`${K.action} ${root.dataset.action.toLowerCase()}`);
    parts.push(`${K.map} map`);
    h.textContent = parts.join('  ·  ');
    h.hidden = false;
  }

  return {
    el: root, paintMap, drawMap, banner, flash, setBig, get big() { return big; },
    setDevice, get device() { return device; },
    setTouchHeight(h) { touchH = h; layout(); },
    show(v, { mission = false, free = false } = {}) {
      vehicle = v; root.hidden = false; root.dataset.vehicle = v;
      $('[data-alt]').hidden = v !== 'heli';
      $('[data-clock]').hidden = !mission;
      $('[data-board]').hidden = !free;
      $('[data-bumps]').hidden = true; $('[data-tank]').hidden = true;
      setBig(false); setDevice(device); layout();
    },
    hide() { root.hidden = true; $('[data-banner]').hidden = true; },
    setAction(name) { if (name) root.dataset.action = name; else delete root.dataset.action; hint(); },
    goal({ icon: ic = 'map-pin', head = '', sub = '', progress = null }) {
      $('[data-goal-ic]').innerHTML = ic.startsWith('<') ? ic : icon(ic, 22);
      $('[data-goal-t]').textContent = head; $('[data-goal-s]').textContent = sub;
      const bar = $('[data-bar]'); bar.hidden = progress == null;
      if (progress != null) $('[data-bar-fill]').style.width = `${Math.round(Math.min(1, progress) * 100)}%`;
    },
    clock(t, medalText) { $('[data-time]').textContent = clock(t); $('[data-medal]').textContent = medalText; },
    speed(kmh) { $('[data-kmh]').textContent = fmt(Math.round(kmh)); },
    alt(m) { $('[data-m]').textContent = fmt(Math.round(m)); },
    tank(f) { const t = $('[data-tank]'); t.hidden = f == null; if (f == null) return; $('[data-tank-fill]').style.width = `${Math.round(f * 100)}%`; $('[data-tank-t]').textContent = f >= 0.999 ? 'Full' : f <= 0.001 ? 'Empty' : `${fmt(Math.round(f * 100))}%`; t.classList.toggle('full', f >= 0.999); },
    bumps(n) { const b = $('[data-bumps]'); b.hidden = n == null; if (n != null) $('[data-bump-n]').textContent = fmt(n); },
    tunnel(on) { $('[data-tunnel]').hidden = !on; },
    /** The objective on screen (a label over it) or off screen (an arrow at the edge). p: { x, y, off, angle } in CSS px. */
    pointer(p, text, distTiles, ic = 'map-pin') {
      const lab = $('[data-label]'), arr = $('[data-arrow]');
      if (!p) { lab.hidden = arr.hidden = true; return; }
      const d = distText(distTiles);
      if (p.off) {
        lab.hidden = true; arr.hidden = false;
        arr.style.left = `${p.x}px`; arr.style.top = `${p.y}px`;
        $('[data-arrow-rot]').style.transform = `rotate(${p.angle}rad)`;
        $('[data-arrow-d]').textContent = d;
      } else {
        arr.hidden = true; lab.hidden = false;
        lab.style.left = `${p.x}px`; lab.style.top = `${p.y}px`;
        $('[data-label-ic]').innerHTML = icon(ic, 16); $('[data-label-t]').textContent = text; $('[data-label-d]').textContent = d;
      }
    },
    /** The box arrows and labels stay inside (CSS px): under the top row and the minimap, above the touch controls. */
    safeBox() {
      const tb = top.getBoundingClientRect().bottom, mb = mapBtn.getBoundingClientRect();
      return { left: 34, right: innerWidth - 34, top: tb + 34, bottom: innerHeight - Math.max(device === 'touch' ? 40 : 76, touchH + 20), map: mb };
    },
    tick(dt) {
      if (bannerT > 0 && (bannerT -= dt) <= 0) $('[data-banner]').hidden = true;
      if (flashT > 0 && (flashT -= dt) <= 0) $('[data-flash]').classList.remove('on');
    },
    destroy() { root.remove(); },
  };
}
