// Buildings as textured blocks, one merged mesh per chunk with ONE material: a facade atlas (a window bay per storey,
// per zone × age) sampled with fract() so any wall repeats its bay, plus a lights atlas for lit windows at night. This is
// the far view (the whole region in ~64 draws) and the stand-in until a City Kit model is ready up close.
import * as THREE from 'three';
import { N } from '../sim/worldgen.js';
import { BST } from '../sim/consts.js';
import { YS, CHUNK, CN } from './units.js';
import { hash01 } from '../sim/rng.js';
import { makeCanvas } from './canvas.js';

export const FLOOR = 0.22;
const AC = 8, AR = 5;     // atlas columns × rows
const ROW = { res: 0, com: 1, ind: 2, civic: 3 };
const WALL = (row, age) => row * AC + age, ROOF = (row, age) => row * AC + 4 + age, SCAFFOLD = 4 * AC, PAD = 4 * AC + 1, GREEN = 4 * AC + 2;

const PALETTE = {
  res: [['#c9a27e', '#b9775a', '#d8c7a6', '#a8846a', '#e0d4c0'], ['#d9d2c4', '#b48a62', '#e8e2d6', '#9fb0a6'], ['#f0f0ea', '#dfe8dc', '#cfe0d2'], ['#3a3f58', '#2e3348', '#4b3f60']],
  com: [['#9aa6b4', '#c4c0b4', '#8b9aa8', '#b8a890'], ['#a8c0cc', '#c8d4d8', '#98aab4'], ['#e6efe8', '#d4e6dc', '#f2f4ee'], ['#2b3048', '#24283c', '#3a2f52']],
  ind: [['#8c8478', '#9a8a74', '#7c7c80', '#a09280'], ['#9aa0a4', '#a8a69c'], ['#c8d0c8', '#b8c8c0'], ['#3c4050', '#34384a']],
  civic: [['#c8bca4', '#b8c4cc'], ['#d4d8d8', '#c0ccd0'], ['#eef2ec', '#dce8e0'], ['#343a52', '#2c3048']],
};
const ROOF_TINT = { res: ['#8a4a3a', '#6e5a52', '#5a6070', '#7a4434'], com: ['#77797c', '#8a8c8e', '#6a6c70'], ind: ['#6a6660', '#76706a'], civic: ['#7a7c80', '#5f7a62'] };

