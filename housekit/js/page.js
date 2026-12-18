// House Kit review page. Every house here goes through the same two steps as Oathwild's towns: describeHouse()
// (js/describe.js, pure) → kit.addParts() (js/build.js, three.js, one atlas material).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { el } from '../../shared/ui.js';
import { fmt } from '../../shared/format.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { loadHouseKit } from './build.js';
import { describeHouse, describeFence, describeProp, houseFromKnobs, familyCells, rng, propKinds } from './describe.js';
import { createHouseKit } from './housekit.js';
import { wallsTab } from './page-walls.js';
import { cityTab } from './page-city.js';
import { stoneIds } from './stones.js';
import { tradesTab } from './page-trades.js';
import { settleTab } from './page-settle.js';
import { frontierTab } from './page-frontier.js';
import { lateTab } from './page-late.js';
import { gridGateLeaf } from './castle.js';
import { bridgesTab } from './page-bridges.js';
import { adoptStage } from '../../shared/tool-stage.js';
import { setNight } from './build.js';
import { LIGHTS, LIGHT_IDS } from './light.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const DECO_NAMES = {
  windowBox: 'Window boxes', shutters: 'Painted shutters', corners: 'Corner beams', floorBeams: 'Floor beams', gableBraces: 'Gable beams',
  ivy: 'Ivy', doorLantern: 'Door lantern', rainBarrel: 'Rain barrel', woodpile: 'Woodpile', dormer: 'Dormers', balcony: 'Balcony',
  porch: 'Porch', canopy: 'Door canopy', finials: 'Finials', chimneyPots: 'Chimney pots', doorFrame: 'Door frame',
  bargeboards: 'Bargeboards', hipRoof: 'Hipped roof', gablet: 'Gablet', vane: 'Weather vane', doorPots: 'Door pots', lintels: 'Stone lintels',
  nets: 'Fishing net', oars: 'Oars',
};
const PROP_NAMES = { lobsterpots: 'Lobster pots', netrack: 'Net rack', fishrack: 'Fish rack', signpost: 'Signpost', 'stall-green': 'Green stall', rope: 'Rope coil', marketstall: 'Market stall', marketcross: 'Market cross', yardgate: 'Garden gate' };
const MODES = ['one', 'gallery', 'street', 'village', 'market', 'city', 'bridge', 'bridges', 'walls', 'trades', 'settle', 'frontier', 'late', 'pieces'];
const KIND_NAMES = { house: 'House', cottage: 'Cottage', longhouse: 'Long house', workshop: 'Workshop', inn: 'Inn', tower: 'Watch tower', smithy: 'Smithy', chapel: 'Chapel', mill: 'Water mill', stable: 'Stable', shed: 'Farm shed', haystore: 'Hay store',
  butcher: 'Butcher', tannery: 'Tannery', carpenter: "Carpenter's shop", cooper: 'Cooperage', pottery: 'Pottery', weaver: "Weaver's house", bakery: 'Bakery', brewery: 'Brewery', byre: 'Cattle byre' };
/** The Building chips: a plain house, the one-storey types (styles.json types — size, style and colours stay yours), the landmarks. */
const isType = k => !!kit?.S.types?.[k];

const state = {
  mode: MODES.includes(Q.get('mode')) ? Q.get('mode') : 'one',
  light: LIGHT_IDS.includes(Q.get('light')) ? Q.get('light') : (() => { try { const v = localStorage.getItem('housekit.light'); return LIGHT_IDS.includes(v) ? v : 'day'; } catch { return 'day'; } })(),
  kind: 'house', style: 'timber', wc: 3, dc: 2, storeys: 2, roofKind: 'clay', roofShape: Q.get('roofshape') || '', plaster: 0, slope: 0.15, seed: 4127,
  trade: '', jetty: true, chimney: true, quality: ['low', 'medium', 'high'].includes(Q.get('quality')) ? Q.get('quality') : 'medium',
  game: Q.get('house') || '', force: {}, mseed: 1,
  hculture: '', hstone: Q.get('stone') || '', culture: Q.get('culture') || 'timber-village', vseed: +(Q.get('seed') || 1),
  mcentre: Q.get('centre') || 'cross', msurface: Q.get('paving') || 'flagstone',
  bkind: Q.get('kind') === 'wood' ? 'wood' : 'stone', blen: 18, bwid: Q.get('kind') === 'wood' ? 3.2 : 4.2, bhump: Q.get('kind') === 'wood' ? 0.4 : 1, bspans: 2, brails: true,
};
let hk = null;                                         // the public entry point (createHouseKit) for Village + Bridge
// the Trades & farm tab (js/page-trades.js, 2026-11-30)
const trades = tradesTab({ state, $, el, fmt, hk: () => hk, get content() { return content; }, camera: () => camera, controls: () => controls, styles: () => kit.S, groundMesh, frame, showDesc, statRows, addBuilt, syncPanel, rebuild,
  label: (text, [x, y, z], cls) => label(text, new THREE.Vector3(x, y, z), cls), v3: (x, y, z) => new THREE.Vector3(x, y, z), stageWidth: () => stage.clientWidth });
// the Settlements tab (js/page-settle.js, 2026-12-01)
const settle = settleTab({ state, $, el, fmt, hk: () => hk, get content() { return content; }, camera: () => camera, controls: () => controls, styles: () => kit.S, groundMesh, frame, showDesc, statRows, addBuilt, syncPanel, rebuild,
  label: (text, [x, y, z], cls) => label(text, new THREE.Vector3(x, y, z), cls), v3: (x, y, z) => new THREE.Vector3(x, y, z) });
// the Frontier tab (js/page-frontier.js, H9 2026-12-12): the frontier town by tier, one building by stage, every building
const frontier = frontierTab({ state, $, el, fmt, hk: () => hk, get content() { return content; }, camera: () => camera, controls: () => controls, styles: () => kit.S, groundMesh, frame, showDesc, statRows, addBuilt, syncPanel, rebuild, url: () => writeUrl(),
  label: (text, [x, y, z], cls) => label(text, new THREE.Vector3(x, y, z), cls), v3: (x, y, z) => new THREE.Vector3(x, y, z) });
// the Late ages tab (js/page-late.js, Crownmarch R9 2026-12-18): late-age landmarks, tower tops, wall tiers 1-5
const late = lateTab({ state, $, el, fmt, hk: () => hk, get content() { return content; }, camera: () => camera, controls: () => controls, styles: () => kit.S, groundMesh, frame, showDesc, statRows, addBuilt, syncPanel, rebuild, url: () => writeUrl(),
  label: (text, [x, y, z], cls) => label(text, new THREE.Vector3(x, y, z), cls), v3: (x, y, z) => new THREE.Vector3(x, y, z),
  leafMesh: (style, w, h) => { const sink = kit.sink(); kit.addParts(sink, gridGateLeaf(style, w, h)); const m = new THREE.Mesh(sink.geometry(), kit.material); m.castShadow = m.receiveShadow = true; return m; } });
