// Fellhost — the overworld drawn as a painted miniature: a board of Biome Kit ground on a table, Tree Kit woods, House
// Kit towns built once and shrunk to the map, the lake in Water Kit water, painted dirt roads, rocks and lair camps, and
// the parties as wooden game pieces (a painted base, little figures and a banner on a pole). It only draws: the land
// comes from js/sim/overworld.js (worldMap / heightAt / terrainAt) and the parties from the game's state each frame.
//
//   const view = await createOverworldView({ renderer, map, W, quality: 'desktop' | 'phone', progress })
//   view.update(dt, { player: { x, z, moving }, parties: [{ id, kind, x, z, count, label, color, mode }], hour, day })
//   view.render() · view.resize(w, h) · view.pick(cx, cy) → { x, z } | null · view.pickTown(cx, cy) → id | null
//   view.pickParty(cx, cy) → id | null · view.setZoom(d) / view.zoomBy(f) · view.marker(x, z) · view.labels (a div)
//   view.stats() → { draws, triangles, load } · view.dispose()
//
// Scale: 1 map unit ≈ 25 m of land, but the board is a model railway — a piece is ~2 units tall, trees 9-17 units
// (rule 74: a tree is 10-15× a person), a house ~1.3 units. North = -z = screen up (the camera looks north, yaw fixed).
// Lights are made once and only change colour / strength (rule 29). Every model wears a picture (rule 77).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt, onRoad } from '../sim/overworld.js';
import { buildProps, groundBlend, SURFACES } from '../../../../biomekit/js/kit.js';
import { makeForest, createWind, configureTufts } from '../../../../treekit/js/kit.js';
import { createHouseKit } from '../../../../housekit/js/housekit.js';
import { createWaterWorld, createWaterView } from '../../../../waterkit/js/kit.js';
import { makeSurface } from '../../../../highdef-3d/js/kit/textures.js';