function atlases() {
  const C = 128, cv = makeCanvas(C * AC, C * AR), lv = makeCanvas(C * AC, C * AR);
  const g = cv.getContext('2d'), l = lv.getContext('2d');
  l.fillStyle = '#000'; l.fillRect(0, 0, C * AC, C * AR);
  let s = 5; const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const cell = (k, f) => { const x = (k % AC) * C, y = Math.floor(k / AC) * C; g.save(); g.translate(x, y); l.save(); l.translate(x, y); f(g, l); g.restore(); l.restore(); };
  // walls: light base (tinted per building by vertex colour), windows by zone and age
  for (const [key, row] of Object.entries(ROW)) for (let age = 0; age < 4; age++) cell(WALL(row, age), (g, l) => {
    g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, C, C);
    for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.05})`; g.fillRect(rnd() * C, rnd() * C, 6, 6); }
    const glass = age === 0 ? (key === 'res' ? '#39424e' : '#4a5a6a') : age === 1 ? '#3a5068' : age === 2 ? '#4f6e6a' : '#141826';
    if (key === 'res' && age < 2) { g.fillStyle = glass; g.fillRect(C * 0.22, C * 0.2, C * 0.56, C * 0.52); g.fillStyle = '#f4f2ea'; g.fillRect(C * 0.2, C * 0.72, C * 0.6, 6); l.fillStyle = '#ffd890'; l.fillRect(C * 0.24, C * 0.22, C * 0.52, C * 0.48); }
    else if (key === 'ind') { g.fillStyle = '#c4c4c4'; for (let y = 0; y < C; y += 32) g.fillRect(0, y, C, 4); g.fillStyle = glass; g.fillRect(C * 0.1, C * 0.12, C * 0.8, C * 0.22); l.fillStyle = '#ffe2a8'; l.fillRect(C * 0.12, C * 0.14, C * 0.76, C * 0.18); }
    else if (age >= 1 && key !== 'res') { g.fillStyle = glass; g.fillRect(0, C * 0.08, C, C * 0.8); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, C * 0.08, C, C * 0.1); l.fillStyle = age === 3 ? '#8af0ff' : '#ffe6b0'; l.fillRect(4, C * 0.12, C - 8, C * 0.7); }
    else { g.fillStyle = glass; g.fillRect(C * 0.12, C * 0.18, C * 0.76, C * 0.58); l.fillStyle = age === 3 ? '#ff7ad8' : '#ffdca0'; l.fillRect(C * 0.14, C * 0.2, C * 0.72, C * 0.54); }
    if (age === 2) { g.fillStyle = '#5c8a4a'; g.fillRect(0, C * 0.86, C, C * 0.14); for (let k = 0; k < 30; k++) { g.fillStyle = `rgba(60,120,50,${0.5 + rnd() * 0.5})`; g.beginPath(); g.arc(rnd() * C, C * 0.86 + rnd() * 8, 4 + rnd() * 6, 0, 7); g.fill(); } }
    if (age === 3) { g.fillStyle = '#ff3fb0'; g.fillRect(0, C * 0.9, C, 4); l.fillStyle = '#ff3fb0'; l.fillRect(0, C * 0.88, C, 8); }
  });
  for (const [key, row] of Object.entries(ROW)) for (let age = 0; age < 4; age++) cell(ROOF(row, age), (g) => {
    g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, C, C);
    if (key === 'res' && age < 2) { g.fillStyle = '#c8c8c8'; for (let y = 0; y < C; y += 10) g.fillRect(0, y, C, 2); }
    else { for (let k = 0; k < 300; k++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.1})`; g.fillRect(rnd() * C, rnd() * C, 4, 4); } g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 4; g.strokeRect(4, 4, C - 8, C - 8); }
    if (age === 1) { g.fillStyle = '#2b3a5a'; for (let y = 16; y < C - 16; y += 22) g.fillRect(14, y, C - 28, 16); }
    if (age === 2) { g.fillStyle = '#6a9a52'; g.fillRect(10, 10, C - 20, C - 20); for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(50,110,40,0.7)`; g.beginPath(); g.arc(14 + rnd() * (C - 28), 14 + rnd() * (C - 28), 5 + rnd() * 7, 0, 7); g.fill(); } }
  });
  cell(SCAFFOLD, (g, l) => { g.fillStyle = '#c8b48a'; g.fillRect(0, 0, C, C); g.strokeStyle = '#7a6a4a'; g.lineWidth = 5; for (let k = -C; k < C * 2; k += 26) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + C, C); g.stroke(); } g.fillStyle = '#e0a020'; g.fillRect(0, 0, C, 8); });
  cell(PAD, (g) => { g.fillStyle = '#b0aca4'; g.fillRect(0, 0, C, C); for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.08})`; g.fillRect(rnd() * C, rnd() * C, 3, 3); } });
  cell(GREEN, (g) => { g.fillStyle = '#6e9e52'; g.fillRect(0, 0, C, C); for (let k = 0; k < 300; k++) { g.fillStyle = `rgba(40,90,30,${rnd() * 0.4})`; g.fillRect(rnd() * C, rnd() * C, 4, 4); } });
  const t = new THREE.CanvasTexture(cv), e = new THREE.CanvasTexture(lv);
  for (const x of [t, e]) { x.flipY = false; x.anisotropy = 4; x.colorSpace = THREE.SRGBColorSpace; x.generateMipmaps = true; }
  return { t, e };
}