// the Walls & castles tab (js/page-walls.js): it gets this page's stage helpers
const city = cityTab({ state, $, el, fmt, hk: () => hk, get content() { return content; }, camera: () => camera, controls: () => controls, scene: () => scene, groundMesh, frame, phoneBack, showDesc, statRows, addBuilt, rebuild });
// the Bridges gallery tab (js/page-bridges.js, 2026-12-08): every bridge kind side by side at one span
const bridges = bridgesTab({ state, $, el, fmt, kit: () => kit, get content() { return content; }, camera: () => camera, controls: () => controls, groundMesh, frame, phoneBack, showDesc, statRows, rebuild, chips: (...a) => chips(...a), url: () => writeUrl(),
  water: (...a) => water(...a), label: (text, [x, y, z], cls) => label(text, new THREE.Vector3(x, y, z), cls), built: (tris, parts) => { built.tris += tris; built.parts += parts; } });
const walls = wallsTab({ state, $, el, fmt, hk: () => hk, get content() { return content; }, camera: () => camera, controls: () => controls, scene: () => scene, styles: () => kit.S, groundMesh, frame, phoneBack, showDesc, statRows, addBuilt, syncPanel, rebuild });

// ---------------------------------------------------------------- three.js stage
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
stage.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#bcd3e2');
scene.fog = new THREE.Fog('#bcd3e2', 120, 320);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 800);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.49;
const hemi = new THREE.HemisphereLight('#e8f0ff', '#6a5a40', 1.15); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d6', 2.1);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const content = new THREE.Group(); scene.add(content);
// T3: the shared stage — a sky dome fading to the haze at the horizon, soft environment light, Reset view, the stats in a
// small pill, Picture quality and Full screen in ☰
// (tone: false — the painted atlas was tuned without tone mapping, as before)
const toolStage = adoptStage({ THREE, renderer, scene, camera, controls, el: $('hud').parentElement, stats: $('hud'), tone: false });

function grassTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#7d9a52'; x.fillRect(0, 0, 256, 256);
  const r = rng(7);
  // T3: softer grass (it read as noisy pixels): gentle patches, then fine blades, in a narrow band of greens
  // T5: drawn wrapped (each blob also across the edges it crosses), so the tile is seamless — the ground now runs to the
  // horizon and a seam showed as a grid there
  for (let i = 0; i < 260; i++) { x.fillStyle = `hsla(${80 + r() * 18}, ${30 + r() * 12}%, ${27 + r() * 12}%, 0.4)`; const cx = r() * 256, cy = r() * 256, rad = 8 + r() * 22; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { if (Math.abs(cx + ox - 128) > 128 + rad || Math.abs(cy + oy - 128) > 128 + rad) continue; x.beginPath(); x.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2); x.fill(); } }
  for (let i = 0; i < 2600; i++) { x.fillStyle = `hsla(${76 + r() * 24}, ${32 + r() * 14}%, ${25 + r() * 15}%, 0.6)`; const bx = r() * 256, by = r() * 256, bh = 2 + r() * 3; x.fillRect(bx, by, 1, bh); if (by + bh > 256) x.fillRect(bx, by - 256, 1, bh); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const grassMat = new THREE.MeshLambertMaterial({ map: grassTexture() });
/** A ground patch whose height follows f(x, z). */
function groundMesh(x0, z0, x1, z1, f, step = 2) {
  const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const P = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < P.count; i++) { P.setY(i, f(P.getX(i), P.getZ(i))); uv.setXY(i, P.getX(i) / 6, P.getZ(i) / 6); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, grassMat); m.receiveShadow = true;
  // T5: the ground no longer stops at the patch's edge — an apron runs from the edge (its exact heights, so no seam or
  // step) out under the haze, easing to the edges' usual height. It lies only OUTSIDE the patch, so it can never poke
  // through a brook, a moat or a hill inside it. Same material (a tab that recolours the ground recolours it too).
  const apron = new THREE.Mesh(apronGeometry(x0, z0, x1, z1, f, step), grassMat); apron.receiveShadow = true; apron.name = 'ground-apron';
  m.add(apron);
  let mat = grassMat;
  Object.defineProperty(m, 'material', { get: () => mat, set: v => { mat = v; apron.material = v; }, configurable: true });
  return m;
}
/** the ring of ground round a patch: the patch's edge, a band easing to the edges' median height, then far out */
function apronGeometry(x0, z0, x1, z1, f, step = 2) {
  const span = Math.max(x1 - x0, z1 - z0);
  const edge = [];   // round the rectangle, every ~step metres
  const n = (a, b) => Math.max(2, Math.ceil(Math.abs(b - a) / Math.max(step, 1.5)));
  for (let i = 0, k = n(x0, x1); i < k; i++) edge.push([x0 + (x1 - x0) * i / k, z0]);
  for (let i = 0, k = n(z0, z1); i < k; i++) edge.push([x1, z0 + (z1 - z0) * i / k]);
  for (let i = 0, k = n(x0, x1); i < k; i++) edge.push([x1 - (x1 - x0) * i / k, z1]);
  for (let i = 0, k = n(z0, z1); i < k; i++) edge.push([x0, z1 - (z1 - z0) * i / k]);
  const hs = edge.map(([x, z]) => f(x, z)).sort((a, b) => a - b), mid = hs[Math.floor(hs.length / 2)];
  const rings = [[0, 0], [Math.max(8, span * 0.12), 0.75], [Math.max(30, span * 0.5), 1], [Math.max(500, span * 4), 1]];   // [metres out, how far to the median height]
  const pos = [], uv = [], idx = [];
  for (const [out, t] of rings) for (const [x, z] of edge) {
    // push out square-ish: along the side's outward normal (corners diagonally), so the band keeps its width
    const nx = x <= x0 + 1e-6 ? -1 : x >= x1 - 1e-6 ? 1 : 0, nz = z <= z0 + 1e-6 ? -1 : z >= z1 - 1e-6 ? 1 : 0;
    const px = x + nx * out, pz = z + nz * out, y = f(x, z) * (1 - t) + mid * t;
    pos.push(px, y, pz); uv.push(px / 6, pz / 6);
  }
  const E = edge.length;
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < E; i++) {
    const a = r * E + i, b = r * E + (i + 1) % E, c = (r + 1) * E + i, d = (r + 1) * E + (i + 1) % E;
    idx.push(a, b, c, b, d, c);   // faces up
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

// ---------------------------------------------------------------- the kit (one per quality: Low uses the small atlas)
const kits = {};
const kitFor = q => kits[q] || (kits[q] = loadHouseKit({ quality: q }));
let kit = null, snapshots = [];

// ---------------------------------------------------------------- labels drawn over the 3D view (never browser tooltips)
const labels = [];
function label(text, pos, cls = '') { const d = el('div', { class: 'hk-label ' + cls, text }); $('labels').append(d); labels.push({ d, pos: pos.clone() }); }
const _v = new THREE.Vector3();
function placeLabels() {
  const w = stage.clientWidth, h = stage.clientHeight;
  for (const L of labels) {
    _v.copy(L.pos).project(camera);
    const vis = _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1;
    L.d.style.display = vis ? '' : 'none';
    if (vis) L.d.style.left = ((_v.x + 1) / 2 * w) + 'px', L.d.style.top = ((1 - _v.y) / 2 * h) + 'px';
  }
}

// ---------------------------------------------------------------- building content
let built = { houses: 0, parts: 0, tris: 0 };
function clear() {
  for (const o of [...content.children]) { content.remove(o); o.traverse(m => { if (m.isMesh && m.geometry) m.geometry.dispose(); }); }
  for (const L of labels) L.d.remove(); labels.length = 0;
  built = { houses: 0, parts: 0, tris: 0 };
}
function meshOf(sink) { const m = new THREE.Mesh(sink.geometry(), kit.material); m.castShadow = m.receiveShadow = true; built.tris += sink.n; return m; }
function houseInto(sink, h, ctx) {
  const d = describeHouse(h, kit.S, { quality: state.quality, ...ctx });
  kit.addParts(sink, d.parts, { at: h.at, facing: h.facing, y0: h.floorY });
  built.houses++; built.parts += d.parts.length;
  return d;
}
// ---------------------------------------------------------------- T5: Day / Dusk / Night (js/light.js): sky, sun, fill and
// the kit's own lit windows (its night uniform); kept in the address (?light=dusk) and on this device
const sunAt = { r: 20, c: new THREE.Vector3() };
function applyLight() {
  const L = LIGHTS[state.light] || LIGHTS.day;
  scene.background.set(L.sky); scene.fog.color.set(L.sky);
  hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2];
  sun.color.set(L.sun[0]); sun.intensity = L.sun[1];
  const [ox, oy, oz] = L.sunDir, r = sunAt.r, c = sunAt.c;
  sun.position.set(c.x + r * ox, c.y + r * oy, c.z + r * oz); sun.target.position.copy(c);
  for (const m of new Set([kit?.material, hk?.material].filter(Boolean))) if (m.userData?.hk) setNight(m, L.night, L.hour);
  for (const b of document.querySelectorAll('#light [data-v]')) { const on = b.dataset.v === state.light; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
}
function frame(radius, centre = new THREE.Vector3(), keep = false) {
  sunAt.r = radius; sunAt.c.copy(centre);
  const D = (LIGHTS[state.light] || LIGHTS.day).sunDir;
  sun.position.set(centre.x + radius * D[0], centre.y + radius * D[1], centre.z + radius * D[2]); sun.target.position.copy(centre);
  const s = sun.shadow.camera; s.left = s.bottom = -radius * 1.2; s.right = s.top = radius * 1.2; s.near = 1; s.far = radius * 4; s.updateProjectionMatrix();
  if (keep) return;
  controls.target.copy(centre);
  camera.position.set(centre.x - radius * 0.9, centre.y + radius * 0.65, centre.z - radius * 1.25);
  controls.update();
  toolStage.homeHere();   // Reset view returns here
}

/** The house the knobs describe (or a landmark, or a game house snapshot). */
function knobHouse() {
  const typ = isType(state.kind);
  return houseFromKnobs({ kind: state.kind === 'house' || typ ? undefined : state.kind, type: typ ? state.kind : undefined, style: state.style, wc: state.wc, dc: state.dc, storeys: state.storeys,
    roofKind: state.kind === 'house' || typ ? state.roofKind : undefined, plaster: state.plaster, slope: state.slope, seed: state.seed,
    trade: state.trade || undefined, jetty: state.jetty, chimney: state.chimney, culture: state.hculture || undefined, stone: state.hstone || undefined,
    roofShape: (state.kind === 'house' || typ) && state.roofShape ? state.roofShape : undefined }, kit.S);
}

let lastLook = null;
function buildOne(keepCam) {
  const sink = kit.sink();
  let h, ctx, f;
  const snap = state.game && snapshots.find(s => s.house.id === state.game);
  if (snap) {
    // a house from the game, moved to the middle: exactly its plan record + context
    h = { ...snap.house, at: [0, 0], facing: 0 };
    const dy = h.floorY; h = { ...h, floorY: 0, baseY: h.baseY - dy };
    ctx = { ...snap.ctx, streetY: snap.ctx.streetY - dy, yard: snap.ctx.yard ? { ...snap.ctx.yard, y: snap.ctx.yard.y - dy } : null, force: state.force };
    const sy = ctx.streetY;
    f = (x, z) => z < -h.d / 2 ? Math.min(-0.1, sy) : h.baseY + 0.25;
  } else {
    h = knobHouse();
    ctx = { streetY: h._ground(h.door.at[0], h.door.at[1]), yard: { d: 5, y: h._ground(0, h.d / 2 + 2.5) }, force: state.force };
    f = h._ground;
  }
  const d = houseInto(sink, h, ctx);
  lastLook = d.look;
  content.add(meshOf(sink));
  const gm = groundMesh(-22, -22, 22, 22, (x, z) => f(x, z) - 0.03, 1); content.add(gm);
  // a strip of street in front of the door
  const st = kit.sink();
  kit.addParts(st, [{ s: 'box', m: 'cobbles', t: '#d8d0c4', w: 44, h: 0.3, d: 4, p: [0, (ctx.streetY ?? 0) - 0.12, -h.d / 2 - 3.2] }]);
  content.add(meshOf(st));
  frame(Math.max(h.w, h.d, h.storeys * 3) * 1.25 + 4, new THREE.Vector3(0, h.floorY + h.storeys * 1.4, 0), keepCam);
  showLook(d.look, h);
}

function galleryHouse(style, seed, at) {
  const r = rng(seed * 977 + 13);
  return houseFromKnobs({ style, wc: 2 + Math.floor(r() * 2), dc: 2, storeys: 1 + Math.floor(r() * 3), roof: Math.floor(r() * 4), plaster: Math.floor(r() * 4),
    seed: seed * 7919 + style.length, shop: r() < 0.4, jetty: r() < 0.5, chimney: r() < 0.85, at, slope: 0 }, kit.S);
}
function buildGallery() {
  // styles in two columns (three seeds each), the landmarks in a row of their own underneath
  const styles = Object.keys(kit.S.styles), sink = kit.sink(), gap = 15, colW = 3 * gap + 14;
  styles.forEach((style, si) => {
    const row = Math.floor(si / 2), x0 = (si % 2) * colW;
    for (let i = 0; i < 3; i++) {
      const seed = state.mseed + i, at = [x0 + i * gap, row * gap];
      const h = galleryHouse(style, seed, at);
      houseInto(sink, h, { streetY: -0.12, yard: { d: 5, y: 0 } });
      label(`seed ${seed}`, new THREE.Vector3(at[0], h.storeys * 3 + 5.2, at[1]));
    }
    label(kit.S.styles[style].label, new THREE.Vector3(x0 + gap, 0.3, row * gap - 6.2), 'row');   // in front of its three houses
  });
  const lrow = Math.ceil(styles.length / 2);
  Object.keys(kit.S.landmarks).filter(k => !k.startsWith('_')).forEach((k, i) => {
    const at = [i * gap * 1.5 + 4, lrow * gap + 5];
    const h = houseFromKnobs({ kind: k, seed: state.mseed * 31 + i, at, slope: 0 }, kit.S);
    houseInto(sink, h, { streetY: -0.12, yard: { d: 5, y: 0 } });
    label(kit.S.landmarks[k].label, new THREE.Vector3(at[0], h.storeys * 3 + 6, at[1]));
  });
  label('Landmarks', new THREE.Vector3(gap * 2, 0.3, lrow * gap - 2.5), 'row');
  content.add(meshOf(sink));
  content.add(groundMesh(-18, -12, 2 * colW + 4, (lrow + 1) * gap + 10, () => -0.03, 4));
  const cx = colW - 6, cz = lrow * gap / 2 + 4;
  frame(70, new THREE.Vector3(cx, 0, cz), true);
  controls.target.set(cx, 0, cz + 4); camera.position.set(cx - 10, 78, cz - 88); controls.update();
  phoneBack();
}

// (Street, Village and Market are built through the PUBLIC entry point, below)

// ---------------------------------------------------------------- Village + Bridge: built through the PUBLIC entry point
const waterMat = new THREE.MeshLambertMaterial({ color: '#5f8fa8', transparent: true, opacity: 0.82 });
function water(x0, z0, x1, z1, y) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  const m = new THREE.Mesh(g, waterMat); m.receiveShadow = true; return m;
}
const r2 = v => Math.round(v * 100) / 100;
/** a phone-shaped view (about square) sees less across than a desktop one: step the camera back from its target */
function phoneBack() { if (stage.clientWidth / Math.max(1, stage.clientHeight) < 1.3) { camera.position.sub(controls.target).multiplyScalar(1.6).add(controls.target); controls.update(); } }
let lastDesc = null;
function showDesc(desc, note) { lastDesc = desc; $('desc-json').textContent = JSON.stringify(desc, null, 1).replace(/\[\s+([-\d.]+),\s+([-\d.]+)\s+\]/g, '[$1, $2]') + (note ? '\n\n// ' + note : ''); $('desc-done').textContent = ''; }
function statRows(box, rows) { box.replaceChildren(...rows.flatMap(([a, b]) => [el('dt', { text: a }), el('dd', { text: b })])); }
function addBuilt(res) { content.add(res.group); built.houses += res.stats.houses; built.parts += res.stats.parts; built.tris += res.stats.triangles; }