// every look number in one place
export const OW_LOOK = {
  pitch: 56 * Math.PI / 180,          // camera tilt above the ground
  fov: 34,
  zoom: { min: 32, max: 250, start: 92 },
  follow: 5,                          // camera catch-up rate (1/s)
  tokenEase: 10,                      // drawn piece catch-up rate toward the sim position (1/s)
  tree: { spacing: { desktop: 6.1, phone: 7.2 }, h: [9, 14], giant: [15.5, 17.5] },
  town: { scale: 0.21, size: { town: 0.85, village: 0.5 } },
  road: { width: 3.2, step: 1.5 },
  board: { depth: 7 },                // how far the board's side drops to the table
  groundScale: 0.075,                 // the painted ground picture repeats every ~13 units
  player: { color: '#c22c33', rim: '#d9b04a' },
};
const TAU = Math.PI * 2;
const tick = () => new Promise(r => setTimeout(r, 0));
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** @returns {Promise<object>} the view (see the header) */
export async function createOverworldView({ renderer, map, W = null, quality = 'desktop', progress = () => {} } = {}) {
  const t0 = performance.now(), times = {};
  let tLast = t0; const lap = k => { const n = performance.now(); times[k] = Math.round(n - tLast); tLast = n; };
  const phone = quality === 'phone';
  const H = map.size / 2;
  const R = rng(map.seed * 131 + 7);
  const disposables = new Set();
  const own = x => { disposables.add(x); return x; };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(OW_LOOK.fov, 1, 1, 3000);
  renderer.shadowMap.enabled = !phone;
  // PCF, not PCFSoft: this three.js removed PCFSoft and swaps it for PCF only when the shadow map is drawn, so shaders
  // built before that (a second map view's warm-up) sampled the shadow map the wrong way and drew NOTHING — every
  // town and road showed only its shadow (2026-12-05, 'GL_INVALID_OPERATION: Mismatch between texture format and sampler type')
  if (!phone) renderer.shadowMap.type = THREE.PCFShadowMap;

  // ---------------------------------------------------------------- the ground the board is drawn on
  // the drawn height = the sim's height, except inside the lake (the sim says "lake" for d < r): pushed under the water
  const lake = map.lake;
  let level = Infinity;
  for (let k = 0; k < 48; k++) { const a = k / 48 * TAU; level = Math.min(level, heightAt(map, lake.x + Math.cos(a) * lake.r, lake.z + Math.sin(a) * lake.r)); }
  level -= 0.06;
  const inTown = (x, z, pad = 0) => map.towns.some(t => dist(x, z, t.x, t.z) < t.r + pad);
  // still pools in the marshes (drawn only: the sim's marsh is slow ground, the pools are its wet hollows) — the ground
  // dips under each so its shore is a smooth slope, not the ground grid's steps
  const pools = [];
  for (const m of map.marshes) for (let k = 0; k < (phone ? 4 : 6); k++) {
    const a = R() * TAU, rr = m.r * 0.65 * Math.sqrt(R()), x = m.x + Math.cos(a) * rr, z = m.z + Math.sin(a) * rr, r = 4 + R() * 4;
    if (onRoad(map, x, z, r + 3) || inTown(x, z, r + 6) || pools.some(p => dist(x, z, p.x, p.z) < p.r + r + 2)) continue;
    let lo = heightAt(map, x, z); for (let q = 0; q < 16; q++) { const b = q / 16 * TAU; lo = Math.min(lo, heightAt(map, x + Math.cos(b) * r * 1.4, z + Math.sin(b) * r * 1.4)); }
    pools.push({ x, z, r, level: lo - 0.12 });
  }
  const groundY = (x, z) => {
    let h = heightAt(map, x, z);
    for (const p of pools) { const d = dist(x, z, p.x, p.z) / p.r; if (d < 1.6) h = Math.min(h, p.level + (d - 1) * p.r * 0.35 - 0.9 * smooth(0, 0.35, 1 - d)); }
    const dl = dist(x, z, lake.x, lake.z) / lake.r;
    if (dl > 1.3) return h;
    // a bank that slopes through the water level right at the sim's shore (d = r), then the lake bed
    const bank = level + (dl - 1) * lake.r * 0.22 - 2.4 * smooth(0, 0.22, 1 - dl);
    return Math.min(h, bank);
  };
  // which Biome Kit ground a spot wears
  const biomeAt = (x, z) => {
    const dl = dist(x, z, lake.x, lake.z);
    if (dl < lake.r + 4) return 'riparian';
    if (map.marshes.some(m => dist(x, z, m.x, m.z) < m.r)) return 'swamp_wetland';
    const edge = map.burntZ + Math.sin(x / 37 + map.seed) * 9 + Math.sin(x / 13 + map.seed * 2) * 4;   // a ragged burn line
    const burnt = z < edge;
    if (map.forests.some(f => dist(x, z, f.x, f.z) < f.r)) return burnt ? 'blighted_wood' : (z < map.burntZ + 60 ? 'temperate_mixed' : 'temperate_deciduous');
    if (burnt) return z < edge - 30 ? 'ash_plain' : 'volcanic_ashlands';
    if (z < edge + 16) return 'shrubland';
    for (const h of map.hills) { const d = dist(x, z, h.x, h.z) / h.r; if (d < 0.45 && h.h > 8) return 'mountain_rock'; if (d < 0.7) return 'hills'; }
    return 'meadow';
  };
  progress('Painting the land', 0.05); await tick();
  const ground = boardGround(map, groundY, biomeAt, phone ? 4 : 2.5, 7, own);
  ground.receiveShadow = !phone;
  paintGround(ground.geometry, map);
  scene.add(ground); own(ground.geometry); lap('ground');

  // the board's sides (painted earth layers) and the table it stands on
  const sideTex = own(earthTexture());
  const sideMat = own(new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.95 }));
  scene.add(boardSides(groundY, H, OW_LOOK.board.depth, sideMat, own));
  const tableTex = own(woodTexture(512, '#4a3222', '#2e1d13'));
  tableTex.wrapS = tableTex.wrapT = THREE.RepeatWrapping; tableTex.repeat.set(14, 14); tableTex.anisotropy = 8;
  const table = new THREE.Mesh(own(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2)), own(new THREE.MeshStandardMaterial({ map: tableTex, roughness: 0.7 })));
  table.position.y = -OW_LOOK.board.depth - 0.02; table.receiveShadow = !phone; scene.add(table);

  // ---------------------------------------------------------------- roads: painted dirt strips through each road's 3 points
  progress('Laying the roads', 0.15); await tick();
  const roadMap = own(makeSurface('dirt', { size: 256, seed: 21 }).map);
  roadMap.wrapS = roadMap.wrapT = THREE.RepeatWrapping;
  const roadAlpha = own(roadEdgeTexture());
  const roadMat = own(new THREE.MeshStandardMaterial({ map: roadMap, alphaMap: roadAlpha, transparent: true, depthWrite: false, roughness: 1, color: '#cdb38a', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const roadGeo = own(roadsGeometry(map, groundY));
  const roads = new THREE.Mesh(roadGeo, roadMat); roads.renderOrder = 1; roads.receiveShadow = !phone; roads.name = 'roads';
  scene.add(roads); lap('roads');

  // ---------------------------------------------------------------- the lake (Water Kit)
  progress('Filling the lake', 0.22); await tick();
  const water = createWaterWorld({ groundAt: groundY });
  water.add({ kind: 'lake', style: 'clear_lake', level, shape: { x: lake.x, z: lake.z, r: lake.r + 4 } });
  for (const p of pools) water.add({ kind: 'pond', style: 'swamp_water', level: p.level, shape: { x: p.x, z: p.z, r: p.r + 1.5 } });
  const waterView = createWaterView(water, { quality: phone ? 'low' : 'medium', resolution: phone ? 1.1 : 1.6 });
  scene.add(waterView.group); lap('water');

  // ---------------------------------------------------------------- trees: big woods, lone trees, dead trees in the burnt north
  progress('Planting the woods', 0.3); await tick();
  if (phone) configureTufts({ cell: 128 });
  const wind = createWind({ seed: map.seed, strength: 0.22, gust: 0.35 });
  const trees = plantList(map, groundY, R, phone, inTown);
  const forest = await makeForest(trees, { quality: phone ? 'low' : 'medium', wind, shadows: !phone, cell: phone ? 160 : 240, vary: 0.9 });
  scene.add(forest.group); lap('trees');

  // ---------------------------------------------------------------- rocks, reeds, flowers and the lair camps (Biome Kit)
  progress('Placing rocks and camps', 0.5); await tick();
  const propItems = propList(map, groundY, R, phone, inTown);
  const props = buildProps(propItems, { quality: phone ? 'low' : 'medium', wind });
  props.group.traverse(o => { if (o.isMesh) { o.castShadow = !phone && o.castShadow; o.receiveShadow = !phone; } });
  scene.add(props.group); lap('props');

  // ---------------------------------------------------------------- towns (House Kit, built once each, shrunk to the map)
  progress('Building the towns', 0.6); await tick();
  // one House Kit per page and quality (a second map view reuses it: no second set-up)
  const hk = await (HK_BY_Q[phone ? 'low' : 'medium'] ||= createHouseKit({ quality: phone ? 'low' : 'medium' }));
  const towns = [];
  for (const [i, t] of map.towns.entries()) {
    progress(`Building ${t.name}`, 0.6 + 0.3 * i / map.towns.length); await tick();
    towns.push(buildTown(hk, t, map, groundY, phone));
    scene.add(towns[i].group);
  }

  lap('towns');
  // ---------------------------------------------------------------- light: one sun / moon + one sky light, made once
  progress('Lighting', 0.93); await tick();
  const hemi = new THREE.HemisphereLight('#cfe3ff', '#5d5236', 1.1);
  const sun = new THREE.DirectionalLight('#fff3e0', 2.4);
  sun.castShadow = !phone;
  if (!phone) { sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.4; }
  scene.add(hemi, sun, sun.target);
  scene.fog = new THREE.Fog('#b9c6c9', 300, 900);
  scene.background = new THREE.Color('#b9c6c9');

  // ---------------------------------------------------------------- pieces (tokens), rings, the tap marker
  const pieces = createPieces(scene, own, phone);
  const labels = createLabels();

  // ---------------------------------------------------------------- camera
  const cam = { tx: 0, tz: 0, d: OW_LOOK.zoom.start, want: OW_LOOK.zoom.start, first: true };
  let W_ = 1, H_ = 1, time = 0, frame = 0;
  function placeCamera() {
    const p = OW_LOOK.pitch, ty = groundY(cam.tx, cam.tz) * 0.6;
    camera.position.set(cam.tx, ty + Math.sin(p) * cam.d, cam.tz + Math.cos(p) * cam.d);
    camera.lookAt(cam.tx, ty, cam.tz);
    camera.updateMatrixWorld();
    scene.fog.near = cam.d * 1.6; scene.fog.far = cam.d * 4.2 + 200;
  }
  placeCamera();

  // warm the shaders once with everything in place (rule 29)
  pieces.warm();
  try { await waterView.warm(renderer, camera, { scene, into: ['screen'] }); } catch { /* older kit: compile below covers it */ }
  renderer.compile(scene, camera);
  pieces.unwarm(); lap('warm');
  const loadMs = Math.round(performance.now() - t0);
  progress('Ready', 1);

  // ---------------------------------------------------------------- the clock's light
  const C = { a: new THREE.Color(), b: new THREE.Color(), warm: new THREE.Color('#ffae6b') };
  let lastLight = -1;
  function light(hour) {
    if (Math.abs(hour - lastLight) < 0.02) return;
    lastLight = hour;
    const day = smooth(5, 7.5, hour) * (1 - smooth(18.5, 21, hour));
    const warm = Math.max(Math.exp(-(((hour - 6.6) / 1.1) ** 2)), Math.exp(-(((hour - 19.6) / 1.1) ** 2)));
    sun.color.copy(C.a.set('#8ea8ff')).lerp(C.b.set('#fff3e0'), day).lerp(C.warm, warm * 0.65);
    sun.intensity = 0.85 + 1.75 * day;
    hemi.color.copy(C.a.set('#3a4f86')).lerp(C.b.set('#d4e6ff'), day).lerp(C.warm, warm * 0.35);
    groundNight.value = 1 - day;
    hemi.groundColor.copy(C.a.set('#1a2440')).lerp(C.b.set('#5d5236'), day);
    hemi.intensity = 1.05 + 0.15 * day;
    const bg = C.a.set('#182033').lerp(C.b.set('#b9c6c9'), day).lerp(C.warm, warm * 0.25);
    scene.background.copy(bg); scene.fog.color.copy(bg);
    hk.night(1 - day, hour);
    sunAngle = day > 0.02 ? ((hour - 6) / 12) * Math.PI : null;
  }
  let sunAngle = 0;
  function aimSun() {
    const a = sunAngle, tx = cam.tx, tz = cam.tz, ty = groundY(tx, tz);
    // day: east at dawn, high at noon, west at dusk, a little from the south (the side the camera looks from)
    if (a != null) sun.position.set(tx + Math.cos(a) * 110, ty + 50 + Math.sin(a) * 120, tz + 70);
    else sun.position.set(tx - 60, ty + 140, tz + 80);             // the moon
    // the shadow box covers what the camera sees: centred a little up the screen (the far side shows more ground)
    const up = cam.d * 0.3;
    sun.position.z -= up; sun.target.position.set(tx, ty, tz - up);
    if (!phone) {
      const s = Math.max(50, Math.min(230, cam.d * 1.4)), sc = sun.shadow.camera;
      if (sc.right !== s) { sc.left = -s; sc.right = s; sc.top = s; sc.bottom = -s; sc.near = 1; sc.far = 500; sc.updateProjectionMatrix(); }
    }
  }

  // ---------------------------------------------------------------- per frame
  let lastState = null;
  function update(dt, state = {}) {
    dt = Math.min(0.1, Math.max(0, dt || 0));
    time += dt; frame++;
    lastState = state;
    const P = state.player;
    if (P) {
      pieces.setPlayer(P, dt, time);
      const d = pieces.playerDrawn();
      if (cam.first) { cam.tx = d.x; cam.tz = d.z; cam.first = false; }
      const k = 1 - Math.exp(-OW_LOOK.follow * dt);
      cam.tx += (d.x - cam.tx) * k; cam.tz += (d.z - cam.tz) * k;
    }
    cam.d += (cam.want - cam.d) * (1 - Math.exp(-10 * dt));
    cam.tx = Math.max(-H, Math.min(H, cam.tx)); cam.tz = Math.max(-H, Math.min(H, cam.tz));
    placeCamera();
    pieces.setParties(state.parties || [], dt, time, groundY);
    pieces.setScale(Math.max(1.7, Math.min(3, cam.d / 55)));
    pieces.tick(dt, time, groundY);
    light(state.hour ?? 12);
    aimSun();
    wind.update(dt);
    waterView.update(dt, { sky: scene.background });
    labels.place(frame % 3 === 0);
  }
  function render() { renderer.render(scene, camera); }
  function resize(w, h) {
    W_ = Math.max(1, w); H_ = Math.max(1, h);
    camera.aspect = W_ / H_; camera.updateProjectionMatrix();
    renderer.setSize(W_, H_);
    labels.layer.style.width = W_ + 'px'; labels.layer.style.height = H_ + 'px';
  }

  // ---------------------------------------------------------------- picking
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function rayFrom(cx, cy) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray;
  }
  /** The ground point under a screen point (march down the ray, then halve the step), or null off the board. */
  function pick(cx, cy) {
    const { origin: o, direction: v } = rayFrom(cx, cy);
    let a = 0, b = -1;
    for (let t = 2; t < 3000; t += 2) {
      const x = o.x + v.x * t, y = o.y + v.y * t, z = o.z + v.z * t;
      if (y <= groundY(x, z)) { b = t; break; }
      a = t;
      if (y < -OW_LOOK.board.depth) break;
    }
    if (b < 0) return null;
    for (let i = 0; i < 14; i++) { const m = (a + b) / 2, x = o.x + v.x * m, z = o.z + v.z * m; if (o.y + v.y * m <= groundY(x, z)) b = m; else a = m; }
    const x = o.x + v.x * b, z = o.z + v.z * b;
    if (Math.abs(x) > H || Math.abs(z) > H) return null;
    return { x, z };
  }
  const _v = new THREE.Vector3();
  function toScreen(x, y, z) {
    _v.set(x, y, z).project(camera);
    const r = renderer.domElement.getBoundingClientRect();
    return { x: r.left + (_v.x + 1) / 2 * r.width, y: r.top + (1 - _v.y) / 2 * r.height, front: _v.z < 1 };
  }
  function pickTown(cx, cy) {
    let best = null, bd = Infinity;
    for (const T of towns) {
      const s = toScreen(T.town.x, T.y + 1, T.town.z); if (!s.front) continue;
      const e = toScreen(T.town.x + T.town.r, T.y + 1, T.town.z), rad = Math.max(28, Math.abs(e.x - s.x) * 1.1);
      const d = Math.hypot(cx - s.x, cy - s.y);
      if (d < rad && d < bd) { bd = d; best = T.town.id; }
    }
    return best;
  }
  function pickParty(cx, cy) {
    let best = null, bd = Infinity;
    for (const p of pieces.drawn()) {
      if (p.player) continue;
      const s = toScreen(p.x, p.y + 1.1 * pieces.scale(), p.z); if (!s.front) continue;
      const d = Math.hypot(cx - s.x, cy - s.y);
      if (d < 34 && d < bd) { bd = d; best = p.id; }
    }
    return best;
  }

  // ---------------------------------------------------------------- labels (an HTML layer over the canvas)
  function createLabels() {
    injectCss();
    const layer = document.createElement('div');
    layer.className = 'ow-labels';
    const all = new Map();       // key → { el, text, w, h, prio, kind, x, y, z, lift, shown }
    function get(key, text, cls, prio, color) {
      let L = all.get(key);
      if (!L) { const el = document.createElement('div'); el.className = 'ow-label ' + cls; layer.appendChild(el); L = { el, text: null, w: 0, h: 0, prio, lift: 0, hide: false, color: null }; all.set(key, L); }
      if (L.text !== text) { L.el.textContent = text; L.text = text; L.w = 0; }
      if (color && L.color !== color) { L.el.style.setProperty('--ow-c', color); L.color = color; }
      L.prio = prio; L.seen = frame;
      return L;
    }
    function place(declutterNow) {
      for (const T of towns) { const L = get('t' + T.town.id, T.town.name, T.town.kind === 'town' ? 'town' : 'village', T.town.kind === 'town' ? 2 : 3); L.wx = T.town.x; L.wy = T.top; L.wz = T.town.z; }
      if (map.dragonLair) { const D = map.dragonLair, L = get('dragon', `${D.name}'s lair`, 'party chase', 2, '#8a2a1a'); L.wx = D.x; L.wy = groundY(D.x, D.z) + 4; L.wz = D.z; }
      const sc = pieces.scale();
      for (const p of pieces.drawn()) {
        const L = p.player ? get('player', 'Your company', 'player', 0) : get('p' + p.id, p.label || '', 'party' + (p.mode === 'chase' ? ' chase' : ''), p.mode === 'chase' ? 1 : 4, p.color);
        L.wx = p.x; L.wy = p.y + 2.5 * sc; L.wz = p.z;
      }
      const r = renderer.domElement.getBoundingClientRect(), list = [];
      for (const [key, L] of all) {
        if (L.seen !== frame) { L.el.remove(); all.delete(key); continue; }
        _v.set(L.wx, L.wy, L.wz).project(camera);
        const on = _v.z < 1 && Math.abs(_v.x) < 1.15 && Math.abs(_v.y) < 1.15;
        L.sx = (_v.x + 1) / 2 * r.width; L.sy = (1 - _v.y) / 2 * r.height;
        if (!on) { L.el.style.display = 'none'; L.off = true; continue; }
        if (L.off) { L.el.style.display = ''; L.off = false; }
        if (!L.w) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; }
        list.push(L);
      }
      if (declutterNow) declutter(list, r.width);
      for (const L of list) {
        L.el.style.visibility = L.hide ? 'hidden' : 'visible';
        L.el.style.transform = `translate(${Math.round(L.sx - L.w / 2)}px, ${Math.round(L.sy - L.h + L.lift)}px)`;
      }
    }
    return { layer, place, clear() { layer.remove(); all.clear(); } };
  }

  function marker(x, z) { pieces.marker(x, z, groundY(x, z)); }
  function setZoom(d) { cam.want = Math.max(OW_LOOK.zoom.min, Math.min(OW_LOOK.zoom.max, d)); }
  function zoomBy(f) { setZoom(cam.want * f); }
  function stats() { return { draws: renderer.info.render.calls, triangles: renderer.info.render.triangles, load: loadMs, times, trees: trees.length, props: propItems.length }; }
  function dispose() {
    labels.clear();
    forest.dispose?.(); props.dispose();
    for (const T of towns) T.res.dispose();
    waterView.dispose?.();
    pieces.dispose();
    for (const d of disposables) d.dispose?.();
    scene.clear();
  }
  return { scene, camera, update, render, resize, pick, pickTown, pickParty, setZoom, zoomBy, labels: labels.layer, marker, stats, dispose, groundY, get zoom() { return cam.want; }, get state() { return lastState; } };
}