export function createBlocks({ scene, mirror, data }) {
  const group = new THREE.Group(); group.name = 'blocks';
  scene.add(group);
  const { t, e } = atlases();
  const U = { uNight: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ map: t, emissiveMap: e, emissive: '#ffffff', emissiveIntensity: 1, vertexColors: true, roughness: 0.7, metalness: 0.08 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uNight = U.uNight;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell; varying vec2 vCell; varying vec2 vUvB;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvCell = aCell; vUvB = uv;');
    const sample = (tex) => `texture2D(${tex}, (vec2(mod(vCell.x, ${AC.toFixed(1)}), floor(vCell.x / ${AC.toFixed(1)})) + 0.04 + fract(vUvB) * 0.92) / vec2(${AC.toFixed(1)}, ${AR.toFixed(1)}))`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying vec2 vCell; varying vec2 vUvB;')
      .replace('#include <map_fragment>', `vec4 sampledDiffuseColor = ${sample('map')}; diffuseColor *= sampledDiffuseColor;`)
      .replace('#include <emissivemap_fragment>', `vec4 emissiveColor = ${sample('emissiveMap')}; float lit = step(fract(sin(dot(floor(vUvB), vec2(12.9898, 78.233)) + vCell.x) * 43758.5453), vCell.y); totalEmissiveRadiance *= emissiveColor.rgb * uNight * lit * 1.6;`);
  };
  mat.customProgramCacheKey = () => 'railbloom-blocks';

  const meshes = new Array(CN * CN).fill(null), chunkOf = new Map();
  const nearSet = new Set();          // chunks the City Kit models draw (models.js): here only their scaffolding
  const c3 = new THREE.Color();

  function build(c) {
    const P = [], Nn = [], UV = [], CEL = [], COL = [], I = [];
    const face = (pts, nrm, uvs, cell, col, lit) => {
      const n = P.length / 3;
      for (let k = 0; k < 4; k++) { P.push(...pts[k]); Nn.push(...nrm); UV.push(...uvs[k]); CEL.push(cell, lit); COL.push(col.r, col.g, col.b); }
      I.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    };
    // a box with walls of `wall` cell (bays 0.25 wide, storeys FLOOR high) and a roof of `roof` cell
    const box = (x0, z0, x1, z1, y0, y1, wall, roof, col, rcol, lit) => {
      const hb = (y1 - y0) / FLOOR, v0 = 0;
      const walls = [
        [[x0, y0, z1], [x1, y0, z1], [x0, y1, z1], [x1, y1, z1], [0, 0, 1], x1 - x0],
        [[x1, y0, z0], [x0, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], x1 - x0],
        [[x1, y0, z1], [x1, y0, z0], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], z1 - z0],
        [[x0, y0, z0], [x0, y0, z1], [x0, y1, z0], [x0, y1, z1], [-1, 0, 0], z1 - z0],
      ];
      for (const [a, b, cc, d, n, len] of walls) { const u = Math.max(1, Math.round(len / 0.25)); face([a, b, cc, d], n, [[0, v0], [u, v0], [0, hb], [u, hb]], wall, col, lit); }
      face([[x0, y1, z1], [x1, y1, z1], [x0, y1, z0], [x1, y1, z0]], [0, 1, 0], [[0, 0], [0.99, 0], [0, 0.99], [0.99, 0.99]], roof, rcol, 0);
    };
    const gable = (x0, z0, x1, z1, y0, h, roofCell, rcol, alongX) => {   // a pitched roof
      const n0 = P.length / 3;
      if (alongX) {
        const zm = (z0 + z1) / 2;
        face([[x0, y0, z1], [x1, y0, z1], [x0, y0 + h, zm], [x1, y0 + h, zm]], [0, 0.7, 0.7], [[0, 0], [2, 0], [0, 1], [2, 1]], roofCell, rcol, 0);
        face([[x1, y0, z0], [x0, y0, z0], [x1, y0 + h, zm], [x0, y0 + h, zm]], [0, 0.7, -0.7], [[0, 0], [2, 0], [0, 1], [2, 1]], roofCell, rcol, 0);
      } else {
        const xm = (x0 + x1) / 2;
        face([[x1, y0, z1], [x1, y0, z0], [xm, y0 + h, z1], [xm, y0 + h, z0]], [0.7, 0.7, 0], [[0, 0], [2, 0], [0, 1], [2, 1]], roofCell, rcol, 0);
        face([[x0, y0, z0], [x0, y0, z1], [xm, y0 + h, z0], [xm, y0 + h, z1]], [-0.7, 0.7, 0], [[0, 0], [2, 0], [0, 1], [2, 1]], roofCell, rcol, 0);
      }
      return n0;
    };
    for (const id of [...chunkOf.entries()].filter(([, cc]) => cc === c).map(([k]) => k)) {
      const b = mirror.buildings[id];
      if (!b) { chunkOf.delete(id); continue; }
      if (nearSet.has(c) && b.s !== BST.BUILDING && (!api.hasModel || api.hasModel(b))) continue;
      const D = b.civic ? data.byId[b.kind] : null;
      const key = b.civic ? 'civic' : b.kind, row = ROW[key] ?? 3, age = Math.min(3, b.age || 0);
      const pal = PALETTE[key][age], seed = b.seed || b.id;
      const col = c3.set(pal[Math.floor(hash01(seed, 1, 2) * pal.length)]).clone();
      const rcol = new THREE.Color(ROOF_TINT[key][Math.floor(hash01(seed, 3, 4) * ROOF_TINT[key].length)]);
      if (b.s === BST.ABANDONED) { col.multiplyScalar(0.45); rcol.multiplyScalar(0.5); }
      if (b.s === BST.FIRE) { col.lerp(new THREE.Color('#ff5a1a'), 0.55); rcol.set('#3a2a22'); }
      const lit = b.s === BST.OK && b.pw ? (key === 'res' ? 0.55 : key === 'ind' ? 0.18 : 0.7) + hash01(seed, 9, 9) * 0.3 : 0;
      const y0 = b.y * YS - 0.04, m = 0.06;
      let x0 = b.x + m, z0 = b.z + m, x1 = b.x + b.w - m, z1 = b.z + b.d - m;
      if (b.s === BST.BUILDING) {
        const h = Math.max(0.12, (b.st || 1) * FLOOR * 0.45);
        box(x0, z0, x1, z1, y0, y0 + h, SCAFFOLD, SCAFFOLD, new THREE.Color('#ffffff'), new THREE.Color('#ffffff'), 0);
        continue;
      }
      if (b.civic) {
        const def = CIVIC[b.kind] || CIVIC._;
        const h = def.h;
        if (def.green) { face([[b.x, y0 + 0.06, b.z + b.d], [b.x + b.w, y0 + 0.06, b.z + b.d], [b.x, y0 + 0.06, b.z], [b.x + b.w, y0 + 0.06, b.z]], [0, 1, 0], [[0, 0], [b.w, 0], [0, b.d], [b.w, b.d]], GREEN, new THREE.Color('#ffffff'), 0); }
        else face([[b.x, y0 + 0.05, b.z + b.d], [b.x + b.w, y0 + 0.05, b.z + b.d], [b.x, y0 + 0.05, b.z], [b.x + b.w, y0 + 0.05, b.z]], [0, 1, 0], [[0, 0], [b.w, 0], [0, b.d], [b.w, b.d]], PAD, new THREE.Color('#ffffff'), 0);
        if (h > 0) {
          const inset = def.inset ?? 0.18;
          const ccol = new THREE.Color(def.col || pal[0]);
          if (b.s === BST.FIRE) ccol.lerp(new THREE.Color('#ff5a1a'), 0.55);
          box(b.x + inset, b.z + inset, b.x + b.w - inset, b.z + b.d - inset, y0, y0 + h, WALL(3, age), ROOF(3, age), ccol, new THREE.Color(def.roof || '#8a8c90'), lit);
          if (def.stack) for (let k = 0; k < def.stack; k++) { const sx = b.x + b.w * (0.3 + 0.4 * k / Math.max(1, def.stack - 1)), sz = b.z + b.d * 0.3; box(sx - 0.12, sz - 0.12, sx + 0.12, sz + 0.12, y0, y0 + h * 2.6, PAD, PAD, new THREE.Color('#a49e96'), new THREE.Color('#3a3634'), 0); }
          if (def.tower) { const cx = b.x + b.w / 2, cz = b.z + b.d / 2; box(cx - 0.08, cz - 0.08, cx + 0.08, cz + 0.08, y0, y0 + def.tower, PAD, PAD, new THREE.Color('#e8e8e4'), new THREE.Color('#e8e8e4'), 0); box(cx - 0.3, cz - 0.3, cx + 0.3, cz + 0.3, y0 + def.tower, y0 + def.tower + 0.3, PAD, ROOF(3, age), new THREE.Color(def.col || '#cfd8dc'), new THREE.Color('#8ab0c8'), 0); }
        }
        continue;
      }
      // zoned buildings
      const H = Math.max(1, b.st || 1) * FLOOR;
      if (key === 'res' && b.lvl === 1 && age < 2) {
        // a house in its yard with a pitched roof
        const hw = 0.3 + hash01(seed, 5, 1) * 0.08, cx = b.x + 0.5, cz = b.z + 0.5;
        const alongX = (b.rot & 1) === 0;
        box(cx - hw, cz - hw * 0.85, cx + hw, cz + hw * 0.85, y0, y0 + H * 0.9, WALL(0, age), ROOF(0, age), col, rcol, lit);
        gable(cx - hw - 0.03, cz - hw * 0.85 - 0.03, cx + hw + 0.03, cz + hw * 0.85 + 0.03, y0 + H * 0.9, 0.2, ROOF(0, age), rcol, alongX);
        continue;
      }
      if (key === 'ind') {
        box(x0, z0, x1, z1, y0, y0 + H * 1.3, WALL(2, age), ROOF(2, age), col, rcol, lit);
        if (b.lvl >= 2 && age < 2) { const sx = x0 + 0.2, sz = z0 + 0.2; box(sx - 0.07, sz - 0.07, sx + 0.07, sz + 0.07, y0, y0 + H * 1.3 + 0.7, PAD, PAD, new THREE.Color('#9a8e82'), new THREE.Color('#2e2a28'), 0); }
        continue;
      }
      // apartments, shops, offices, towers: a setback crown on tall ones
      if (b.st > 10) {
        const cut = y0 + H * 0.72, ins = Math.min(0.28, (x1 - x0) * 0.15);
        box(x0, z0, x1, z1, y0, cut, WALL(row, age), ROOF(row, age), col, rcol, lit);
        box(x0 + ins, z0 + ins, x1 - ins, z1 - ins, cut, y0 + H, WALL(row, age), ROOF(row, age), col, rcol, lit);
        if (b.st > 24) { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; box(cx - 0.03, cz - 0.03, cx + 0.03, cz + 0.03, y0 + H, y0 + H + 0.6, PAD, PAD, new THREE.Color('#d0d0d0'), new THREE.Color('#ff4040'), 0); }
      } else box(x0, z0, x1, z1, y0, y0 + H, WALL(row, age), ROOF(row, age), col, rcol, lit);
      if (b.st >= 3) { const cx = x0 + (x1 - x0) * 0.3, cz = z0 + (z1 - z0) * 0.65; box(cx - 0.1, cz - 0.08, cx + 0.1, cz + 0.08, y0 + H, y0 + H + 0.08, PAD, PAD, new THREE.Color('#c8c8c8'), new THREE.Color('#a0a0a0'), 0); }
    }
    if (meshes[c]) { group.remove(meshes[c]); meshes[c].geometry.dispose(); meshes[c] = null; }
    if (!I.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setAttribute('aCell', new THREE.Float32BufferAttribute(CEL, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(COL, 3));
    g.setIndex(I); g.computeBoundingSphere();
    const msh = new THREE.Mesh(g, mat); msh.castShadow = true; msh.receiveShadow = true; msh.userData.chunk = c;
    meshes[c] = msh; group.add(msh);
  }

  const chunkFor = b => Math.floor(b.z / CHUNK) * CN + Math.floor(b.x / CHUNK);
  function sync(ids) {
    const dirty = new Set();
    for (const id of ids) {
      const old = chunkOf.get(id);
      if (old !== undefined) dirty.add(old);
      const b = mirror.buildings[id];
      if (b) { const c = chunkFor(b); chunkOf.set(id, c); dirty.add(c); } else chunkOf.delete(id);
    }
    for (const c of dirty) build(c);
    return dirty;
  }
  sync(Object.keys(mirror.buildings).map(Number));
  function setNear(c, on) { if (on === nearSet.has(c)) return; if (on) nearSet.add(c); else nearSet.delete(c); build(c); }
  const api = { group, sync, build, setNear, uniforms: U, material: mat, meshes, chunkOf, hasModel: null };
  return api;
}

// how each placed building looks as a block until its City Kit model is drawn
const CIVIC = {
  _: { h: 0.5 },
  townhall: { h: 0.9, col: '#e8dcc0', roof: '#5a7a9a', tower: 1.6 },
  plaza: { h: 0, green: false },
  park: { h: 0, green: true },
  stadium: { h: 0.7, col: '#d8d8d8', roof: '#5aa05a', inset: 0.25 },
  power_coal: { h: 0.9, col: '#8c8478', roof: '#4a4440', stack: 2 },
  power_gas: { h: 0.6, col: '#a8a8a0', roof: '#6a6c70', stack: 1 },
  power_wind: { h: 0, tower: 2.2, col: '#f2f2f0' },
  power_hydro: { h: 0.8, col: '#b4b0a8', roof: '#707478' },
  power_solar: { h: 0.06, col: '#2a3a5c', roof: '#2a3a5c', inset: 0.1 },
  power_fusion: { h: 1.0, col: '#e8eef4', roof: '#8ac8e8' },
  water_pump: { h: 0.35, col: '#7aa0c0', roof: '#4a6a8a' },
  water_tower: { h: 0, tower: 1.4, col: '#a8c4d8' },
  water_works: { h: 0.4, col: '#8fb0c8', roof: '#3f7fa8', inset: 0.08 },
  fire: { h: 0.55, col: '#c84a3a', roof: '#6a6a6a' },
  fire_hq: { h: 0.75, col: '#c84a3a', roof: '#5a5c60', tower: 1.5 },
  clinic: { h: 0.5, col: '#f0f0f0', roof: '#c85050' },
  hospital: { h: 1.2, col: '#f0f2f4', roof: '#c85050' },
  school: { h: 0.5, col: '#d8b47a', roof: '#7a5a3a' },
  university: { h: 0.9, col: '#c8a880', roof: '#6a4a3a', tower: 1.6 },
  lab: { h: 0.7, col: '#e4e8ec', roof: '#5aa0c8' },
  bus_depot: { h: 0.45, col: '#d8c060', roof: '#6a6a6a' },
  ferry: { h: 0.25, col: '#c8b48a', roof: '#3a6a8a', inset: 0.1 },
  airport: { h: 0.4, col: '#d0d4d8', roof: '#8a8c90', tower: 1.2 },
  vertiport: { h: 0.3, col: '#e0e8f0', roof: '#5aa0c8' },
  landmark_expo: { h: 1.4, col: '#f4f0e0', roof: '#d8a840' },
  landmark_elevator: { h: 1.2, col: '#d0d8f0', roof: '#8a8cf0', tower: 9 },
};