/**
 * A street on a hill laid out by the kit's own planner (round 4): homes behind front yards — a fence or hedge on the
 * lane with an open gate, a flagstone path to the door, garden beds — terraces in the middle with alleys a cart wide,
 * detached houses at the ends, back yards behind. Step the seeds; the culture is the Village tab's.
 */
function buildStreet() {
  const g = (x, z) => x * 0.05 + Math.max(0, Math.abs(z) - 3) * 0.1;
  const desc = { seed: state.mseed, culture: state.culture, quality: state.quality, streets: [{ from: [-42, 0], to: [42, 0], width: 5.5 }], bounds: [-50, -30, 50, 30] };   // (bounds = the ground drawn: the street runs on to its edge)
  const res = hk.build(desc, { groundAt: g });
  addBuilt(res);
  content.add(groundMesh(-50, -30, 50, 30, (x, z) => g(x, z) - 0.05, 1.5));
  showDesc(desc, 'groundAt: the page\'s hill — pass your own terrain height function');
  frame(36, new THREE.Vector3(0, 3, 0), true);
  controls.target.set(0, 1, 0); camera.position.set(-34, 14, -6); controls.update();
  phoneBack();
}

/**
 * A market square (round 4): paving with a kerb, a market cross / well / fountain, rows of striped stalls with their
 * goods, lamps at the corners, shops round three sides with counters and awnings — and a market street along its
 * front with shop fronts and stalls down the middle. Homes on the side street keep their front yards: the two read
 * apart at a glance.
 */
function buildMarket() {
  const g = (x, z) => x * 0.02 + z * 0.03;
  const desc = {
    seed: state.vseed, culture: state.culture, quality: state.quality,
    markets: [{ at: [0, 0], size: [26, 20], yaw: 0, centre: state.mcentre, surface: state.msurface, shops: ['back', 'left', 'right'] }],
    // (2026-11-30, "no stray roads": a lane joins the market street and the home street; both run on to the ground's edge,
    // the square gets a paved way onto the market street — js/roads.js)
    streets: [{ from: [-40, -14.5], to: [40, -14.5], market: true, sides: 'right' }, { from: [-40, 33], to: [40, 33], width: 5.5, sides: 'right' }, { from: [-34, -14.5], to: [-34, 33], tier: 'lane' }],
    bounds: [-50, -36, 50, 48],
  };
  const res = hk.build(desc, { groundAt: g });
  addBuilt(res);
  content.add(groundMesh(-50, -36, 50, 48, (x, z) => g(x, z) - 0.05, 1.5));
  const m = res.markets[0], c = kit.S.cultures[state.culture];
  showDesc(desc, 'groundAt: the page\'s gentle slope — pass your own terrain height function');
  statRows($('vstats'), []);
  statRows($('mstats'), [['Culture', c.label], ['Stalls', fmt(m.stalls)], ['Shops round the square', fmt(m.shops)], ['Houses in all', fmt(res.stats.houses)], ['Collision boxes', fmt(res.stats.boxes)], ['Triangles', fmt(res.stats.triangles)]]);
  frame(40, new THREE.Vector3(0, 2, 0), true);
  controls.target.set(0, 0, 0); camera.position.set(-12, 46, -38); controls.update();
  phoneBack();
}