// ================================================================== labels: keep them apart
/** Higher priority (lower number) keeps its place; a lower one is lifted above it, or hidden when that fails. */
function declutter(list, screenW) {
  list.sort((a, b) => a.prio - b.prio || b.sy - a.sy);
  const placed = [];
  for (const L of list) {
    L.lift = 0; L.hide = false;
    const hw = L.w / 2;
    if (screenW > L.w + 8) L.sx = Math.min(Math.max(L.sx, hw + 4), screenW - hw - 4);
    let ok = false;
    for (const tryLift of [0, -1, 1, -2]) {
      // -1 / -2 = above the one it hits, 1 = below its anchor
      let lift = tryLift === 1 ? L.h + 6 : 0;
      if (tryLift < 0) { lift = 0; for (let k = 0; k < -tryLift; k++) { const hit = placed.find(p => over(L, lift, p)); if (hit) lift = hit.top - 2 - L.sy; } }
      if (!placed.some(p => over(L, lift, p))) { L.lift = lift; ok = true; break; }
    }
    if (!ok) { L.hide = true; continue; }
    placed.push({ x: L.sx, w: L.w, top: L.sy + L.lift - L.h, bot: L.sy + L.lift });
  }
}
const over = (L, lift, p) => Math.abs(L.sx - p.x) < (L.w + p.w) / 2 + 2 && L.sy + lift - L.h < p.bot + 2 && L.sy + lift > p.top - 2;

