// Build Kit — the review page: a free-build sandbox on a flat pad (?scene=pad, the default) or on a Realm Kit hillside
// (?scene=hill: an 8 km realm, seed 4242, a slope near its start town), with a piece / material picker, the ghost (its
// cost, and the reason when refused), a Tabard traveller (1.8 m) walking on what you build, keys + mouse, touch, a
// controller, and the ☰ menu (Report a bug, scenes, goods, a 2,000-piece test base, clear, controls).
//
// window.buildkit (tests and shots): { base, view, world, ghost, pick(piece, tier), turn(n), aim(), place(), remove(),
//   sample(n), clear(), measure(frames) → { median, p95 }, look(at, target), stats, ready }
import * as THREE from 'three';
import { createBase, loadPieces, snapYaw, costText, DIR } from './base.js';
import { createBuildLook, createBaseView, createGhost } from './draw.js';
import { sampleBase } from './sample.js';
import { createWindows } from '../../uikit/js/windows.js';
import { createReporter, openReport } from '../../uikit/js/report.js';
import { openLagReport } from '../../uikit/js/lagreport.js';
import { createLagMeter } from '../../shared/lagmeter.js';
import { createTouchControls } from '../../uikit/js/touch.js';
import { createPadNav } from '../../uikit/js/nav.js';
import { createToasts } from '../../uikit/js/toast.js';
import { applyTheme } from '../../uikit/js/theme.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { fmt } from '../../shared/format.js';
import { account } from '../../shared/rgs-account.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SCENE = params.get('scene') === 'hill' ? 'hill' : 'pad';
const coarse = matchMedia('(pointer: coarse)').matches;
const quality = params.get('q') || (coarse ? 'low' : 'medium');
stopPageZoom();
applyTheme({ accent: '#e3a94f', accentInk: '#2a1c08', good: '#8fe0a0', bad: '#ff8f80' });
document.body.classList.toggle('touch', coarse);
const store = {
  get(k, d) { try { const v = localStorage.getItem('buildkit.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('buildkit.' + k, JSON.stringify(v)); } catch { /* private window: per-visit only */ } },
};
const loading = (t) => { $('loading-what').textContent = t; };
const P = await loadPieces();

// ------------------------------------------------------------------ the world: a flat pad, or a Realm Kit hillside
const world = SCENE === 'hill' ? await hillWorld() : await padWorld();
$('scene-name').textContent = SCENE === 'hill' ? 'Hillside (a realm)' : 'Flat pad';

async function padWorld() {
  loading('Laying out the pad…');
  const canvas = $('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#a9c4dc'); scene.fog = new THREE.Fog('#b9cfe0', 180, 1100);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.2, 3000);
  scene.add(new THREE.HemisphereLight('#e4eef8', '#6f7c52', 1.25));
  const sun = new THREE.DirectionalLight('#fff1d6', 1.9); sun.position.set(0.45, 1, 0.3); scene.add(sun);
  const S = 4096, mid = S / 2;
  const grass = await new THREE.TextureLoader().loadAsync('../realmkit/textures/ground_grass.webp');
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set(S / 7, S / 7); grass.colorSpace = THREE.SRGBColorSpace; grass.anisotropy = 8;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshLambertMaterial({ map: grass, color: '#dfe8c8' }));
  plane.rotation.x = -Math.PI / 2; plane.position.set(mid, 0, mid); plane.name = 'pad ground'; scene.add(plane);
  const realm = { size: S, groundAt: () => 0, heightAt: () => 0, waterAt: () => null };
  const { createControls } = await import('../../realmkit/js/controls.js');
  const solids = [];
  const ctl = createControls({ THREE, camera, realm, solids });
  ctl.setMode('walk', [mid, mid + 10]);
  const hero = await makeHero(scene, renderer, camera);
  return {
    kind: 'pad', renderer, scene, camera, ctl, hero, realm, solids, start: [mid, 0, mid],
    ground: { heightAt: () => 0, waterAt: () => null },
    addSolids: s => solids.push(s),
    frame(dt, inp) { ctl.update(dt, inp); moveHero(hero, ctl.walker, dt); renderer.render(scene, camera); },
    resize(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    blocked: null,
  };
}

async function hillWorld() {
  loading('Making the land (an 8 km realm)…');
  const { createRealmView } = await import('../../realmkit/js/view.js');
  const view = await createRealmView({ canvas: $('view'), seed: +(params.get('seed') || 4242), brief: { size: 8192 }, quality, travel: false, onStage: k => loading('Making the land: ' + k) });
  const realm = view.realm;
  // a hillside near the start town: the ground falling 1–3 m across 8 m, dry, few trees, clear of the town
  const t = realm.startTown?.() || realm.settlements()[0], so = realm.newSurfaceOut();
  let best = null, bestScore = Infinity;
  for (let r = t.R + 60; r < t.R + 900; r += 20) for (let a = 0; a < 36; a++) {
    const x = t.x + Math.cos(a / 36 * Math.PI * 2) * r, z = t.z + Math.sin(a / 36 * Math.PI * 2) * r;
    if (realm.waterAt(x, z) !== null) continue;
    const h = realm.groundAt(x, z), s = Math.hypot(realm.groundAt(x + 8, z) - h, realm.groundAt(x, z + 8) - h) / 8;
    if (s < 0.1 || s > 0.3) continue;
    realm.surfaceAt(x, z, h, 0, so);
    const score = so.trees * 10 + Math.abs(s - 0.18) + r / 2000;
    if (score < bestScore) { bestScore = score; best = [x, h, z]; }
  }
  best ||= [t.x + t.R + 80, realm.groundAt(t.x + t.R + 80, t.z), t.z];
  view.placeWalker(best, { face: [t.x, t.z] });
  loading('Warming up…');
  await view.ready;
  return {
    kind: 'hill', renderer: view.renderer, scene: view.scene, camera: view.camera, ctl: view.ctl, hero: view.hero, realm, view, start: best,
    ground: { heightAt: (x, z) => realm.groundAt(x, z), waterAt: (x, z) => realm.waterAt(x, z) },
    addSolids: s => view.addSolids(s),
    frame(dt, inp) { view.frame(dt, inp, { walking: true }); },
    resize() { /* the view follows the window itself */ },
    // trees and rocks stand where a square's piece would go: refused (Realm Kit's felling clears them in a game)
    blocked(row, { toWorld, place }) {
      const d = P.pieces[row[4]]; if (d.slot !== 'cell') return null;
      const n = d.cells || 1, [di, dj] = DIR[row[3]];
      for (let s = 0; s < n; s++) {
        const c = toWorld(place.x + di * 4 * s, 0, place.z + dj * 4 * s), x = c[0], z = c[2];
        const near = [...view.trees.colliders(x, z, 3.2), ...(view.detail?.colliders(x, z, 3.2) || [])];
        if (near.some(([tx, tz, tr]) => Math.hypot(tx - x, tz - z) < 2.6 + tr)) return 'A tree or a rock is in the way';
      }
      return null;
    },
  };
}

async function makeHero(scene, renderer, camera) {
  const { createHero } = await import('../../planetkit/js/hero.js');
  const h = createHero({ THREE, scene, quality: coarse ? 'low' : 'medium' });
  await h.ready; await h.warm(renderer, camera, scene); h.group.visible = true;
  return h;
}
function moveHero(hero, W, dt) {
  if (!hero) return;
  hero.group.position.set(W.x, W.y, W.z); hero.group.rotation.set(0, W.yaw + Math.PI, 0);
  hero.set({ speed: W.speed, moving: W.moving, run: W.speed > 4, air: W.air, vy: W.vy, swim: 0, turn: -W.turn * 0.2, grounded: W.grounded });
  hero.update(dt);
}

// ------------------------------------------------------------------ the base, its drawing, the ghost
loading('Painting the pieces…');
const art = await createBuildLook({ THREE, renderer: world.renderer });
let base = null, view = null;
const solid = {
  surfaceAt: (x, z, y, up) => (base && base.size ? base.surfaceAt(x, z, y, up) : null),
  push: (x, z, y, r, h, up) => (base && base.size ? base.push(x, z, y, r, h, up) : [x, z]),
};
world.addSolids(solid);
const ghost = createGhost({ THREE, scene: world.scene, look: art });
function newBase(at, yaw) {
  view?.dispose();
  base = createBase({ at, yaw, pieces: P, ground: world.ground, blocked: world.blocked });
  view = createBaseView({ THREE, scene: world.scene, look: art, base, far: coarse ? 110 : 170 });
  return base;
}
// a saved base comes back (this device; per scene)
{
  const saved = store.get('base.' + SCENE, null);
  if (saved?.rows?.length) { newBase(saved.at, saved.yaw); base.load(saved.rows); }
  else newBase([world.start[0], world.start[1], world.start[2]], 0);
}
let saveT = 0;
const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(() => store.set('base.' + SCENE, base.size ? base.toJSON() : null), 600); };

// ------------------------------------------------------------------ goods (the sandbox's own stock)
const STOCK0 = { plank: 600, stone_block: 500, stone: 150, steel_plate: 300, iron_bar: 60, fittings: 60 };
let stock = { ...STOCK0, ...store.get('stock', {}) }, free = store.get('free', true);
const have = g => (free ? Infinity : stock[g] || 0);
function drawGoods() {
  $('goods').innerHTML = free ? '<span class="bk-good free"><b>Free building</b>goods not counted</span>'
    : ['plank', 'stone_block', 'steel_plate'].map(g => `<span class="bk-good"><b>${fmt(stock[g] || 0, { decimals: 0 })}</b>${P.goods[g]}</span>`).join('');
  store.set('stock', stock); store.set('free', free);
}

// ------------------------------------------------------------------ the picker
const state = { group: store.get('group', 'foundation'), piece: store.get('piece', 'foundation-low'), tier: store.get('tier', 'timber'), turn: 0 };
const piecesOf = g => Object.entries(P.pieces).filter(([, d]) => d.group === g).map(([id]) => id);
const SHORT = { foundation: 'Base', floor: 'Floor', wall: 'Walls', roof: 'Roof', climb: 'Climb', yard: 'Yard' };
const SHORT_PIECE = { 'foundation-low': ['Foundation', '0.5 m'], 'foundation-mid': ['Foundation', '1.5 m'], 'foundation-tall': ['Foundation', '3 m'], floor: ['Floor', '4 × 4 m'],
  wall: ['Wall', 'full'], 'wall-half': ['Half wall', ''], 'wall-window': ['Window', ''], 'wall-door': ['Doorway', ''], 'wall-wide': ['Wide door', 'vehicles'],
  'roof-flat': ['Flat', ''], 'roof-slope': ['Slope', ''], 'roof-corner': ['Corner', ''], ramp: ['Ramp', 'vehicles'], stairs: ['Stairs', 'on foot'],
  pillar: ['Pillar', ''], fence: ['Fence', ''], gate: ['Gate', ''], light: ['Light', ''] };
function drawPicker() {
  $('groups').innerHTML = P.groups.map(g => `<button type="button" role="tab" data-group="${g.id}" class="${g.id === state.group ? 'on' : ''}" aria-selected="${g.id === state.group}">${SHORT[g.id] || g.label}</button>`).join('');
  $('pieces').innerHTML = piecesOf(state.group).map(id => { const [a, b] = SHORT_PIECE[id] || [P.pieces[id].label, '']; return `<button type="button" data-piece="${id}" class="${id === state.piece ? 'on' : ''}">${a}${b ? `<small>${b}</small>` : ''}</button>`; }).join('');
  $('tiers').innerHTML = Object.entries(P.tiers).map(([id, t]) => `<button type="button" role="radio" data-tier="${id}" class="${id === state.tier ? 'on' : ''}" aria-checked="${id === state.tier}">${t.label}</button>`).join('');
  store.set('group', state.group); store.set('piece', state.piece); store.set('tier', state.tier);
}
$('groups').addEventListener('click', e => { const b = e.target.closest('[data-group]'); if (!b) return; state.group = b.dataset.group; if (P.pieces[state.piece].group !== state.group) state.piece = piecesOf(state.group)[0]; drawPicker(); });
$('pieces').addEventListener('click', e => { const b = e.target.closest('[data-piece]'); if (!b) return; state.piece = b.dataset.piece; drawPicker(); });
$('tiers').addEventListener('click', e => { const b = e.target.closest('[data-tier]'); if (!b) return; state.tier = b.dataset.tier; drawPicker(); });
$('turn-btn').addEventListener('click', () => turn(1));
function stepPiece(d) { const all = Object.keys(P.pieces), i = (all.indexOf(state.piece) + d + all.length) % all.length; state.piece = all[i]; state.group = P.pieces[state.piece].group; drawPicker(); }
function stepGroup(d) { const g = P.groups.map(x => x.id), i = (g.indexOf(state.group) + d + g.length) % g.length; state.group = g[i]; state.piece = piecesOf(state.group)[0]; drawPicker(); }
function stepTier(d = 1) { const t = Object.keys(P.tiers), i = (t.indexOf(state.tier) + d + t.length) % t.length; state.tier = t[i]; drawPicker(); }
function turn(n = 1) { state.turn = (state.turn + n) % 4; }

// ------------------------------------------------------------------ aiming: the ray through the crosshair
const ray = new THREE.Raycaster(), _c = new THREE.Vector2(0, 0);
const REACH = 26;
/** The first thing the crosshair meets within reach: a piece (its face normal) or the ground. */
function rayHit() {
  const cam = world.camera; ray.setFromCamera(_c, cam);
  const o = ray.ray.origin, d = ray.ray.direction;
  let best = null;
  if (base?.size) for (const c of base.colliders()) {
    // the collider as a turned box (slopes and the roof corner as their bounding boxes: close enough to aim at)
    let y0, y1;
    if (c.t === 'box') { y0 = c.y0; y1 = c.y1; } else { const L = c.local, ys = [...L.y || [0, L.rise || 2]]; y0 = c.y + Math.min(...ys) - (L.t || 0.3); y1 = c.y + Math.max(...ys); }
    const C = Math.cos(c.yaw), S = Math.sin(c.yaw);
    const ox = o.x - c.x, oz = o.z - c.z, lox = ox * C - oz * S, loz = ox * S + oz * C, ldx = d.x * C - d.z * S, ldz = d.x * S + d.z * C;
    const lo = [-c.w / 2, y0, -c.d / 2], hi = [c.w / 2, y1, c.d / 2], O = [lox, o.y, loz], D = [ldx, d.y, ldz];
    let t0 = 0, t1 = REACH, axis = -1, sgn = 0;
    for (let a = 0; a < 3; a++) {
      if (Math.abs(D[a]) < 1e-9) { if (O[a] < lo[a] || O[a] > hi[a]) { t0 = Infinity; break; } continue; }
      let ta = (lo[a] - O[a]) / D[a], tb = (hi[a] - O[a]) / D[a], s = -1;
      if (ta > tb) { [ta, tb] = [tb, ta]; s = 1; }
      if (ta > t0) { t0 = ta; axis = a; sgn = s; }
      if (tb < t1) t1 = tb;
      if (t0 > t1) { t0 = Infinity; break; }
    }
    if (t0 === Infinity || axis < 0 || (best && t0 >= best.t)) continue;
    const ln = [0, 0, 0]; ln[axis] = sgn;
    const n = new THREE.Vector3(ln[0] * C + ln[2] * S, ln[1], -ln[0] * S + ln[2] * C);
    best = { t: t0, point: o.clone().addScaledVector(d, t0), normal: n, piece: true };
  }
  // the ground: march, then halve
  const g = world.ground;
  let prev = 0;
  for (let t = 0.5; t <= Math.min(REACH, best ? best.t : REACH); t += 0.5) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    if (y <= g.heightAt(x, z)) {
      let a = prev, b = t; for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (o.y + d.y * m <= g.heightAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
      if (!best || b < best.t) best = { t: b, point: o.clone().addScaledVector(d, b), normal: new THREE.Vector3(0, 1, 0), piece: false };
      break;
    }
    prev = t;
  }
  return best;
}
/** The row the crosshair points at for the chosen piece (and the base's place while it is still empty). */
function aim() {
  const hit = rayHit(); if (!hit) return null;
  const p = hit.point.clone().addScaledVector(hit.normal, 0.06);
  const d = P.pieces[state.piece];
  const camYaw = Math.atan2(-(p.x - world.camera.position.x), -(p.z - world.camera.position.z));
  if (!base.size) {
    // the first piece sets the grid: its middle here, turned to the view (15° steps), floor at the ground (+ foundation)
    const yaw = snapYaw(camYaw);
    base.at[0] = p.x; base.at[2] = p.z; base.yaw = yaw; base.at[1] = 0;
    const g = base.groundUnderCell(0, 0);
    base.at[1] = d.foundation ? Math.max(g.min + d.height, g.max) : world.ground.heightAt(p.x, p.z) + (d.slot === 'cell' ? 0.3 : 0);
    if (d.slot === 'cell') { p.x = base.at[0]; p.z = base.at[2]; p.y = base.at[1]; }
  }
  // a facing piece faces away from you (plus your turns)
  const rel = camYaw - base.yaw, auto = ((Math.round(-rel / (Math.PI / 2)) % 4) + 4) % 4;
  const turnNow = d.turns ? (auto + state.turn) % 4 : 0;
  let row = base.snap([p.x, p.y, p.z], state.piece, turnNow); row[5] = state.tier;
  let res = base.check(row, { have });
  if (!res.ok && res.reason === 'Something is already built here') {
    // aiming at a piece: the next free slot that way — a square: the neighbour toward the aim; an edge / corner: a
    // storey up (a wall on a wall)
    const alts = [];
    if (d.slot === 'cell') {
      const [lx, , lz] = base.toLocal(p.x, p.y, p.z), u = lx / 4 - row[0], v = lz / 4 - row[1];
      const f = Math.abs(u) > Math.abs(v) ? (u > 0 ? 1 : 3) : (v > 0 ? 2 : 0), [di, dj] = DIR[f];
      alts.push([row[0] + di, row[1] + dj, row[2], row[3], row[4], row[5]], [row[0], row[1], row[2] + 1, row[3], row[4], row[5]]);
    } else alts.push([row[0], row[1], row[2] + 1, row[3], row[4], row[5]]);
    for (const a of alts) { const r2 = base.check(a, { have }); if (r2.ok || r2.reason !== 'Something is already built here') { row = a; res = r2; break; } }
  }
  return { row, res, hit };
}

// ------------------------------------------------------------------ place / take down
const toast = createToasts({});
function place() {
  const A = current; if (!A) return false;
  if (!A.res.ok) { toast(A.res.reason, 'bad'); return false; }
  const r = base.add(A.row, { have });
  if (!r.ok) { toast(r.reason, 'bad'); return false; }
  if (!free) for (const [g, n] of Object.entries(r.cost)) stock[g] -= n;
  drawGoods(); saveSoon();
  return true;
}
/** Takes down the piece under the crosshair (refund 100 % within a minute of placing, 75 % after). */
function remove() {
  const hit = rayHit(); if (!hit?.piece || !base.size) { toast('Point at a piece to take it down', 'bad'); return false; }
  const p = hit.point.clone().addScaledVector(hit.normal, -0.06);
  // which piece: the nearest piece's slot under the point, tried for every kind
  let found = null;
  for (const id of Object.keys(P.pieces)) { const row = base.snap([p.x, p.y, p.z], id, 0); const pc = base.find(row); if (pc) { found = pc; break; } }
  if (!found) {
    // a wall seen side on: the edges of the square under the point
    for (const id of ['wall', 'pillar', 'floor', 'ramp', 'stairs']) for (let k = -1; k <= 0 && !found; k++) { const row = base.snap([p.x, p.y + k * 3, p.z], id, 0); found = base.find(row); }
  }
  if (!found) { toast('Point at a piece to take it down', 'bad'); return false; }
  const row = [found.i, found.j, found.k, found.face, found.piece, found.tier];
  const r = base.remove(row);
  if (!r.ok) { toast(r.reason, 'bad'); return false; }
  if (!free) for (const [g, n] of Object.entries(r.refund)) stock[g] = (stock[g] || 0) + n;
  toast(`${P.pieces[found.piece].label} taken down${free ? '' : ': ' + costText(P, r.refund) + ' back'}`, 'good');
  drawGoods(); saveSoon();
  return true;
}

// ------------------------------------------------------------------ input: keys + mouse, touch, controller
const KEYS = { forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], walk: ['ShiftLeft', 'ShiftRight'], jump: ['Space'],
  place: ['KeyF'], remove: ['KeyX'], turn: ['KeyR'], prev: ['KeyQ'], next: ['KeyE'], tier: ['KeyT'], groupPrev: ['KeyZ'], groupNext: ['KeyC'], menu: ['Escape'] };