/** A village street: one description + a seed → houses behind front yards, a market square off the street with its shops, back yards, props, lamps, the lane, a farm and a bridge over the brook. */
function buildVillage() {
  const brook = x => 2.6 * Math.exp(-(((x - 43) / 3.2) ** 2));
  const g = (x, z) => x * 0.035 + Math.max(0, Math.abs(z) - 3) * 0.09 - brook(x);
  const wood = ['timber-village', 'fishing-hamlet'].includes(state.culture);
  const desc = {
    seed: state.vseed, culture: state.culture, quality: state.quality,
    streets: [{ from: [-34, 0], to: [35.6, 0], width: 5.5 }],
    markets: [{ at: [10, 10.25], size: [22, 15], yaw: 0, shops: ['back', 'left', 'right'] }],
    farms: [{ at: [-22, 40], size: [26, 14], yaw: 0.05 }],
    bridges: [{ a: [35.6, 0], b: [50.4, 0], ya: r2(g(35.6, 0) + 0.05), yb: r2(g(50.4, 0) + 0.05), base: r2(g(43, 0) - 0.3), kind: wood ? 'wood' : 'stone', width: wood ? 3.2 : 4.2, spans: 1 }],
    bounds: [-44, -26, 60, 50],                                            // (the ground drawn: the road runs on past the bridge to its edge)
  };
  const res = hk.build(desc, { groundAt: g });
  addBuilt(res);
  content.add(groundMesh(-44, -26, 60, 50, (x, z) => g(x, z) - 0.05, 1.5));
  content.add(water(36, -26, 50, 26, g(43, 0) + 0.9));
  const c = kit.S.cultures[state.culture];
  showDesc(desc, 'groundAt: the page\'s hill and brook — pass your own terrain height function');
  statRows($('vstats'), [['Culture', c.label], ['Houses', fmt(res.stats.houses)], ['Collision boxes', fmt(res.stats.boxes)], ['Meshes (draw calls)', fmt(res.stats.drawCalls)], ['Triangles', fmt(res.stats.triangles)]]);
  frame(48, new THREE.Vector3(8, 2, 0), true);
  controls.target.set(8, 1, 2); camera.position.set(-6, 40, -58); controls.update();
  phoneBack();
}

/** One bridge over a river channel. */
function buildBridge() {
  // a river with a flat bed and steep banks the last 2.5 m before each end
  const half = state.blen / 2, depth = 3, bank = Math.min(2.5, half * 0.4);
  const g = (x) => { const t = (half - 0.3 - Math.abs(x)) / bank; return t <= 0 ? 0 : t >= 1 ? -depth : -depth * (1 - Math.cos(t * Math.PI)) / 2; };
  const desc = { seed: 1, bridges: [{ a: [-half, 0], b: [half, 0], y: 0.05, kind: state.bkind, width: state.bwid, arch: state.bhump, base: -depth - 0.1, rails: state.brails, ...(state.bkind === 'stone' ? { spans: state.bspans } : {}) }] };
  const res = hk.build(desc, { groundAt: (x) => g(x) });
  addBuilt(res);
  content.add(groundMesh(-half - 14, -14, half + 14, 14, (x) => g(x) - 0.05, 0.75));
  content.add(water(-half + 0.3, -14, half - 0.3, 14, -depth + 0.75));
  showDesc(desc);
  statRows($('bstats'), [['Deck length', fmt(res.bridges[0].length) + ' m'], ['Collision boxes', fmt(res.stats.boxes)], ['Parts', fmt(res.stats.parts)], ['Triangles', fmt(res.stats.triangles)]]);
  frame(Math.max(12, half + 6), new THREE.Vector3(0, -1, 0), true);
  controls.target.set(0, -1, 0); camera.position.set(-half * 0.7, 3, -half - 9); controls.update();
  phoneBack();
}