let CSS_DONE = false;
const HK_BY_Q = {};
function injectCss() {
  if (CSS_DONE || typeof document === 'undefined') return;
  CSS_DONE = true;
  const s = document.createElement('style');
  s.textContent = `
.ow-labels { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 2; }
.ow-label { position: absolute; left: 0; top: 0; white-space: nowrap; font: 600 13px/1.25 system-ui, "Segoe UI", sans-serif;
  color: #fbf3e2; background: rgba(28, 22, 16, 0.78); border-radius: 999px; padding: 3px 10px 3px 9px;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8); box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35); will-change: transform; }
.ow-label.town { font: 700 15px/1.2 Georgia, "Times New Roman", serif; letter-spacing: 0.02em; padding: 4px 12px;
  background: rgba(52, 36, 22, 0.86); border: 1px solid rgba(232, 200, 130, 0.65); color: #ffeccc; }
.ow-label.village { font: 700 13px/1.2 Georgia, "Times New Roman", serif; padding: 3px 10px; background: rgba(52, 36, 22, 0.8);
  border: 1px solid rgba(232, 200, 130, 0.4); color: #f6e6c8; }
.ow-label.party { border-left: 4px solid var(--ow-c, #aaa); }
.ow-label.party.chase { background: rgba(110, 18, 18, 0.88); }
.ow-label.player { background: rgba(150, 26, 32, 0.92); border: 1px solid #e3bd5c; color: #fff6dc; font-weight: 700; }
`;
  document.head.appendChild(s);
}

// ================================================================== the board's ground
// The Biome Kit's painted ground material, on our own grid: one biome look-up per vertex, then the surface weights and
// colours box-blurred across borders (the kit's makeGround samples 17 points a vertex — 1.6 s+ for this board).
const srgbToLinear = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
function boardGround(map, groundY, biomeAt, res, blend, own) {
  const n = Math.round(map.size / res), N = n + 1, cnt = N * N;
  const g = new THREE.PlaneGeometry(map.size, map.size, n, n).rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  const table = new Map(), w = new Float32Array(cnt * 8), c = new Float32Array(cnt * 3);
  for (let i = 0; i < cnt; i++) {
    const x = pos.getX(i), z = pos.getZ(i), id = biomeAt(x, z);
    let e = table.get(id);
    if (!e) { const gb = groundBlend(() => id, 0, 0, 0.001); e = { w: gb.weights, c: gb.color.map(srgbToLinear) }; table.set(id, e); }
    for (let k = 0; k < 8; k++) w[i * 8 + k] = e.w[k] || 0;
    c[i * 3] = e.c[0]; c[i * 3 + 1] = e.c[1]; c[i * 3 + 2] = e.c[2];
    pos.setY(i, groundY(x, z));
  }
  const r = Math.max(1, Math.round(blend / res));
  boxBlur(w, N, 8, r); boxBlur(c, N, 3, r);
  const w0 = new Float32Array(cnt * 4), w1 = new Float32Array(cnt * 4);
  for (let i = 0; i < cnt; i++) for (let k = 0; k < 4; k++) { w0[i * 4 + k] = w[i * 8 + k]; w1[i * 4 + k] = w[i * 8 + 4 + k]; }
  g.setAttribute('aW0', new THREE.BufferAttribute(w0, 4)); g.setAttribute('aW1', new THREE.BufferAttribute(w1, 4)); g.setAttribute('aTint', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals(); g.computeBoundingSphere();
  const used = SURFACES.map((_, k) => { for (let i = k; i < w.length; i += 8) if (w[i] > 0.001) return true; return false; });
  const mesh = new THREE.Mesh(g, boardMaterial(used, own)); mesh.name = 'board ground';
  return mesh;
}
/**
 * The board's ground material: the Biome Kit's painted surfaces (highdef-3d makeSurface — the same pictures and names),
 * painted at 256 px and only for the surfaces this map uses, blended by the kit's per-vertex weights and coloured by its
 * biome tint. (The kit's own ground paints nine 512 px pictures on first use: ~3.5 s, too slow for the map screen.)
 */
const groundNight = { value: 0 };
function boardMaterial(used, own) {
  const grey = own(new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1)); grey.needsUpdate = true;
  const maps = SURFACES.map((name, i) => {
    if (!used[i]) return grey;
    const t = makeSurface(name, { size: 256, seed: 5 + i }).map; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  });
  const means = maps.map(meanLum);
  const U = { uNight: groundNight, uScale: { value: OW_LOOK.groundScale }, uMean0: { value: new THREE.Vector4(...means.slice(0, 4)) }, uMean1: { value: new THREE.Vector4(...means.slice(4, 8)) } };
  maps.forEach((t, i) => { U['tS' + i] = { value: t }; });
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aW0; attribute vec4 aW1; attribute vec3 aTint; varying vec4 vW0; varying vec4 vW1; varying vec3 vTint; varying vec2 vGXZ;')
      .replace('#include <project_vertex>', 'vW0 = aW0; vW1 = aW1; vTint = aTint; vGXZ = (modelMatrix * vec4(transformed, 1.0)).xz;\n#include <project_vertex>');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vW0; varying vec4 vW1; varying vec3 vTint; varying vec2 vGXZ; uniform float uScale; uniform float uNight; uniform vec4 uMean0; uniform vec4 uMean1;\n' + SURFACES.map((_, i) => `uniform sampler2D tS${i};`).join('\n'))
      .replace('#include <map_fragment>', `
        {
          vec2 uv = vGXZ * uScale;
          vec3 t = texture2D(tS0, uv).rgb * vW0.x + texture2D(tS1, uv).rgb * vW0.y + texture2D(tS2, uv).rgb * vW0.z + texture2D(tS3, uv).rgb * vW0.w
                 + texture2D(tS4, uv).rgb * vW1.x + texture2D(tS5, uv).rgb * vW1.y + texture2D(tS6, uv).rgb * vW1.z + texture2D(tS7, uv).rgb * vW1.w;
          float wsum = max(0.001, dot(vW0, vec4(1.0)) + dot(vW1, vec4(1.0)));
          t /= wsum;
          float mean = (dot(vW0, uMean0) + dot(vW1, uMean1)) / wsum;
          // the grass picture again at a much bigger size breaks the repeat up
          float big = dot(texture2D(tS0, vGXZ * uScale * 0.11 + 0.37).rgb, vec3(0.299, 0.587, 0.114)) / uMean0.x;
          float lum = dot(t, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = vTint * mix(vec3(1.0), mix(vec3(lum / mean), t / mean, 0.3), 0.7) * (0.82 + 0.18 * big);
          // night: the grass loses its colour toward a moonlit blue-grey (a number from the clock, no rebuild)
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(0.82, 0.92, 1.14), uNight * 0.6);
        }`);
  };
  m.customProgramCacheKey = () => 'fellhost-board-ground';
  m.name = 'fellhost board ground';
  return own(m);
}
function meanLum(tex) {
  const img = tex.image; if (!img || !img.width || img.width < 2) return 0.2;
  const c = canvas(16, 16), g = c.getContext('2d'); g.drawImage(img, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data; let s = 0;
  for (let i = 0; i < d.length; i += 4) s += (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
  return Math.max(0.03, Math.pow(s / 256, 2.2));
}
/** Separable box blur of an N × N grid of ch channels, radius r (edges clamp). */
function boxBlur(a, N, ch, r) {
  const tmp = new Float32Array(a.length), span = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    const src = pass ? tmp : a, dst = pass ? a : tmp;
    for (let line = 0; line < N; line++) for (let k = 0; k < ch; k++) {
      const at = i => (pass ? (Math.min(N - 1, Math.max(0, i)) * N + line) : (line * N + Math.min(N - 1, Math.max(0, i)))) * ch + k;
      let sum = 0; for (let i = -r; i <= r; i++) sum += src[at(i)];
      for (let i = 0; i < N; i++) { dst[at(i)] = sum / span; sum += src[at(i + r + 1)] - src[at(i - r)]; }
    }
  }
}

// ================================================================== painted ground: big soft patches over the kit's colours
// The Biome Kit ground is one colour per biome; a painted board has drifts of lighter, warmer and darker ground. Only the
// per-vertex tint is changed (no shader change): soft noise patches, sunlit warm hill tops, darker hollows and wood edges.
function paintGround(geo, map) {
  const pos = geo.getAttribute('position'), tint = geo.getAttribute('aTint');
  const n2 = (x, z, s) => { const a = Math.sin(x * 0.9 + s) * Math.cos(z * 1.1 - s * 0.7) + Math.sin(x * 0.37 - z * 0.53 + s * 2.1) * 0.8 + Math.sin((x + z) * 0.21 + s) * 0.5; return a / 2.3; };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const big = n2(x / 14, z / 14, map.seed), small = n2(x / 4, z / 4, map.seed + 4);
    let r = tint.getX(i), g = tint.getY(i), b = tint.getZ(i);
    const light = 1 + big * 0.3 + small * 0.1;
    r *= light; g *= light; b *= light;
    const warm = Math.max(0, n2(x / 22, z / 22, map.seed + 9)) * 0.6 + Math.max(0, y - 3) * 0.035;   // dry, golden drifts and hill tops
    r += warm * 0.11; g += warm * 0.03; b -= warm * 0.02;
    const low = Math.max(0, -y) * 0.05;                                                                 // damp hollows
    r *= 1 - low; g *= 1 - low * 0.6; b *= 1 - low * 0.4;
    for (const f of map.forests) { const d = Math.hypot(x - f.x, z - f.z) / f.r; if (d < 1) { const k = 0.18 * (1 - Math.max(0, (d - 0.75) / 0.25)); r *= 1 - k; g *= 1 - k * 0.7; b *= 1 - k * 0.8; } }
    tint.setXYZ(i, Math.max(0, r), Math.max(0, g), Math.max(0, b));
  }
  tint.needsUpdate = true;
}