const held = new Set();
let look = [0, 0], zoom = 0, jumpQ = false, device = coarse ? 'touch' : 'keys', touchMove = [0, 0];
const setDevice = d => { if (d === device) return; device = d; document.body.classList.toggle('touch', d === 'touch'); document.body.classList.toggle('pad', d === 'pad'); drawHint(); };
const isTyping = e => /INPUT|SELECT|TEXTAREA/.test(e.target?.tagName || '');
const busy = () => windows.count() > 0;
addEventListener('keydown', e => {
  if (isTyping(e)) return;
  setDevice('keys');
  if (busy()) return;
  const first = !held.has(e.code); held.add(e.code);
  const is = id => KEYS[id].includes(e.code);
  if (first) {
    if (is('jump')) jumpQ = true;
    if (is('place')) place(); if (is('remove')) remove(); if (is('turn')) turn(1);
    if (is('prev')) stepPiece(-1); if (is('next')) stepPiece(1); if (is('tier')) stepTier(1);
    if (is('groupPrev')) stepGroup(-1); if (is('groupNext')) stepGroup(1);
    if (e.code.startsWith('Digit')) { const n = +e.code.slice(5) - 1; if (P.groups[n]) { state.group = P.groups[n].id; state.piece = piecesOf(state.group)[0]; drawPicker(); } }
  }
  if (is('menu') && first) openMenu();
  if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());
// mouse / touch on the view: drag to look; a click (no drag) places, a right click takes down
const canvas = $('view');
let drag = null;
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') setDevice('touch'); else setDevice('keys');
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, button: e.button, touch: e.pointerType === 'touch' };
  try { canvas.setPointerCapture(e.pointerId); } catch { /* gone */ }
});
canvas.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; look[0] += dx; look[1] += dy; drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; });
const endDrag = e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.touch && drag.moved < 6 && !busy()) { if (drag.button === 0) place(); else if (drag.button === 2) remove(); }
  drag = null;
};
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', () => { drag = null; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { zoom += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
// touch: the UI Kit stick + named buttons
const touch = createTouchControls({
  host: $('touch-host'),
  layout: { stick: { size: 124 }, buttons: [{ id: 'remove', label: 'Take down' }, { id: 'place', label: 'Place', big: true }, { id: 'jump', label: 'Jump' }, { id: 'turn', label: 'Turn' }] },
  onMove: (x, y) => { touchMove = [x, -y]; setDevice('touch'); },
  onDown: id => { setDevice('touch'); if (id === 'place') place(); else if (id === 'remove') remove(); else if (id === 'jump') jumpQ = true; else if (id === 'turn') turn(1); },
});
touch.show(coarse);
// the controller: left stick walks, right stick looks, A jumps, RT places, LT takes down, X turns, Y the material,
// LB / RB the piece, d-pad up / down the group, Start the menu
const padPrev = [];
function readPad() {
  const p = [...(navigator.getGamepads?.() || [])].find(q => q && q.connected); if (!p) return null;
  const b = i => !!p.buttons[i]?.pressed, edge = i => b(i) && !padPrev[i];
  const ax = i => (Math.abs(p.axes[i] || 0) > 0.18 ? p.axes[i] : 0);
  const any = p.buttons.some(x => x.pressed) || p.axes.some(a => Math.abs(a) > 0.3);
  if (any) setDevice('pad');
  const out = { move: [ax(0), -ax(1)], look: [ax(2) * 9, ax(3) * 7] };
  if (!busy()) {
    if (edge(9)) openMenu();
    if (edge(0)) jumpQ = true;
    if (edge(7)) place(); if (edge(6)) remove(); if (edge(2)) turn(1); if (edge(3)) stepTier(1);
    if (edge(4)) stepPiece(-1); if (edge(5)) stepPiece(1); if (edge(12)) stepGroup(-1); if (edge(13)) stepGroup(1);
  }
  p.buttons.forEach((x, i) => { padPrev[i] = x.pressed; });
  return out;
}
function readInput() {
  const k = id => KEYS[id].some(c => held.has(c));
  const pad = readPad();
  let mx = (k('right') ? 1 : 0) - (k('left') ? 1 : 0), my = (k('forward') ? 1 : 0) - (k('back') ? 1 : 0);
  mx += touchMove[0]; my += touchMove[1];
  if (pad) { mx += pad.move[0]; my += pad.move[1]; look[0] += pad.look[0]; look[1] += pad.look[1]; }
  const inp = { move: busy() ? [0, 0] : [Math.max(-1, Math.min(1, mx)), Math.max(-1, Math.min(1, my))], lift: 0, look, zoom, jump: jumpQ && !busy(), walk: k('walk'), boost: false, dragPan: false };
  look = [0, 0]; zoom = 0; jumpQ = false;
  return inp;
}
const HINTS = {
  keys: 'Click or F place · Right click or X take down · R turn · Q / E piece · T material · 1–6 group · W A S D walk · drag to look',
  pad: 'RT place · LT take down · X turn · LB / RB piece · Y material · D-pad group · Start menu',
  touch: '',
};
function drawHint() { $('hint').textContent = HINTS[device] || ''; touch.show(device === 'touch'); }