/** Every piece the kit has, one by one, labelled (laid out on shelves, each piece as wide as it needs). */
function buildPieces() {
  const S = kit.S, rowW = 64;
  let cx = 0, cz = 0, rowD = 0, maxX = 0;
  const put = (parts, name, yaw = 0) => {
    const sink = kit.sink(); kit.addParts(sink, parts);
    if (!sink.n) return;
    const m = meshOf(sink); m.rotation.y = yaw; m.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(m), size = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
    const w = Math.max(2.4, size.x) + 2.6, d = Math.max(2.4, size.z) + 3.2;
    if (cx + w > rowW && cx > 0) { cx = 0; cz += rowD; rowD = 0; }
    const x = cx + w / 2, z = cz + d / 2;
    m.position.set(x - c.x, -bb.min.y, z - c.z);
    content.add(m);
    label(name, new THREE.Vector3(x, size.y + 0.45, z - size.z / 2));
    cx += w; rowD = Math.max(rowD, d); maxX = Math.max(maxX, cx);
    built.parts += parts.length;
  };
  // the wall pieces of every family, as their style dresses them
  const seen = new Set();
  for (const [fid, f] of Object.entries(S.families)) {
    if (fid.startsWith('_')) continue;
    const st = Object.values(S.styles).find(s => s.family === fid);
    const cells = familyCells(S, Object.keys(S.styles).find(k => S.styles[k] === st));
    for (const id of new Set([...f.ground, ...f.upper, f.door, f.plain, f.small])) {
      if (seen.has(fid + id)) continue; seen.add(fid + id);
      const parts = [{ s: 'kit', kit: 'town', id, p: [0, 0, 0], r: [0, 0, 0], sc: [3, 3, 3], cells }];
      const g = S.windowGlass[id]; if (g) parts.push({ s: 'quad', m: 'glass', t: S.glassTint, w: g[0] * 6 + 0.08, h: (g[2] - g[1]) * 3 + 0.06, p: [1.28, (g[1] + g[2]) * 1.5, 0], r: [0, Math.PI / 2, 0] });
      put(parts, `${st.label}: ${id.replace(/^wall-?/, '').replace(/^wood-?/, '').replace(/-/g, ' ') || 'plain wall'}`, -Math.PI / 2);
    }
  }
  // every decoration and part of a house, grouped by what it is (from a few houses with everything switched on)
  const all = Object.fromEntries(Object.keys(DECO_NAMES).map(k => [k, k !== 'hipRoof']));
  const groups = new Map();
  const take = (h, ctx) => { for (const p of describeHouse(h, S, { quality: state.quality, force: all, ...ctx }).parts) { if (!groups.has(p.tag)) groups.set(p.tag, []); const g = groups.get(p.tag); if (g.src === undefined) g.src = h.id; if (g.src === h.id) g.push(p); } };
  const base = { slope: 0.25, wc: 3, dc: 3, storeys: 3, jetty: true, chimney: true };
  take(houseFromKnobs({ ...base, id: 't', style: 'timber', seed: 11, trade: 'baker' }, S), { streetY: -1.2, yard: { d: 5, y: -0.5 } });
  take(houseFromKnobs({ ...base, id: 's', style: 'stone', seed: 12, roofKind: 'slate' }, S), { streetY: -1.2, yard: { d: 5, y: -0.5 } });
  take(houseFromKnobs({ ...base, id: 'th', style: 'plaster', seed: 13, roofKind: 'thatch', jetty: false }, S), { streetY: -1.2, yard: { d: 5, y: -0.5 } });
  take(houseFromKnobs({ ...base, id: 'f', style: 'fisher', seed: 14, slope: 0, jetty: false, storeys: 2 }, S), { streetY: -0.12, yard: { d: 5, y: 0 } });
  take(houseFromKnobs({ ...base, id: 'st', style: 'stonetimber', seed: 15, slope: 0 }, S), { streetY: -0.12, yard: { d: 5, y: 0 } });
  for (const [k, v] of Object.entries({ ...all, hipRoof: true })) all[k] = v;
  take(houseFromKnobs({ ...base, id: 'hip', style: 'stone', seed: 16, roofKind: 'slate', slope: 0 }, S), { streetY: -0.12, yard: { d: 5, y: 0 } });
  for (const k of Object.keys(S.landmarks)) if (!k.startsWith('_')) take(houseFromKnobs({ id: k, kind: k, seed: 5 }, S), { streetY: -0.12, yard: { d: 5, y: 0 } });
  for (const k of Object.keys(S.types)) if (!k.startsWith('_')) take(houseFromKnobs({ id: k, type: k, style: 'timber', wc: k === 'longhouse' ? 4 : k === 'workshop' ? 3 : 2, dc: 2, storeys: 1, seed: 6 }, S), { streetY: -0.12, yard: { d: 5, y: 0 } });
  for (const [tag, parts] of groups) {
    if (['front wall', 'wall'].includes(tag)) continue;               // (shown piece by piece above)
    // move the group to the house origin it came from (it was described in that house's frame)
    put(parts, tag.replace(/^./, c => c.toUpperCase()));
  }
  // yard and street props
  for (const kind of propKinds(S))
    put(describeProp({ kind, at: [0, 0], facing: 0, y: 0 }, S), PROP_NAMES[kind] || kind.replace(/^./, c => c.toUpperCase()));
  for (const kind of ['wood', 'hedge', 'stone', 'picket']) put(describeFence({ a: [0, -2.6], b: [0, 2.6], kind }, S, { groundAt: () => 0 }), { wood: 'Fence', hedge: 'Hedge', stone: 'Low stone wall', picket: 'Picket fence' }[kind]);
  const D = cz + rowD;
  content.add(groundMesh(-3, -3, maxX + 3, D + 3, () => -0.02, 4));
  frame(Math.max(maxX, D) * 0.45, new THREE.Vector3(maxX / 2, 0, 10), true);
  controls.target.set(maxX / 2, 0, 8); camera.position.set(maxX / 2, 22, -16); controls.update();
}

// ---------------------------------------------------------------- the panel
function showLook(L, h) {
  const S = kit.S;
  const style = S.styles[L.style], roof = S.roofs[L.roof];
  const bits = [`<b>${style.label}</b>, ${h.cells[0]} × ${h.cells[1]} cells, ${h.storeys} ${h.storeys === 1 ? 'storey' : 'storeys'}`, `${roof.label} roof`];
  if (L.kind) bits.unshift(`<b>${KIND_NAMES[L.kind]}</b>`);
  if (L.roofShape && S.roofShapes?.[L.roofShape] && L.roofShape !== 'classic') bits.push(`${S.roofShapes[L.roofShape].label}`);
  if (L.trade) bits.push(`sign: ${S.trades[L.trade].label}`);
  if (L.culture) bits.push(`${S.cultures[L.culture].label} colours`);
  $('summary').innerHTML = bits.join(' · ');
  $('deco').replaceChildren(...Object.keys(DECO_NAMES).filter(k => k in L.deco).map(k => {
    const b = el('button', { type: 'button', class: 'hk-chip' + (L.deco[k] ? ' on' : ''), 'aria-pressed': String(!!L.deco[k]), text: DECO_NAMES[k] });
    b.addEventListener('click', () => { state.force[k] = !L.deco[k]; rebuild(true); });
    return b;
  }));
}