// ================================================================== trees
function plantList(map, groundY, R, phone, inTown) {
  const out = [];
  const sp = OW_LOOK.tree.spacing[phone ? 'phone' : 'desktop'];
  const clearOf = (x, z, pad) => !onRoad(map, x, z, 3.2) && !inTown(x, z, pad) && dist(x, z, map.lake.x, map.lake.z) > map.lake.r + 3;
  const [h0, h1] = OW_LOOK.tree.h, [g0, g1] = OW_LOOK.tree.giant;
  const pick = (list) => { let s = 0; for (const [, w] of list) s += w; let r = R() * s; for (const [id, w] of list) if ((r -= w) <= 0) return id; return list[0][0]; };
  for (const f of map.forests) {
    const hilly = map.hills.some(h => dist(f.x, f.z, h.x, h.z) < h.r);
    const north = f.z < map.burntZ + 70;
    const mix = hilly || north
      ? [['spruce', 4], ['pine', 3], ['fir', 2], ['birch', 1], ['oak', 1]]
      : [['oak', 5], ['beech', 3], ['birch', 2], ['autumn_maple', 1], ['pine', 1.5], ['spruce', 1]];
    for (let gx = f.x - f.r; gx <= f.x + f.r; gx += sp) for (let gz = f.z - f.r; gz <= f.z + f.r; gz += sp) {
      const x = gx + (R() - 0.5) * sp * 0.9, z = gz + (R() - 0.5) * sp * 0.9;
      const d = dist(x, z, f.x, f.z) / f.r;
      const edge = 0.97 + 0.05 * Math.sin(Math.atan2(z - f.z, x - f.x) * 3 + f.x);
      if (d > edge || !clearOf(x, z, 7)) continue;
      const giant = d < 0.35 && R() < 0.12;
      const id = giant ? (hilly || north ? 'spruce' : 'ancient_oak') : pick(mix);
      out.push({ id, x, z, y: groundY(x, z), rot: R() * TAU, h: giant ? g0 + R() * (g1 - g0) : h0 + R() * (h1 - h0) });
    }
  }
  // willows by the marsh and the lake shore
  for (const m of map.marshes) for (let k = 0; k < (phone ? 5 : 8); k++) {
    const a = R() * TAU, rr = m.r * (0.3 + R() * 0.8), x = m.x + Math.cos(a) * rr, z = m.z + Math.sin(a) * rr;
    if (clearOf(x, z, 7)) out.push({ id: 'willow', x, z, y: groundY(x, z), rot: R() * TAU, h: 9 + R() * 3 });
  }
  for (let k = 0; k < (phone ? 6 : 10); k++) {
    const a = R() * TAU, rr = map.lake.r + 5 + R() * 6, x = map.lake.x + Math.cos(a) * rr, z = map.lake.z + Math.sin(a) * rr;
    if (clearOf(x, z, 7)) out.push({ id: R() < 0.6 ? 'willow' : 'poplar', x, z, y: groundY(x, z), rot: R() * TAU, h: 9 + R() * 3 });
  }
  // lone trees and small copses over the open land
  const lone = phone ? 70 : 120;
  for (let k = 0, n = 0; k < lone * 6 && n < lone; k++) {
    const x = (R() - 0.5) * (map.size - 30), z = map.burntZ + 10 + R() * (map.size / 2 - map.burntZ - 25);
    if (!clearOf(x, z, 10) || map.forests.some(f => dist(x, z, f.x, f.z) < f.r + 4) || map.marshes.some(m => dist(x, z, m.x, m.z) < m.r)) continue;
    n++;
    const copse = R() < 0.35 ? 2 + Math.floor(R() * 3) : 1, id = pick([['oak', 4], ['birch', 2], ['beech', 1], ['poplar', 1]]);
    for (let c = 0; c < copse; c++) { const cx = x + (c ? (R() - 0.5) * 9 : 0), cz = z + (c ? (R() - 0.5) * 9 : 0); if (clearOf(cx, cz, 10)) out.push({ id, x: cx, z: cz, y: groundY(cx, cz), rot: R() * TAU, h: h0 + R() * (h1 - h0) }); }
  }
  // the burnt north: dead snags and dead pines, in loose stands
  const H = map.size / 2, dead = phone ? 110 : 190;
  for (let k = 0, n = 0; k < dead * 5 && n < dead; k++) {
    const x = (R() - 0.5) * (map.size - 20), z = -H + 8 + R() * (map.burntZ + H - 4);
    if (!clearOf(x, z, 6)) continue;
    const clump = Math.sin(x * 0.045 + map.seed) * Math.cos(z * 0.05) > -0.1;
    if (!clump && R() < 0.7) continue;
    n++;
    out.push({ id: R() < 0.55 ? 'dead_snag' : 'dead_pine', x, z, y: groundY(x, z), rot: R() * TAU, h: 7.5 + R() * 5 });
  }
  return out;
}