// ------------------------------------------------------------------ the ☰ menu, Report a bug, controls
const windows = createWindows({ closeIcon: '×' });
createPadNav({ busy: () => !busy(), layers: '.uk-win' });
const where = () => { const W = world.ctl.walker, c = world.camera.position; return { scene: SCENE, walker: [+W.x.toFixed(1), +W.y.toFixed(1), +W.z.toFixed(1)], camera: [+c.x.toFixed(1), +c.y.toFixed(1), +c.z.toFixed(1)], piece: state.piece, tier: state.tier, pieces: base.size, rows: base.size <= 400 ? base.toJSON() : { at: base.at, yaw: base.yaw, rows: base.size } }; };
const reporter = createReporter({
  game: 'buildkit', routes: ['/api/report/buildkit'], context: () => ({ build: 'buildkit', state: where() }),
  fetch: async (url, o) => { await account.call('/report/buildkit', { method: 'POST', body: JSON.parse(o.body), signal: o.signal }); return { ok: true }; },
});
reporter.screenshot = () => { try { world.renderer.render(world.scene, world.camera); let s = canvas.toDataURL('image/jpeg', 0.5); if (s.length > 400000) s = canvas.toDataURL('image/jpeg', 0.3); return s.length <= 400000 ? s : null; } catch { return null; } };
// (reports still waiting from an earlier visit go by themselves: UI Kit's reporter sends them 4 s after start + when back online)
// the lag recorder (shared/lagmeter.js): ☰ → Send a lag report
const lag = createLagMeter({ play: { me: () => ({ x: world.ctl.walker.x, z: world.ctl.walker.z }) }, settings: { quality, scene: SCENE } }, { renderer: world.renderer });
const lagReport = () => openLagReport({ reporter, lag, open: o => windows.open(o), renderer: world.renderer, settings: { quality, scene: SCENE }, extra: () => ({ state: { scene: SCENE, pieces: base.size } }) });
function openMenu() {
  windows.open({
    id: 'menu', title: 'Build Kit', size: 'narrow',
    render(body) {
      body.innerHTML = `<div class="bk-menu-list">
        <p class="bk-note">${fmt(base.size, { decimals: 0 })} pieces in this base.</p>
        <button type="button" class="uk-btn uk-primary" data-a="report">Report a bug / suggestion</button>
        <button type="button" class="uk-btn" data-a="lag">Send a lag report</button>
        <button type="button" class="uk-btn" data-a="scene">${SCENE === 'hill' ? 'Go to the flat pad' : 'Go to the hillside (a realm)'}</button>
        <button type="button" class="uk-btn" data-a="free">${free ? 'Count the goods (a stock to spend)' : 'Free building (goods not counted)'}</button>
        ${free ? '' : '<button type="button" class="uk-btn" data-a="refill">Refill the goods</button>'}
        <button type="button" class="uk-btn" data-a="sample">Build a 2,000-piece test base</button>
        <button type="button" class="uk-btn" data-a="clear">Clear the base</button>
        <button type="button" class="uk-btn" data-a="keys">Controls</button>
        <a class="uk-btn" href="../">Back to the Playground</a></div>`;
      body.onclick = e => {
        const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
        if (a === 'report') { windows.back(); openReport({ reporter, open: o => windows.open(o), text: { title: 'Report a bug / suggestion', withShot: 'A picture of your screen, where you stand and the base go with it.' } }); }
        if (a === 'lag') { windows.back(); lagReport(); }
        if (a === 'scene') { location.search = SCENE === 'hill' ? '' : '?scene=hill'; }
        if (a === 'free') { free = !free; drawGoods(); windows.back(); openMenu(); }
        if (a === 'refill') { stock = { ...STOCK0 }; drawGoods(); toast('Goods refilled', 'good'); }
        if (a === 'sample') { windows.back(); sample(2000); }
        if (a === 'clear') { windows.back(); clearBase(); }
        if (a === 'keys') { windows.back(); openKeys(); }
      };
    },
  });
}
function openKeys() {
  const rows = [['Place', 'Click · F', 'RT', 'Place'], ['Take down', 'Right click · X', 'LT', 'Take down'], ['Turn the piece', 'R', 'X', 'Turn'], ['Piece', 'Q / E', 'LB / RB', 'the picker'],
    ['Group', '1–6 · Z / C', 'D-pad up / down', 'the picker'], ['Material', 'T', 'Y', 'the picker'], ['Walk', 'W A S D (Shift: slowly)', 'Left stick', 'Stick'], ['Look', 'Drag · wheel zooms', 'Right stick', 'Drag'], ['Jump', 'Space', 'A', 'Jump'], ['Menu', 'Esc', 'Start', '☰']];
  windows.open({ id: 'keys', title: 'Controls', size: 'narrow', render(body) {
    body.innerHTML = `<table class="bk-keys"><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td>${device === 'pad' ? r[2] : device === 'touch' ? r[3] : r[1]}</td></tr>`).join('')}</tbody></table>`;
  } });
}
$('menu-btn').addEventListener('click', openMenu);
function clearBase() { const at = [world.ctl.walker.x, world.ctl.walker.y, world.ctl.walker.z]; newBase(at, 0); ghost.hide(); saveSoon(); }
function sample(n = 2000) {
  const W = world.ctl.walker, at = [W.x + 6, world.ground.heightAt(W.x + 6, W.z - 6) + 0.5, W.z - 6];
  newBase(at, snapYaw(W.camYaw));
  const t0 = performance.now(), r = sampleBase(base, { pieces: n });
  toast(`${fmt(r.placed, { decimals: 0 })} pieces built in ${fmt((performance.now() - t0) / 1000, { decimals: 1 })} s${r.refused.length ? ` (${r.refused.length} refused)` : ''}`, 'good');
  saveSoon();
  return r;
}

// ------------------------------------------------------------------ the frame
let current = null, last = performance.now(), frames = [], ready = false, ghostOn = true;
function resize() { world.resize(innerWidth, innerHeight); }
addEventListener('resize', resize); resize();
function drawCard() {
  const card = $('card');
  if (!current) { card.hidden = true; return; }
  card.hidden = false;
  const d = P.pieces[current.row[4]], cost = current.res.cost || {};
  $('card-name').textContent = `${d.label} · ${P.tiers[current.row[5]].label}`;
  $('card-cost').textContent = costText(P, cost);
  const ok = current.res.ok;
  card.classList.toggle('no', !ok);
  $('card-why').textContent = ok ? (device === 'touch' ? 'Fits: tap Place' : device === 'pad' ? 'Fits: RT to place' : 'Fits: click or F to place') : current.res.reason;
}
let cardSig = '';
function frame(now) {
  lag.begin(now);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const inp = readInput();
  lag.mid();
  world.frame(dt, inp);
  if (view) { view.sync(); view.update(world.camera); }
  current = busy() || !ghostOn ? null : aim();
  if (current) ghost.show(base, current.row, current.res.ok); else ghost.hide();
  const sig = current ? current.row.join() + current.res.ok + current.res.reason + device : '';
  if (sig !== cardSig) { cardSig = sig; drawCard(); }
  frames.push(performance.now() - now); if (frames.length > 240) frames.shift();
  lag.end();
  requestAnimationFrame(frame);
}

drawPicker(); drawGoods(); drawHint();
$('loading').hidden = true;
ready = true;
requestAnimationFrame(frame);

// ------------------------------------------------------------------ for tests and shots
window.buildkit = {
  lag, lagReport, reporter,
  get base() { return base; }, get view() { return view; }, world, ghost, P, get current() { return current; },
  pick(piece, tier) { if (piece) { state.piece = piece; state.group = P.pieces[piece].group; } if (tier) state.tier = tier; drawPicker(); },
  turn, aim, place, remove, sample, clear: clearBase, setFree(v) { free = v; drawGoods(); }, showGhost(v) { ghostOn = v; },
  /** Frame time over n frames: { median, p95 } in ms (the time from one frame to the next, as drawn). */
  measure: (n = 120) => new Promise(res => { const t = []; let p = performance.now(); const tick = now => { t.push(now - p); p = now; if (t.length < n) requestAnimationFrame(tick); else { t.sort((a, b) => a - b); res({ median: +t[Math.floor(n / 2)].toFixed(2), p95: +t[Math.floor(n * 0.95)].toFixed(2), frames: n }); } }; requestAnimationFrame(tick); }),
  /** The work of one frame, without waiting for the screen: n frames drawn back to back, each finished on the GPU
   *  (gl.finish) → { median, p95 } ms. What a frame costs, not the screen's 60 Hz. */
  measureWork(n = 60) {
    const gl = world.renderer.getContext(), t = [], idle = { move: [0, 0], lift: 0, look: [0, 0], zoom: 0, jump: false, walk: false, boost: false, dragPan: false };
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      world.frame(1 / 60, idle); view.sync(); view.update(world.camera); const A = aim(); if (A) ghost.show(base, A.row, A.res.ok);
      gl.finish(); t.push(performance.now() - t0);
    }
    t.sort((a, b) => a - b);
    return { median: +t[Math.floor(n / 2)].toFixed(2), p95: +t[Math.floor(n * 0.95)].toFixed(2), frames: n };
  },
  /** Stand the walker at [x, z] (world) looking toward [tx, tz], the camera `dist` behind at `pitch`. */
  look(at, target, { dist = 7.5, pitch = -0.28 } = {}) { const W = world.ctl.walker; world.ctl.setMode('walk', at); W.camYaw = W.yaw = Math.atan2(-(target[0] - at[0]), -(target[1] - at[1])); W.camDist = dist; W.camPitch = pitch; W.vx = W.vz = 0; },
  stats: () => ({ ...(view?.stats || {}), pieces: base.size, render: { calls: world.renderer.info.render.calls, triangles: world.renderer.info.render.triangles }, frame: frames.length ? +(frames.reduce((a, b) => a + b, 0) / frames.length).toFixed(2) : 0 }),
  ready: true, scene: SCENE, quality,
};
document.body.dataset.ready = '1';