function chips(box, items, get, set, cls = 'hk-chip') {
  box.replaceChildren(...items.map(([v, text]) => {
    const b = el('button', { type: 'button', class: cls, role: 'radio', 'aria-checked': String(get() === v), text });
    b.addEventListener('click', () => { set(v); syncPanel(); rebuild(); });
    return b;
  }));
}
function syncPanel() {
  const S = kit.S;
  walls.sync(); city.sync(); bridges.sync();
  for (const b of $('modes').children) b.setAttribute('aria-selected', String(b.dataset.mode === state.mode));
  for (const c of document.querySelectorAll('[data-for]')) c.hidden = !c.dataset.for.split(' ').includes(state.mode);
  const isHouse = (state.kind === 'house' || isType(state.kind)) && !state.game;
  chips($('kind'), Object.entries(KIND_NAMES), () => (state.game ? '' : state.kind), v => { state.kind = v; state.game = ''; state.force = {}; });
  chips($('style'), Object.entries(S.styles).map(([k, s]) => [k, s.label]), () => state.style, v => { state.style = v; state.roofKind = S.styles[v].roofs[0]; state.force = {}; });
  chips($('rshape'), [['', 'Culture / classic'], ...Object.entries(S.roofShapes || {}).filter(([k]) => !k.startsWith('_') && k !== 'classic').map(([k, r]) => [k, r.label])], () => state.roofShape, v => { state.roofShape = v; });
  trades.sync(); settle.sync(); frontier.sync(); late.sync();
  chips($('roof'), Object.entries(S.roofs).filter(([k]) => !k.startsWith('_')).map(([k, r]) => [k, r.label]), () => state.roofKind, v => { state.roofKind = v; });
  $('plaster').replaceChildren(...S.styles[state.style].plasters.map((c, i) => {
    const b = el('button', { type: 'button', class: 'hk-swatch', role: 'radio', 'aria-checked': String(state.plaster === i), 'aria-label': `Wall colour ${i + 1}`, style: { background: c } });
    b.addEventListener('click', () => { state.plaster = i; syncPanel(); rebuild(true); });
    return b;
  }));
  const steps = [['wc', 'Wide', 1, 5, 'cells'], ['dc', 'Deep', 1, 4, 'cells'], ['storeys', 'Storeys', 1, 4, '']];
  $('sizes').replaceChildren(...steps.map(([k, name, lo, hi, unit]) => {
    const minus = el('button', { type: 'button', 'aria-label': `Less ${name.toLowerCase()}`, text: '−' }), plus = el('button', { type: 'button', 'aria-label': `More ${name.toLowerCase()}`, text: '+' });
    minus.disabled = state[k] <= lo || !isHouse; plus.disabled = state[k] >= hi || !isHouse;
    minus.addEventListener('click', () => { state[k]--; syncPanel(); rebuild(true); }); plus.addEventListener('click', () => { state[k]++; syncPanel(); rebuild(true); });
    return el('div', { class: 'hk-step' }, el('span', { text: name }), minus, el('b', { text: k === 'storeys' ? String(state[k]) : `${state[k]} (${state[k] * S.cell} m)` }), plus);
  }));
  $('slope').value = state.slope; $('slope-v').textContent = fmt(state.slope * 100) + '%';
  $('seed').value = state.seed;
  $('jetty').setAttribute('aria-pressed', String(state.jetty)); $('chimney').setAttribute('aria-pressed', String(state.chimney));
  $('trade').value = state.trade;
  $('game-house').value = state.game;
  for (const b of $('quality').children) b.setAttribute('aria-checked', String(b.dataset.v === state.quality));
  $('mseed').textContent = state.mode === 'street' ? String(state.mseed) : `${state.mseed}–${state.mseed + 2}`;
  const cultures = Object.entries(S.cultures).filter(([k]) => !k.startsWith('_'));
  chips($('hstone'), [['', "Style's own"], ...stoneIds(S).map(s => [s.id, s.label])], () => state.hstone, v => { state.hstone = v; });
  chips($('hculture'), [['', 'Own colours'], ...cultures.map(([k, c]) => [k, c.label])], () => state.hculture, v => { state.hculture = v; state.force = {}; });
  chips($('culture'), cultures.map(([k, c]) => [k, c.label]), () => state.culture, v => { state.culture = v; });
  chips($('mcentre'), [['cross', 'Market cross'], ['well', 'Well'], ['fountain', 'Fountain']], () => state.mcentre, v => { state.mcentre = v; });
  chips($('msurface'), [['flagstone', 'Flagstones'], ['cobbles', 'Cobbles']], () => state.msurface, v => { state.msurface = v; });
  $('vseed').textContent = String(state.vseed);
  chips($('bkind'), [['wood', 'Wooden'], ['stone', 'Stone, arched']], () => state.bkind, v => { state.bkind = v; state.bwid = v === 'wood' ? 3.2 : 4.2; state.bhump = v === 'wood' ? 0.4 : 1; });
  const bsteps = [['blen', 'Length', 8, 32, 2, ' m'], ['bwid', 'Width', 2.4, 6, 0.4, ' m'], ['bhump', 'Hump', 0, 1.6, 0.2, ' m']];
  if (state.bkind === 'stone') bsteps.push(['bspans', 'Arches', 1, 4, 1, '']);
  $('bsizes').replaceChildren(...bsteps.map(([k, name, lo, hi, st, unit]) => {
    const minus = el('button', { type: 'button', 'aria-label': `Less ${name.toLowerCase()}`, text: '−' }), plus = el('button', { type: 'button', 'aria-label': `More ${name.toLowerCase()}`, text: '+' });
    minus.disabled = state[k] <= lo + 1e-6; plus.disabled = state[k] >= hi - 1e-6;
    const step = d => { state[k] = Math.round((state[k] + d) * 10) / 10; syncPanel(); rebuild(true); };
    minus.addEventListener('click', () => step(-st)); plus.addEventListener('click', () => step(st));
    return el('div', { class: 'hk-step' }, el('span', { text: name }), minus, el('b', { text: fmt(state[k], { decimals: 1 }) + unit }), plus);
  }));
  $('brails').setAttribute('aria-pressed', String(state.brails));
  const T = { gallery: ['Gallery', 'Every style with three seeds each, and the landmark buildings. Step the seeds to see more.'],
    street: ['Street', 'A street on a hill laid out by the kit: homes behind front yards (a fence or hedge on the lane, an open gate, a path to the door, garden beds), terraces in the middle with alleys a cart wide, detached houses at the ends, back yards behind. The culture is the one picked on the Village tab.'],
    late: ['Late ages', 'Crownmarch R9: the late-age buildings (each also as a building site), the fifteen weapon tops on grid towers, and the wall tiers from timber palisade to energy wall.'],
    pieces: ['Pieces', 'Every wall piece of every style and every decoration the kit can add, one by one and labelled.'] }[state.mode];
  if (T) { $('mode-title').textContent = T[0]; $('mode-text').textContent = T[1]; }
}

function wire() {
  walls.wire(); trades.wire(); settle.wire(); frontier.wire(); late.wire(); city.wire(); bridges.wire();
  for (const b of $('modes').children) b.addEventListener('click', () => { state.mode = b.dataset.mode; syncPanel(); rebuild(); });
  $('slope').addEventListener('input', () => { state.slope = +$('slope').value; $('slope-v').textContent = fmt(state.slope * 100) + '%'; rebuild(true); });
  $('seed').addEventListener('change', () => { state.seed = Math.max(0, Math.min(999999, Math.round(+$('seed').value || 0))); state.force = {}; rebuild(true); });
  $('seed-prev').addEventListener('click', () => { state.seed = Math.max(0, state.seed - 1); state.force = {}; syncPanel(); rebuild(true); });
  $('seed-next').addEventListener('click', () => { state.seed++; state.force = {}; syncPanel(); rebuild(true); });
  $('seed-dice').addEventListener('click', () => { state.seed = Math.floor(Math.random() * 999999); state.force = {}; syncPanel(); rebuild(true); });
  $('mseed-prev').addEventListener('click', () => { state.mseed = Math.max(1, state.mseed - (state.mode === 'street' ? 1 : 3)); syncPanel(); rebuild(); });
  $('mseed-next').addEventListener('click', () => { state.mseed += state.mode === 'street' ? 1 : 3; syncPanel(); rebuild(); });
  $('jetty').addEventListener('click', () => { state.jetty = !state.jetty; syncPanel(); rebuild(true); });
  $('chimney').addEventListener('click', () => { state.chimney = !state.chimney; syncPanel(); rebuild(true); });
  $('trade').addEventListener('change', () => { state.trade = $('trade').value; rebuild(true); });
  $('game-house').addEventListener('change', () => { state.game = $('game-house').value; state.force = {}; syncPanel(); rebuild(); });
  $('vseed-prev').addEventListener('click', () => { state.vseed = Math.max(1, state.vseed - 1); syncPanel(); rebuild(); });
  $('vseed-next').addEventListener('click', () => { state.vseed++; syncPanel(); rebuild(); });
  $('vseed-dice').addEventListener('click', () => { state.vseed = 1 + Math.floor(Math.random() * 9999); syncPanel(); rebuild(); });
  $('brails').addEventListener('click', () => { state.brails = !state.brails; syncPanel(); rebuild(true); });
  $('desc-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(lastDesc, null, 2)); $('desc-done').textContent = 'Copied.'; }
    catch { const r = document.createRange(); r.selectNodeContents($('desc-json')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); $('desc-done').textContent = 'Selected — copy it with Ctrl+C.'; }
  });
  for (const b of $('quality').children) b.addEventListener('click', async () => { state.quality = b.dataset.v; syncPanel(); kit = await kitFor(state.quality); hk = await createHouseKit({ quality: state.quality }); rebuild(true); });
}