// ================================================================== rocks, plants, ruins, lair camps
function propList(map, groundY, R, phone, inTown) {
  const out = [];
  const H = map.size / 2;
  const add = (kind, x, z, scale, b, extra = {}) => {
    if (Math.abs(x) > H - 2 || Math.abs(z) > H - 2) return;
    out.push({ kind, x, y: groundY(x, z) - 0.05, z, rot: R() * TAU, scale, look: Math.floor(R() * 3), b, ...extra });
  };
  const clear = (x, z) => !onRoad(map, x, z, 3) && !inTown(x, z, 6) && dist(x, z, map.lake.x, map.lake.z) > map.lake.r + 1.5;
  const k = phone ? 0.6 : 1;
  // hills: boulders and outcrops near the crests
  for (const h of map.hills) {
    const n = Math.round((6 + h.h) * k);
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, rr = h.r * Math.sqrt(R()) * 0.65, x = h.x + Math.cos(a) * rr, z = h.z + Math.sin(a) * rr;
      if (!clear(x, z)) continue;
      const kind = ['boulder', 'rock_cluster', 'cracked_boulder', 'slab', 'boulder'][i % 5];
      add(kind, x, z, 0.9 + R() * 0.9, h.h > 8 ? 'mountain_rock' : 'hills');
    }
    if (h.h > 7.5) add('standing_stone', h.x + 3, h.z - 2, 0.7, 'hills');
  }
  // the woods: mossy boulders and mushroom rings
  for (const f of map.forests) for (let i = 0; i < Math.round(5 * k); i++) {
    const a = R() * TAU, rr = f.r * (0.2 + R() * 0.8), x = f.x + Math.cos(a) * rr, z = f.z + Math.sin(a) * rr;
    if (clear(x, z)) add(i % 3 === 2 ? 'mushroom_ring' : 'mossy_boulder', x, z, i % 3 === 2 ? 1.2 : 0.9 + R() * 0.6, 'temperate_deciduous');
  }
  // the marsh: reeds, cattails, still pools
  for (const m of map.marshes) for (let i = 0; i < Math.round(26 * k); i++) {
    const a = R() * TAU, rr = m.r * Math.sqrt(R()), x = m.x + Math.cos(a) * rr, z = m.z + Math.sin(a) * rr;
    if (clear(x, z)) add(['reeds', 'cattails', 'reeds'][i % 3], x, z, 1.4 + R() * 0.8, 'swamp_wetland');
  }
  // the lake shore: reeds and river stones on the waterline
  for (let i = 0; i < Math.round(30 * k); i++) {
    const a = R() * TAU, rr = map.lake.r + 0.5 + R() * 3, x = map.lake.x + Math.cos(a) * rr, z = map.lake.z + Math.sin(a) * rr;
    if (!onRoad(map, x, z, 3)) add(i % 3 ? 'reeds' : 'river_stones', x, z, 1.3 + R() * 0.6, 'riparian');
  }
  // meadows: flower patches and field stones (desktop only; flowers are small and nothing walks into them)
  for (let i = 0; i < (phone ? 40 : 150); i++) {
    const x = (R() - 0.5) * (map.size - 40), z = map.burntZ + 20 + R() * (H - map.burntZ - 40);
    if (!clear(x, z) || map.forests.some(f => dist(x, z, f.x, f.z) < f.r) || map.marshes.some(m => dist(x, z, m.x, m.z) < m.r)) continue;
    add(i % 4 === 0 ? 'stone' : 'flower_patch', x, z, i % 4 === 0 ? 1.1 : 1.6, 'meadow');
  }
  // the burnt north: bones, skulls, ash, black rocks
  for (let i = 0; i < Math.round(70 * k); i++) {
    const x = (R() - 0.5) * (map.size - 30), z = -H + 10 + R() * (map.burntZ + H - 10);
    if (!clear(x, z)) continue;
    add(['bone_scatter', 'cracked_boulder', 'ash_patch', 'obsidian_shard', 'beast_skull', 'rock_cluster'][i % 6], x, z, 1 + R() * 0.7, 'ash_plain');
  }
  // lair camps: a little ruin or totem cluster per band kind
  const CAMP = {
    reavers: ['ruined_wall', 'cairn', 'broken_column'],
    goblins: ['rock_cluster', 'skull_totem', 'boulder'],
    orcs: ['skull_totem', 'beast_skull', 'basalt_columns'],
    dead: ['gravestone', 'ruined_arch', 'gravestone', 'broken_column'],
    wolves: ['beast_skull', 'rock_cluster', 'bone_scatter'],
  };
  for (const l of map.lairs) {
    const list = CAMP[l.kind] || ['ruined_pillar', 'rock_cluster'];
    list.forEach((kind, i) => {
      const a = (i / list.length) * TAU + R() * 0.6, rr = i ? 2.2 + R() * 1.4 : 0.4;
      const x = l.x + Math.cos(a) * rr, z = l.z + Math.sin(a) * rr;
      if (!inTown(x, z, 4)) add(kind, x, z, kind === 'ruined_wall' || kind === 'ruined_arch' || kind === 'basalt_columns' ? 0.45 : 0.75, 'meadow');
    });
  }
  // the dragon's lair (M2): a ring of black basalt, bones and a great skull on scorched ground
  if (map.dragonLair) {
    const L = map.dragonLair;
    add('ash_patch', L.x, L.z, 3.2, 'ash_plain'); add('beast_skull', L.x, L.z, 2.2, 'ash_plain');
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, rr = 6 + (i % 3); add(['basalt_columns', 'obsidian_shard', 'bone_scatter'][i % 3], L.x + Math.cos(a) * rr, L.z + Math.sin(a) * rr, i % 3 === 0 ? 0.8 : 1.2, 'ash_plain'); }
  }
  return out;
}

// ================================================================== a town: House Kit, once, shrunk to the map
function buildTown(hk, t, map, groundY, phone) {
  const s = OW_LOOK.town.scale;
  // the main street lines up with the first road out of town
  const rd = map.roads.find(r => r.a === t.id || r.b === t.id);
  let yaw = 0;
  if (rd) { const p = rd.a === t.id ? rd.pts[1] : rd.pts[1]; const dx = p[0] - t.x, dz = p[1] - t.z; yaw = Math.atan2(-dz, dx); }
  const culture = t.kind === 'town' ? (t.faction === 'brightwater' || t.faction === 'calder' ? 'stone-town' : 'market-town') : 'timber-village';
  const seed = Math.abs(Math.round(t.x * 13 + t.z * 7)) + map.seed;
  const groundAt = (x, z) => groundY(t.x + x * s, t.z + z * s) / s;
  const spec = { margin: 5, size: OW_LOOK.town.size[t.kind] || 0.5, density: t.kind === 'town' ? 0.62 : 0.55, seed, culture, market: t.kind === 'town', yaw, quality: phone ? 'low' : 'medium' };
  let res;
  try { res = hk.town(t.kind === 'town' ? { ...spec, walls: [{ style: 'town' }] } : spec, { groundAt, shadows: !phone }); }
  catch { res = hk.town(spec, { groundAt, shadows: !phone }); }
  res.group.scale.setScalar(s);
  res.group.position.set(t.x, 0, t.z);
  res.group.name = 'town ' + t.id;
  // the label sits over the tallest roof
  const y = groundY(t.x, t.z);
  return { town: t, res, group: res.group, y, top: y + (t.kind === 'town' ? 5 : 3.6) };
}