let pending = null, cityFog = null;
function rebuild(keepCam = false) {
  if (!kit) return;
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    city.leave();
    clear();
    if (state.mode !== 'city' && cityFog) { scene.fog.near = cityFog[0]; scene.fog.far = cityFog[1]; }
    if (state.mode === 'city') { cityFog ||= [scene.fog.near, scene.fog.far]; city.build(); }
    else if (state.mode === 'one') buildOne(keepCam);
    else if (state.mode === 'gallery') buildGallery();
    else if (state.mode === 'street') buildStreet();
    else if (state.mode === 'village') buildVillage();
    else if (state.mode === 'market') buildMarket();
    else if (state.mode === 'bridge') buildBridge();
    else if (state.mode === 'bridges') bridges.build(keepCam);
    else if (state.mode === 'walls') walls.build();
    else if (state.mode === 'trades') trades.build();
    else if (state.mode === 'settle') settle.build().catch(e => console.error(e));
    else if (state.mode === 'frontier') { cityFog ||= [scene.fog.near, scene.fog.far]; scene.fog.near = 260; scene.fog.far = 700; frontier.build(keepCam).catch(e => console.error(e)); }
    else if (state.mode === 'late') { cityFog ||= [scene.fog.near, scene.fog.far]; scene.fog.near = 260; scene.fog.far = 700; late.build(keepCam); }
    else buildPieces();
    writeUrl();
    applyLight();
  });
}
for (const b of document.querySelectorAll('#light [data-v]')) b.addEventListener('click', () => {
  state.light = b.dataset.v; try { localStorage.setItem('housekit.light', state.light); } catch { /* private window */ }
  applyLight(); writeUrl();
});
function writeUrl() {
  {
    const u = new URL(location.href); bridges.url(u); walls.url(u); city.url(u); trades.url(u); settle.url(u); frontier.url(u); late.url(u); if (state.mode === 'one' && state.roofShape) u.searchParams.set('roofshape', state.roofShape); else u.searchParams.delete('roofshape'); u.searchParams.set('mode', state.mode); if (state.game) u.searchParams.set('house', state.game); else u.searchParams.delete('house');
    if (state.mode === 'one' && state.hstone) u.searchParams.set('stone', state.hstone); else u.searchParams.delete('stone');
    if (state.mode === 'village' || state.mode === 'market' || state.mode === 'city') { u.searchParams.set('culture', state.culture); u.searchParams.set('seed', state.vseed); } else { u.searchParams.delete('culture'); u.searchParams.delete('seed'); }
    if (state.light !== 'day') u.searchParams.set('light', state.light); else u.searchParams.delete('light');
    history.replaceState(null, '', u);
  }
}

// ---------------------------------------------------------------- loop + numbers
let frames = 0, statsShown = '';
function stats() { const r = renderer.info.render; return { drawCalls: r.calls, triangles: r.triangles, houses: built.houses, parts: built.parts, built: built.tris }; }
function loop() {
  requestAnimationFrame(loop);
  controls.update();
  renderer.info.reset();
  renderer.render(scene, camera);
  placeLabels();
  if (++frames % 15 === 0 && kit) {
    const s = stats(), A = kit.A;
    const rows = [['Draw calls', fmt(s.drawCalls)], ['Triangles', fmt(s.triangles)], ['Houses', fmt(s.houses)], ['Parts', fmt(s.parts)]];
    const key = JSON.stringify(rows);
    if (key !== statsShown) {
      statsShown = key;
      $('hud').replaceChildren(...rows.slice(0, 2).flatMap(([a, b]) => [el('dt', { text: a }), el('dd', { text: b })]));
      const painted = Object.values(A.tiles).filter(t => t.source === 'codex').length;
      $('stats').replaceChildren(...[...rows, ['Texture picture', `${fmt((state.quality === 'low' ? 0.5 : 1) * (A.width || A.size))} × ${fmt((state.quality === 'low' ? 0.5 : 1) * (A.height || A.size))} px`], ['Painted textures', `${painted} of ${Object.keys(A.tiles).length}`]].flatMap(([a, b]) => [el('dt', { text: a }), el('dd', { text: b })]));
    }
  }
}

// ---------------------------------------------------------------- start
window.__hk = { ready: false, state, stats, settle, frontier, late, renderer, scene, set: (o) => { Object.assign(state, o); syncPanel(); rebuild(); }, camera, controls };   // camera + controls: scripted close-ups (z-fighting checks)
(async () => {
  stopPageZoom();
  resize();
  kit = await kitFor(state.quality);
  hk = await createHouseKit({ quality: state.quality });
  snapshots = await fetch(new URL('../data/larkford.json', import.meta.url)).then(r => (r.ok ? r.json() : { houses: [] })).then(j => j.houses || []).catch(() => []);
  $('trade').replaceChildren(el('option', { value: '', text: 'Not a shop' }), ...Object.entries(kit.S.trades).filter(([k]) => !k.startsWith('_')).map(([k, t]) => el('option', { value: k, text: `${t.label} (sign: ${t.sign})` })));
  $('game-house').replaceChildren(el('option', { value: '', text: snapshots.length ? `— pick one of ${snapshots.length} —` : '— none saved —' }),
    ...snapshots.map((s, i) => el('option', { value: s.house.id, text: `House ${i + 1}: ${kit.S.styles[s.house.style]?.label || s.house.style}, ${s.house.cells[0]}×${s.house.cells[1]}, ${s.house.storeys} storeys${s.house.shop ? ', shop' : ''}` })));
  wire(); syncPanel(); rebuild();
  loop();
  requestAnimationFrame(() => requestAnimationFrame(() => { $('loading').classList.add('gone'); window.__hk.ready = true; }));
})().catch(e => { $('loading').textContent = 'The kit did not load: ' + e.message; console.error(e); });