// ================================================================== roads
function roadsGeometry(map, groundY) {
  const pos = [], uv = [], idx = [];
  const w = OW_LOOK.road.width / 2, step = OW_LOOK.road.step;
  const townOf = id => map.towns.find(t => t.id === id);
  for (const rd of map.roads) {
    const [a, m, b] = rd.pts;
    // a quadratic curve that passes through the middle point
    const c = [2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2];
    const at = t => [(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
    const len = dist(a[0], a[1], m[0], m[1]) + dist(m[0], m[1], b[0], b[1]);
    const n = Math.max(4, Math.ceil(len / step));
    const ta = townOf(rd.a), tb = townOf(rd.b);
    let along = 0, prev = null, row = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = at(t), q = at(Math.min(1, t + 0.5 / n)), o = at(Math.max(0, t - 0.5 / n));
      if (prev) along += dist(p[0], p[1], prev[0], prev[1]);
      prev = p;
      // inside a town its own streets take over
      if ((ta && dist(p[0], p[1], ta.x, ta.z) < ta.r * 0.5) || (tb && dist(p[0], p[1], tb.x, tb.z) < tb.r * 0.5)) { row = 0; continue; }
      let dx = q[0] - o[0], dz = q[1] - o[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const nx = -dz, nz = dx, base = pos.length / 3;
      for (const s of [-1, -0.5, 0, 0.5, 1]) {
        const x = p[0] + nx * w * s, z = p[1] + nz * w * s;
        pos.push(x, groundY(x, z) + 0.1, z); uv.push(along / 3.2, (s + 1) / 2);
      }
      if (row > 0) for (let k = 0; k < 4; k++) { const a0 = base - 5 + k, b0 = base + k; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
      row++;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ================================================================== the board's sides
function boardSides(groundY, H, depth, mat, own) {
  const pos = [], uv = [], idx = [];
  const step = 4, edges = [
    (t) => [-H + t, -H], (t) => [H, -H + t], (t) => [H - t, H], (t) => [-H, H - t],
  ];
  let u = 0;
  for (const e of edges) {
    const n = Math.round((2 * H) / step);
    for (let i = 0; i <= n; i++) {
      const [x, z] = e(i * step), top = groundY(x, z), base = pos.length / 3;
      pos.push(x, top, z, x, -depth, z); uv.push(u / 30, 1, u / 30, 0); u += i < n ? step : 0;
      if (i > 0) idx.push(base - 2, base - 1, base, base, base - 1, base + 1);
    }
  }
  const g = own(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.name = 'board sides';
  mat.side = THREE.DoubleSide;
  return m;
}

// ================================================================== painted pictures (canvas)
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function speckle(g, x, y, w, h, n, colors, size, R) { for (let i = 0; i < n; i++) { g.fillStyle = colors[Math.floor(R() * colors.length)]; const s = size * (0.5 + R()); g.fillRect(x + R() * w, y + R() * h, s, s); } }
function woodTexture(size, light, dark) {
  const c = canvas(size, size), g = c.getContext('2d'), R = rng(5);
  g.fillStyle = light; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i++) {
    const y = R() * size, a = 0.08 + R() * 0.18;
    g.strokeStyle = `rgba(0,0,0,${a})`; g.lineWidth = 1 + R() * 3;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= size; x += 16) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3);
    g.stroke();
  }
  g.globalAlpha = 0.25; g.fillStyle = dark;
  for (let i = 0; i < 6; i++) g.fillRect(0, (i / 6) * size, size, 2);
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function earthTexture() {
  const c = canvas(256, 128), g = c.getContext('2d'), R = rng(9);
  const bands = [['#6b8f45', 0, 0.07], ['#4c3a26', 0.07, 0.35], ['#6a5236', 0.35, 0.6], ['#7d6a52', 0.6, 0.8], ['#5a4a3a', 0.8, 1]];
  for (const [col, a, b] of bands) { g.fillStyle = col; g.fillRect(0, a * 128, 256, (b - a) * 128 + 1); }
  speckle(g, 0, 8, 256, 120, 700, ['#3a2c1e', '#8a765c', '#9b8a6e', '#2e241a'], 2.2, R);
  for (let i = 0; i < 14; i++) { g.fillStyle = '#8b8378'; g.beginPath(); g.ellipse(R() * 256, 50 + R() * 70, 4 + R() * 6, 3 + R() * 3, 0, 0, TAU); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
function roadEdgeTexture() {
  const c = canvas(4, 64), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#000'); gr.addColorStop(0.2, '#bbb'); gr.addColorStop(0.35, '#fff'); gr.addColorStop(0.65, '#fff'); gr.addColorStop(0.8, '#bbb'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t;
}

// ================================================================== the pieces (tokens)
// One painted picture per look (512 × 256): the base's top disc, its rim, the flag, wood, cloth. A piece's body (base, pole,
// little figures) is ONE mesh; its flag a second (it waves); every shadow blob is one instanced draw, every chase ring another.
const REG = { disc: [0, 0, 0.5, 1], rim: [0.5, 0.5, 0.75, 1], flag: [0.75, 0.5, 1, 1], wood: [0.5, 0, 0.75, 0.5], cloth: [0.75, 0, 1, 0.5] };
const EMBLEM = { player: 'crown', reavers: 'axes', goblins: 'tri', orcs: 'tusks', dead: 'skull', wolves: 'paw' };
function regionUV(geo, r, inset = 0.012) {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + inset + uv.getX(i) * (r[2] - r[0] - 2 * inset), r[1] + inset + uv.getY(i) * (r[3] - r[1] - 2 * inset));
  return geo;
}
function pieceTexture(color, rim, emblem) {
  const c = canvas(512, 256), g = c.getContext('2d'), R = rng(3);
  const col = new THREE.Color(color), dark = '#' + col.clone().multiplyScalar(0.55).getHexString(), lite = '#' + col.clone().lerp(new THREE.Color('#ffffff'), 0.3).getHexString();
  // disc (x 0-256): painted ground with a rim ring
  g.fillStyle = rim; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#5f7f3a'; g.beginPath(); g.arc(128, 128, 112, 0, TAU); g.fill();
  speckle(g, 30, 30, 196, 196, 500, ['#4d6b2e', '#7a9a4a', '#6b5a3a', '#86a85a'], 3, R);
  g.lineWidth = 10; g.strokeStyle = rim; g.beginPath(); g.arc(128, 128, 116, 0, TAU); g.stroke();
  g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(128, 128, 110, 0, TAU); g.stroke();
  // rim (x 256-384, y 0-128): the base's painted side
  g.fillStyle = rim; g.fillRect(256, 0, 128, 128);
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(256, 18, 128, 10);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(256, 100, 128, 28);
  // wood (x 256-384, y 128-256)
  g.fillStyle = '#7a5434'; g.fillRect(256, 128, 128, 128);
  for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(40,22,10,${0.15 + R() * 0.2})`; g.fillRect(256 + R() * 128, 128, 1 + R() * 2, 128); }
  // cloth (x 384-512, y 128-256): tunic in the colour, a belt and a lighter collar
  g.fillStyle = color; g.fillRect(384, 128, 128, 128);
  for (let i = 0; i < 400; i++) { g.fillStyle = R() < 0.5 ? dark : lite; g.globalAlpha = 0.18; g.fillRect(384 + R() * 128, 128 + R() * 128, 2, 2); }
  g.globalAlpha = 1;
  g.fillStyle = '#3b2616'; g.fillRect(384, 196, 128, 8);
  g.fillStyle = '#e8cfa6'; g.fillRect(384, 128, 128, 14);
  // flag (x 384-512, y 0-128)
  g.fillStyle = color; g.fillRect(384, 0, 128, 128);
  g.fillStyle = dark; g.fillRect(384, 0, 128, 8); g.fillRect(384, 120, 128, 8); g.fillRect(504, 0, 8, 128);
  g.strokeStyle = rim; g.lineWidth = 3; g.strokeRect(390, 10, 112, 108);
  paintEmblem(g, emblem, 448, 64, rim);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function paintEmblem(g, kind, x, y, col) {
  g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 7; g.lineCap = 'round';
  g.save(); g.translate(x, y);
  if (kind === 'crown') { g.beginPath(); g.moveTo(-30, 22); g.lineTo(-30, -14); g.lineTo(-15, 4); g.lineTo(0, -24); g.lineTo(15, 4); g.lineTo(30, -14); g.lineTo(30, 22); g.closePath(); g.fill(); }
  else if (kind === 'axes') { g.beginPath(); g.moveTo(-26, -26); g.lineTo(26, 26); g.moveTo(26, -26); g.lineTo(-26, 26); g.stroke(); g.beginPath(); g.arc(-22, -22, 11, 0, TAU); g.arc(22, -22, 11, 0, TAU); g.fill(); }
  else if (kind === 'tri') { g.beginPath(); g.moveTo(0, -28); g.lineTo(28, 24); g.lineTo(-28, 24); g.closePath(); g.fill(); }
  else if (kind === 'tusks') { g.beginPath(); g.arc(-12, 0, 22, Math.PI * 0.2, Math.PI * 1.1); g.stroke(); g.beginPath(); g.arc(12, 0, 22, -Math.PI * 0.1, Math.PI * 0.8); g.stroke(); }
  else if (kind === 'skull') { g.beginPath(); g.arc(0, -6, 22, 0, TAU); g.fill(); g.fillRect(-12, 10, 24, 16); g.fillStyle = 'rgba(0,0,0,0.75)'; g.beginPath(); g.arc(-8, -6, 6, 0, TAU); g.arc(8, -6, 6, 0, TAU); g.fill(); }
  else if (kind === 'paw') { g.beginPath(); g.ellipse(0, 10, 15, 12, 0, 0, TAU); g.fill(); for (const [px, py] of [[-20, -10], [-7, -22], [7, -22], [20, -10]]) { g.beginPath(); g.arc(px, py, 7, 0, TAU); g.fill(); } }
  else { g.beginPath(); g.moveTo(0, -26); g.lineTo(24, 0); g.lineTo(0, 26); g.lineTo(-24, 0); g.closePath(); g.fill(); }
  g.restore();
}
function blobTexture() {
  const c = canvas(64, 64), g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(0,0,0,0.6)'); r.addColorStop(0.6, 'rgba(0,0,0,0.3)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function ringTexture() {
  const c = canvas(128, 128), g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 12; g.beginPath(); g.arc(64, 64, 50, 0, TAU); g.stroke();
  g.setLineDash([14, 10]); g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 36, 0, TAU); g.stroke();
  return new THREE.CanvasTexture(c);
}

function bodyGeometry(figures, big) {
  const parts = [];
  const r = big ? 0.95 : 0.8;
  const side = new THREE.CylinderGeometry(r, r * 1.05, 0.24, 36, 1, true); side.translate(0, 0.12, 0); parts.push(regionUV(side, REG.rim));
  const top = new THREE.CircleGeometry(r, 36).rotateX(-Math.PI / 2); top.translate(0, 0.24, 0); parts.push(regionUV(top, REG.disc, 0.004));
  const pole = new THREE.CylinderGeometry(0.05, 0.06, 2.3, 8); pole.translate(-0.05, 0.24 + 1.15, 0); parts.push(regionUV(pole, REG.wood));
  const knob = new THREE.SphereGeometry(0.1, 10, 6); knob.translate(-0.05, 0.24 + 2.33, 0); parts.push(regionUV(knob, REG.wood));
  // the little figures: painted pawns round the pole
  const prof = [[0, 0], [0.15, 0], [0.15, 0.05], [0.09, 0.1], [0.12, 0.36], [0.07, 0.44], [0.1, 0.5], [0.1, 0.6], [0.06, 0.66], [0, 0.68]].map(([x, y]) => new THREE.Vector2(x, y));
  const spots = [[0.35, 0.3], [-0.4, 0.25], [0.15, -0.42], [-0.3, -0.35], [0.5, -0.1]];
  for (let i = 0; i < figures; i++) {
    const p = new THREE.LatheGeometry(prof, 10);
    p.scale(big && i === 0 ? 1.25 : 1, big && i === 0 ? 1.25 : 1, big && i === 0 ? 1.25 : 1);
    p.translate(spots[i][0] * r / 0.8, 0.24, spots[i][1] * r / 0.8);
    parts.push(regionUV(p, REG.cloth));
  }
  const g = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  g.computeBoundingSphere();
  return g;
}
function flagGeometry() {
  const g = new THREE.PlaneGeometry(1.35, 0.85, 8, 2);
  g.translate(0.675, -0.12, 0);
  regionUV(g, REG.flag, 0.004);
  g.userData.base = g.getAttribute('position').array.slice();
  return g;
}

function createPieces(scene, own, phone) {
  const group = new THREE.Group(); group.name = 'pieces'; scene.add(group);
  const looks = new Map();
  const lookOf = (color, rim, emblem) => {
    const k = color + rim + emblem;
    if (!looks.has(k)) {
      const tex = own(pieceTexture(color, rim, emblem));
      looks.set(k, own(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.04, side: THREE.DoubleSide })));
    }
    return looks.get(k);
  };
  const bodies = new Map();
  const bodyOf = (n, big) => { const k = n + (big ? 'b' : ''); if (!bodies.has(k)) bodies.set(k, own(bodyGeometry(n, big))); return bodies.get(k); };
  // shadows and chase rings: one instanced draw each
  const MAX = 96;
  const blobMat = own(new THREE.MeshBasicMaterial({ map: own(blobTexture()), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  const blobs = new THREE.InstancedMesh(own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), blobMat, MAX); blobs.renderOrder = 2; blobs.frustumCulled = false;
  const ringTex = own(ringTexture());
  const ringMat = own(new THREE.MeshBasicMaterial({ map: ringTex, color: '#e0262b', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
  const rings = new THREE.InstancedMesh(own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), ringMat, MAX); rings.renderOrder = 3; rings.frustumCulled = false;
  const markMat = own(new THREE.MeshBasicMaterial({ map: ringTex, color: '#fff2c4', transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
  const mark = new THREE.Mesh(own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), markMat); mark.renderOrder = 4; mark.visible = false;
  group.add(blobs, rings, mark);
  const flagGeos = [];
  let scale = 1, markT = 9;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();

  function makePiece(kind, color, rim, count, player) {
    const n = player ? 3 : Math.max(1, Math.min(5, Math.round((count || 10) / 10)));
    const mat = lookOf(color, rim, EMBLEM[player ? 'player' : kind] || 'diamond');
    const root = new THREE.Group();
    const body = new THREE.Mesh(bodyOf(n, player), mat); body.castShadow = !phone;
    const fg = flagGeometry(); own(fg); flagGeos.push(fg);
    const flag = new THREE.Mesh(fg, mat); flag.position.set(-0.05, 0.24 + 1.95, 0); flag.castShadow = !phone;
    root.add(body, flag); group.add(root);
    return { root, body, flag, fg, n, look: mat, x: 0, z: 0, y: 0, tx: 0, tz: 0, yaw: Math.PI, moving: false, phase: Math.random() * TAU, first: true, player, count };
  }
  const player = makePiece('player', OW_LOOK.player.color, OW_LOOK.player.rim, 30, true);
  player.root.visible = false;
  const bands = new Map();
  let playerOn = false;

  function steerPiece(p, x, z, moving, dt) {
    if (p.first) { p.x = x; p.z = z; p.first = false; }
    const k = 1 - Math.exp(-OW_LOOK.tokenEase * dt), dx = x - p.x, dz = z - p.z;
    if (Math.hypot(dx, dz) > 25) { p.x = x; p.z = z; } else { p.x += dx * k; p.z += dz * k; }
    const sp = Math.hypot(dx, dz);
    p.moving = moving ?? sp > 0.05;
    // the flag streams out behind the way it rides
    // the flag trails left or right (never edge-on to the camera), leaning a little with north / south riding
    if (sp > 0.02) { if (Math.abs(dx) > sp * 0.25) p.side = dx > 0 ? Math.PI : 0; const want = (p.side ?? Math.PI) + (p.side === 0 ? -1 : 1) * Math.max(-0.5, Math.min(0.5, dz / sp * 0.5)); let d = want - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); p.yaw += d * Math.min(1, dt * 6); }
  }
  function pose(p, t, groundY) {
    p.y = groundY(p.x, p.z);
    const bob = p.moving ? Math.abs(Math.sin(t * 9 + p.phase)) * 0.14 : 0;
    p.root.position.set(p.x, p.y + bob, p.z);
    p.root.rotation.set(p.moving ? Math.sin(t * 9 + p.phase) * 0.05 : 0, p.yaw, 0);
    p.root.scale.setScalar(scale * (p.player ? 1.1 : 1));
    // the flag: a travelling wave, stronger while riding
    const a = p.fg.getAttribute('position'), b = p.fg.userData.base, amp = p.moving ? 0.11 : 0.05, sp = p.moving ? 9 : 4;
    for (let i = 0; i < a.count; i++) { const x = b[i * 3]; a.setZ(i, Math.sin(t * sp - x * 5 + p.phase) * amp * x); }
    a.needsUpdate = true; p.fg.computeVertexNormals();
  }
  return {
    warm() { const w = makePiece('reavers', '#b8862f', '#3b2616', 30, false); w.root.position.set(0, 0, 0); player.root.visible = true; this._w = w; },
    unwarm() { if (this._w) { group.remove(this._w.root); this._w = null; } player.root.visible = playerOn; },
    setPlayer(st, dt) { playerOn = true; player.root.visible = true; steerPiece(player, st.x, st.z, st.moving, dt); },
    playerDrawn: () => player,
    setParties(list, dt) {
      const seen = new Set();
      for (const q of list) {
        seen.add(q.id);
        let p = bands.get(q.id);
        const n = Math.max(1, Math.min(5, Math.round((q.count || 10) / 10)));
        const color = q.color || '#888888';
        if (p && (p.n !== n || p.color !== color)) { group.remove(p.root); bands.delete(q.id); p = null; }
        if (!p) { p = makePiece(q.kind, color, '#3b2616', q.count, false); p.color = color; p.id = q.id; bands.set(q.id, p); }
        p.label = q.label; p.mode = q.mode; p.kind = q.kind;
        steerPiece(p, q.x, q.z, q.moving, dt);
      }
      for (const [id, p] of bands) if (!seen.has(id)) { group.remove(p.root); bands.delete(id); }
    },
    setScale(s) { scale = s; },
    scale: () => scale,
    tick(dt, t, groundY) {
      let nb = 0, nr = 0;
      const put = (mesh, i, p, size) => { Q.identity(); S.set(size, 1, size); P.set(p.x, p.y + 0.03, p.z); M.compose(P, Q, S); mesh.setMatrixAt(i, M); };
      if (playerOn) { pose(player, t, groundY); put(blobs, nb++, player, 2.6 * scale); }
      for (const p of bands.values()) {
        pose(p, t, groundY);
        put(blobs, nb++, p, 2.3 * scale);
        if (p.mode === 'chase' && nr < MAX) { const pulse = 1 + 0.08 * Math.sin(t * 6); put(rings, nr++, p, 3.4 * scale * pulse); }
      }
      blobs.count = Math.min(MAX, nb); rings.count = nr;
      blobs.instanceMatrix.needsUpdate = true; rings.instanceMatrix.needsUpdate = true;
      // the tap marker: a ring that opens and fades
      if (mark.visible) {
        markT += dt;
        const f = Math.min(1, markT / 0.8);
        mark.scale.setScalar((1.5 + 3 * f) * Math.max(1, scale * 0.8));
        markMat.opacity = 0.95 * (1 - f);
        if (f >= 1) mark.visible = false;
      }
    },
    marker(x, z, y) { mark.position.set(x, y + 0.08, z); markT = 0; mark.visible = true; markMat.opacity = 0.95; },
    drawn() {
      const out = [];
      if (playerOn) out.push({ id: 'player', player: true, x: player.x, y: player.y, z: player.z });
      for (const p of bands.values()) out.push({ id: p.id, x: p.x, y: p.y, z: p.z, label: p.label, mode: p.mode, color: p.color });
      return out;
    },
    dispose() { group.removeFromParent(); },
  };
}
