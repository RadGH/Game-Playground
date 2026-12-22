// Ages (Railbloom) — textures and materials. Every surface of an age building is textured (lessons rule 77): walls are
// code-painted facades (8 bays × 8 storeys per picture, with a matching "lights" picture of the lit windows for night),
// roofs and grounds are code-painted surfaces (roof tiles, membranes, solar cells, sedum, lawn, paving, parking…).
//
// UVs are in WORLD units (ages-shapes.js): a material carries userData.su / sv — how many units one repeat of its
// picture covers — so one material serves every building size, and materials stay few and SHARED (instancing: the
// game draws one InstancedMesh per model variant × material). Everything is cached by its spec.
//
// Night: a material with userData.glow is a light (lit windows through emissiveMap, neon, beacons, signs).
// userData.baseEmissive is its full-night strength, userData.dayGlow how much of it shows by day. setAgeNight(k)
// (k 0 = noon … 1 = night) sets every age material's emissiveIntensity from those, once, for the whole city.
import * as THREE from 'three';
import { rng } from './rng.js';
import { FLOOR } from '../iso.js';
import { facade as cyberFacade, shade, STYLES } from './materials.js';

const cache = new Map();
const cached = (k, make) => { if (!cache.has(k)) cache.set(k, make()); return cache.get(k); };
/** Every material the ages module has made (the game can walk it; setAgeNight uses it). */
export const AGE_MATS = new Set();

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function toTex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) || 1; };

// ---------------------------------------------------------------------------------------------------------------
// Facades: 256 × 256, 8 × 8 cells of 32 px. su = 8 bays × bay width, sv = 8 storeys.
// ---------------------------------------------------------------------------------------------------------------
const C = 32, N = 8, S = C * N;

/** Paint a wall pattern over the whole picture. */
function wallPattern(g, pattern, wall, R) {
  g.fillStyle = wall; g.fillRect(0, 0, S, S);
  if (pattern === 'brick') {
    for (let y = 0, row = 0; y < S; y += 4, row++) {
      for (let x = (row % 2) * -4; x < S; x += 8) { g.fillStyle = shade(wall, R.range(-0.1, 0.08)); g.fillRect(x, y, 7, 3); }
      g.fillStyle = shade(wall, 0.32); g.fillRect(0, y + 3, S, 1);
    }
  } else if (pattern === 'stone') {
    for (let y = 0, row = 0; y < S; y += 8, row++) {
      for (let x = (row % 2) * -8; x < S; x += 16) { g.fillStyle = shade(wall, R.range(-0.07, 0.06)); g.fillRect(x, y, 15, 7); }
      g.fillStyle = shade(wall, -0.18); g.fillRect(0, y + 7, S, 1);
    }
  } else if (pattern === 'siding') {
    for (let y = 0; y < S; y += 4) { g.fillStyle = shade(wall, -0.16); g.fillRect(0, y + 3, S, 1); g.fillStyle = shade(wall, 0.08); g.fillRect(0, y, S, 1); }
  } else if (pattern === 'metal') {
    for (let x = 0; x < S; x += 4) { g.fillStyle = shade(wall, 0.12); g.fillRect(x, 0, 2, S); g.fillStyle = shade(wall, -0.12); g.fillRect(x + 2, 0, 1, S); }
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(90,50,30,${R.range(0.05, 0.16)})`; g.fillRect(R.int(0, S), R.int(0, S), R.int(2, 6), R.int(8, 30)); }   // weathering streaks
  } else if (pattern === 'timber') {
    for (let x = 0; x < S;) { const bw = R.int(3, 6); g.fillStyle = shade(wall, R.range(-0.14, 0.1)); g.fillRect(x, 0, bw - 1, S); g.fillStyle = shade(wall, -0.35); g.fillRect(x + bw - 1, 0, 1, S); x += bw; }
  } else if (pattern === 'concrete' || pattern === 'white' || pattern === 'render') {
    const k = pattern === 'render' ? 0.06 : 0.04;
    for (let i = 0; i < 900; i++) { g.fillStyle = shade(wall, R.range(-k, k)); g.fillRect(R.int(0, S), R.int(0, S), 2, 2); }
    if (pattern !== 'render') { g.fillStyle = shade(wall, pattern === 'white' ? -0.07 : -0.13); for (let i = 0; i < S; i += C) { g.fillRect(i, 0, 1, S); g.fillRect(0, i + C - 1, S, 1); } }
  }
}
function glassFill(g, x, y, w, h, glass, sky, t) {
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, shade(sky, t)); gr.addColorStop(0.55, shade(glass, t)); gr.addColorStop(1, shade(glass, t - 0.14));
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
/** Window rectangles in a cell (col, row): [[x, y, w, h, round?], …]. */
function windowsIn(win, col, row) {
  const x = col * C, y = row * C;
  switch (win) {
    case 'house': return col % 2 ? [] : [[x + 7, y + 8, 18, 16]];
    case 'punched': return [[x + 8, y + 7, 16, 17]];
    case 'balcony': return [[x + 4, y + 4, 24, 21]];
    case 'tall': return [[x + 5, y + 3, 22, 26]];
    case 'ribbon': return [[x, y + 9, C, 14]];
    case 'curtain': return [[x + 1, y + 1, C - 2, C - 4]];
    case 'round': return [[x + 5, y + 3, 22, 17, true]];
    case 'high': return [[x + 2, y + 4, 28, 7]];
    case 'arch': return [[x + 10, y + 5, 12, 21, 'arch']];
    case 'shop': return [[x + 2, y + 11, 28, 19]];
    default: return [];
  }
}
const WARM = ['#ffd98a', '#ffe7b0', '#ffc878', '#fff0cc'];
const COOL = ['#d6e4f2', '#bcd4ec', '#f6e6c6', '#c6e6da'];

/**
 * A facade material. spec: { wall, pattern, win, glass, sky, frame, lit (share lit at night), bay (units), band
 * (awning / planting colour), lights ('warm' | 'cool') }.
 */
export function facadeMat(spec) {
  const s = { pattern: 'render', win: 'punched', glass: '#3c6382', sky: '#a9c8e0', frame: '#f2f0ea', lit: 0.4, bay: 0.18, lights: 'warm', ...spec };
  const key = 'fac:' + JSON.stringify(s);
  return cached(key, () => {
    const R = rng(hash(key));
    const lit = []; for (let i = 0; i < N * N; i++) lit.push(R() < s.lit ? R.pick(s.lights === 'cool' ? COOL : WARM) : null);
    const tints = Array.from({ length: N * N }, () => R.range(-0.1, 0.1));
    const map = canvas(S, S), lights = canvas(S / 4, S / 4);
    const g = map.getContext('2d'), l = lights.getContext('2d');
    l.fillStyle = '#000'; l.fillRect(0, 0, S / 4, S / 4); l.scale(0.25, 0.25);
    if (s.pattern === 'glass') {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) glassFill(g, c * C, r * C, C, C, s.glass, s.sky, tints[r * N + c]);
    } else wallPattern(g, s.pattern, s.wall, R);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const i = r * N + c;
      if (s.win === 'shop') {   // awning stripes over a display window, a door every fourth bay
        g.fillStyle = (c % 2) ? '#f4f1ea' : s.band || '#c0392b'; g.fillRect(c * C, r * C + 2, C, 7);
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(c * C, r * C + 9, C, 2);
      }
      if (s.win === 'round' && s.band) {   // a planting band under each row of windows: the vertical garden
        for (let k = 0; k < 10; k++) { g.fillStyle = shade(s.band, R.range(-0.25, 0.2)); g.beginPath(); g.arc(c * C + R.range(0, C), r * C + R.range(24, 31), R.range(2, 4.5), 0, 7); g.fill(); }
      }
      for (const [x, y, w, h, kind] of windowsIn(s.win, c, r)) {
        // frame, glass, sill
        if (s.win !== 'curtain' && s.win !== 'ribbon') {
          g.fillStyle = s.frame;
          if (kind === true) { roundRect(g, x - 2, y - 2, w + 4, h + 4, 7); g.fill(); } else g.fillRect(x - 2, y - 2, w + 4, h + 4);
        }
        if (kind === true) { g.save(); roundRect(g, x, y, w, h, 6); g.clip(); glassFill(g, x, y, w, h, s.glass, s.sky, tints[i]); g.restore(); }
        else if (kind === 'arch') { glassFill(g, x, y, w, h, s.glass, s.sky, tints[i]); g.fillStyle = s.frame; g.fillRect(x + w / 2 - 1, y, 2, h); }
        else glassFill(g, x, y, w, h, s.glass, s.sky, tints[i]);
        if (s.win === 'house' || s.win === 'punched') { g.fillStyle = s.frame; g.fillRect(x + w / 2 - 1, y, 2, h); g.fillRect(x, y + h / 2 - 1, w, 2); g.fillStyle = shade(s.frame, -0.25); g.fillRect(x - 3, y + h + 2, w + 6, 2); }
        if (s.win === 'balcony') { g.fillStyle = 'rgba(30,36,44,0.55)'; g.fillRect(x - 4, y + h - 7, w + 8, 2); for (let k = 0; k < 7; k++) g.fillRect(x - 3 + k * 5, y + h - 7, 1, 9); g.fillStyle = shade(s.frame, -0.1); g.fillRect(x - 4, y + h + 2, w + 8, 3); }
        if (s.win === 'ribbon') { g.fillStyle = s.frame; for (let k = 0; k < C; k += 16) g.fillRect(x + k, y, 1, h); }
        if (s.win === 'curtain') { g.fillStyle = s.frame; g.fillRect(x - 1, y + h, C, 3); g.fillRect(x + C / 2 - 1, y, 1, h); }
        if (s.win === 'shop' && c % 4 === 1) { g.fillStyle = '#2c3138'; g.fillRect(x + 9, y + 3, 10, h - 3); }
        if (s.win === 'tall') { g.fillStyle = s.frame; g.fillRect(x, y + 17, w, 1); }
        // night
        const on = s.win === 'shop' ? (R() < 0.85 ? R.pick(WARM) : null) : lit[i];
        if (on) {
          l.fillStyle = on;
          if (kind === true) { roundRect(l, x, y, w, h, 6); l.fill(); } else l.fillRect(x, y, w, h);
        }
      }
      if (s.win === 'curtain' || s.win === 'ribbon' || s.pattern === 'glass') { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(c * C, r * C + C - 2, C, 2); }
    }
    const m = new THREE.MeshStandardMaterial({
      map: toTex(map), emissiveMap: toTex(lights), emissive: '#ffffff', emissiveIntensity: 1,
      roughness: s.pattern === 'glass' ? 0.3 : 0.75, metalness: s.pattern === 'glass' || s.pattern === 'metal' ? 0.35 : 0.05,
    });
    return register(m, { su: N * s.bay, sv: N * FLOOR, glow: s.win !== 'none', dayGlow: 0, baseEmissive: 0.85 });
  });
}

/** City Kit's own cyber facades (materials.js facade()) — the Neon Age's walls — as a world-UV material. */
export function cyberMat(style, kind = 'grid', seed = 1, lit = 0.45) {
  return cached(`cyb:${style}:${kind}:${seed % 6}:${lit}`, () => {
    const { map, lights } = cyberFacade(style, kind, seed, lit);
    const m = new THREE.MeshStandardMaterial({ map, emissiveMap: lights, emissive: '#ffffff', emissiveIntensity: 1, metalness: 0.35, roughness: 0.45 });
    return register(m, { su: 8 * 0.18, sv: 8 * FLOOR, glow: true, dayGlow: 0, baseEmissive: 0.9 });
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Surfaces (roofs, ground, props): 128 × 128.
// ---------------------------------------------------------------------------------------------------------------
const Q = 128;
const SURF = {
  // id: [world size of one repeat, painter(g, color, R), { metal, rough, fit? }]
  tiles: [0.36, (g, c, R) => {   // roof tiles: rows parallel to the ridge (constant v), each tile shaded top → bottom
    for (let y = 0, row = 0; y < Q; y += 8, row++) for (let x = (row % 2) * -5; x < Q; x += 10) {
      const t = shade(c, R.range(-0.12, 0.1)); const gr = g.createLinearGradient(0, y, 0, y + 8);
      gr.addColorStop(0, shade(t, 0.12)); gr.addColorStop(1, shade(t, -0.18)); g.fillStyle = gr; g.fillRect(x, y, 9, 7);
      g.fillStyle = shade(c, -0.45); g.fillRect(x, y + 7, 10, 1);
    }
  }],
  slate: [0.3, (g, c, R) => {
    for (let y = 0, row = 0; y < Q; y += 6, row++) for (let x = (row % 2) * -4; x < Q; x += 8) { g.fillStyle = shade(c, R.range(-0.1, 0.1)); g.fillRect(x, y, 7, 5); g.fillStyle = shade(c, -0.4); g.fillRect(x, y + 5, 8, 1); }
  }],
  seam: [0.5, (g, c, R) => {    // standing-seam metal: seams run down the slope (constant u)
    g.fillStyle = c; g.fillRect(0, 0, Q, Q);
    for (let x = 0; x < Q; x += 8) { g.fillStyle = shade(c, 0.22); g.fillRect(x, 0, 1, Q); g.fillStyle = shade(c, -0.2); g.fillRect(x + 1, 0, 1, Q); }
    for (let i = 0; i < 200; i++) { g.fillStyle = shade(c, R.range(-0.05, 0.05)); g.fillRect(R.int(0, Q), R.int(0, Q), 3, 3); }
  }, { metal: 0.45, rough: 0.5 }],
  flat: [1, (g, c, R) => {      // membrane roof: seams + gravel speckle
    g.fillStyle = c; g.fillRect(0, 0, Q, Q);
    for (let i = 0; i < 1400; i++) { g.fillStyle = shade(c, R.range(-0.14, 0.12)); g.fillRect(R.int(0, Q), R.int(0, Q), 1, 1); }
    g.fillStyle = shade(c, -0.12); for (let i = 0; i < Q; i += 32) { g.fillRect(i, 0, 1, Q); g.fillRect(0, i, Q, 1); }
  }],
  solar: [0.32, (g, c) => {     // panels: silver frames around blue cells
    g.fillStyle = '#c9d0d6'; g.fillRect(0, 0, Q, Q);
    for (let py = 0; py < Q; py += 64) for (let px = 0; px < Q; px += 32) {
      const gr = g.createLinearGradient(px, py, px + 32, py + 64); gr.addColorStop(0, shade(c, 0.18)); gr.addColorStop(1, shade(c, -0.15));
      g.fillStyle = gr; g.fillRect(px + 2, py + 2, 28, 60);
      g.fillStyle = 'rgba(200,220,255,0.28)'; for (let k = 1; k < 4; k++) g.fillRect(px + 2 + k * 7, py + 2, 1, 60); for (let k = 1; k < 8; k++) g.fillRect(px + 2, py + 2 + k * 7.5, 28, 1);
    }
  }, { metal: 0.5, rough: 0.3 }],
  sedum: [0.7, (g, c, R) => {   // green roof
    g.fillStyle = c; g.fillRect(0, 0, Q, Q);
    for (let i = 0; i < 500; i++) { g.fillStyle = shade(R.pick([c, '#8fb34a', '#5f8f3e', '#b5a24a', '#7aa85a']), R.range(-0.15, 0.1)); g.beginPath(); g.arc(R.range(0, Q), R.range(0, Q), R.range(1.5, 4), 0, 7); g.fill(); }
  }],
  lawn: [1.2, (g, c, R) => {
    for (let x = 0; x < Q; x += 16) { g.fillStyle = shade(c, (x / 16) % 2 ? 0.05 : -0.04); g.fillRect(x, 0, 16, Q); }
    for (let i = 0; i < 900; i++) { g.fillStyle = shade(c, R.range(-0.16, 0.12)); g.fillRect(R.int(0, Q), R.int(0, Q), 1, 2); }
  }],
  paving: [0.5, (g, c, R) => {
    for (let y = 0; y < Q; y += 16) for (let x = 0; x < Q; x += 16) { g.fillStyle = shade(c, R.range(-0.07, 0.06)); g.fillRect(x, y, 15, 15); g.fillStyle = shade(c, -0.25); g.fillRect(x + 15, y, 1, 16); g.fillRect(x, y + 15, 16, 1); }
  }],
  asphalt: [1.25, (g, c, R) => {  // a parking lot: two rows of bays and an aisle
    g.fillStyle = c; g.fillRect(0, 0, Q, Q);
    for (let i = 0; i < 1200; i++) { g.fillStyle = shade(c, R.range(-0.12, 0.12)); g.fillRect(R.int(0, Q), R.int(0, Q), 1, 1); }
    g.fillStyle = '#e8e6dc'; for (let x = 0; x < Q; x += 16) { g.fillRect(x, 4, 2, 40); g.fillRect(x, 84, 2, 40); }
  }],
  road: [0.5, (g, c, R) => {
    g.fillStyle = c; g.fillRect(0, 0, Q, Q);
    for (let i = 0; i < 900; i++) { g.fillStyle = shade(c, R.range(-0.1, 0.1)); g.fillRect(R.int(0, Q), R.int(0, Q), 1, 1); }
    g.fillStyle = '#e9e4cf'; for (let x = 0; x < Q; x += 32) g.fillRect(x, 62, 18, 4);   // centre dashes along u
    g.fillRect(0, 6, Q, 2); g.fillRect(0, 120, Q, 2);
  }],
  leaf: [0.32, (g, c, R) => {   // canopies and hedges: leaf clumps, light above, dark below
    g.fillStyle = shade(c, -0.25); g.fillRect(0, 0, Q, Q);
    for (let i = 0; i < 260; i++) { const y = R.range(0, Q); g.fillStyle = shade(c, R.range(-0.2, 0.25)); g.beginPath(); g.arc(R.range(0, Q), y, R.range(3, 8), 0, 7); g.fill(); }
  }],
  bark: [0.2, (g, c, R) => { g.fillStyle = c; g.fillRect(0, 0, Q, Q); for (let x = 0; x < Q; x += 3) { g.fillStyle = shade(c, R.range(-0.25, 0.15)); g.fillRect(x, 0, 2, Q); } }],
  wood: [0.3, (g, c, R) => {    // deck boards / fences
    for (let y = 0; y < Q; y += 8) { g.fillStyle = shade(c, R.range(-0.1, 0.1)); g.fillRect(0, y, Q, 7); g.fillStyle = shade(c, -0.4); g.fillRect(0, y + 7, Q, 1); for (let k = 0; k < 6; k++) { g.fillStyle = shade(c, -0.12); g.fillRect(R.int(0, Q), y + R.int(1, 5), R.int(8, 30), 1); } }
  }],
  water: [1, (g, c, R) => {
    const gr = g.createLinearGradient(0, 0, Q, Q); gr.addColorStop(0, shade(c, 0.12)); gr.addColorStop(1, shade(c, -0.1)); g.fillStyle = gr; g.fillRect(0, 0, Q, Q);
    g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 1.5; for (let i = 0; i < 40; i++) { const x = R.range(0, Q), y = R.range(0, Q); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 5, y - 3, x + 10, y); g.stroke(); }
  }, { metal: 0.3, rough: 0.12 }],
  steel: [0.4, (g, c, R) => {   // plant: panel lines + rivets
    g.fillStyle = c; g.fillRect(0, 0, Q, Q);
    for (let i = 0; i < 300; i++) { g.fillStyle = shade(c, R.range(-0.08, 0.08)); g.fillRect(R.int(0, Q), R.int(0, Q), 4, 2); }
    g.fillStyle = shade(c, -0.22); for (let i = 0; i < Q; i += 32) { g.fillRect(i, 0, 1, Q); g.fillRect(0, i, Q, 1); }
    g.fillStyle = shade(c, 0.25); for (let y = 4; y < Q; y += 32) for (let x = 4; x < Q; x += 8) g.fillRect(x, y, 1, 1);
  }, { metal: 0.25, rough: 0.55 }],
  conc: [0.5, (g, c, R) => {    // board-formed concrete with tie holes and a few stains
    g.fillStyle = c; g.fillRect(0, 0, Q, Q);
    for (let y = 0; y < Q; y += 16) for (let x = 0; x < Q; x += 32) { g.fillStyle = shade(c, R.range(-0.05, 0.05)); g.fillRect(x, y, 31, 15); g.fillStyle = shade(c, -0.25); g.fillRect(x + 6, y + 7, 2, 2); g.fillRect(x + 24, y + 7, 2, 2); }
    for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(40,40,40,0.08)'; g.fillRect(R.int(0, Q), R.int(0, Q), R.int(3, 8), R.int(20, 60)); }
  }],
  hvac: [1, (g, c) => {         // the top of an AC unit / chiller: a fan in a grille (fit: one per face)
    g.fillStyle = c; g.fillRect(0, 0, Q, Q); g.fillStyle = shade(c, -0.25); g.fillRect(4, 4, Q - 8, Q - 8);
    g.fillStyle = '#2a2f35'; g.beginPath(); g.arc(Q / 2, Q / 2, Q * 0.36, 0, 7); g.fill();
    g.strokeStyle = shade(c, 0.1); g.lineWidth = 3; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(Q / 2, Q / 2, 8 + k * 8, 0, 7); g.stroke(); }
    g.fillStyle = shade(c, 0.1); g.fillRect(Q / 2 - 2, 14, 4, Q - 28); g.fillRect(14, Q / 2 - 2, Q - 28, 4);
  }, { fit: true, metal: 0.5, rough: 0.5 }],
  pad: [1, (g) => {             // helipad / landing pad marking: ring + cross, no letters
    g.fillStyle = '#3a3f46'; g.fillRect(0, 0, Q, Q);
    g.strokeStyle = '#f2c230'; g.lineWidth = 6; g.beginPath(); g.arc(Q / 2, Q / 2, Q * 0.4, 0, 7); g.stroke();
    g.fillStyle = '#f4f4f0'; g.fillRect(Q / 2 - 6, Q * 0.25, 12, Q * 0.5); g.fillRect(Q * 0.25, Q / 2 - 6, Q * 0.5, 12);
  }, { fit: true }],
  field: [1, (g) => {           // a sports pitch inside a running track (stadiums, schools): fit
    g.fillStyle = '#b5523e'; g.fillRect(0, 0, Q, Q);
    g.fillStyle = '#4f9a48'; roundRect(g, 14, 14, Q - 28, Q - 28, 26); g.fill();
    for (let x = 18; x < Q - 18; x += 12) { g.fillStyle = (x / 12) % 2 ? '#56a34e' : '#4a9244'; g.fillRect(x, 18, 12, Q - 36); }
    g.strokeStyle = '#f4f4f0'; g.lineWidth = 2; g.strokeRect(24, 28, Q - 48, Q - 56); g.beginPath(); g.moveTo(Q / 2, 28); g.lineTo(Q / 2, Q - 28); g.stroke();
    g.beginPath(); g.arc(Q / 2, Q / 2, 12, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1; roundRect(g, 6, 6, Q - 12, Q - 12, 34); g.stroke(); roundRect(g, 10, 10, Q - 20, Q - 20, 30); g.stroke();
  }, { fit: true }],
  runway: [1, (g) => {          // u along the runway, v across it (fit across)
    g.fillStyle = '#3b3f45'; g.fillRect(0, 0, Q, Q);
    g.fillStyle = '#f2f2ee'; g.fillRect(0, 10, Q, 3); g.fillRect(0, Q - 13, Q, 3);
    for (let x = 0; x < Q; x += 32) g.fillRect(x, Q / 2 - 2, 18, 4);
  }, { fitV: true }],
  clock: [1, (g) => {           // a clock face with ticks only (no numerals)
    g.fillStyle = '#5a4630'; g.fillRect(0, 0, Q, Q); g.fillStyle = '#f2ead2'; g.beginPath(); g.arc(Q / 2, Q / 2, Q * 0.42, 0, 7); g.fill();
    g.fillStyle = '#2a2a2a'; for (let k = 0; k < 12; k++) { g.save(); g.translate(Q / 2, Q / 2); g.rotate(k * Math.PI / 6); g.fillRect(-2, -Q * 0.38, 4, 10); g.restore(); }
    g.lineWidth = 5; g.strokeStyle = '#2a2a2a'; g.beginPath(); g.moveTo(Q / 2, Q / 2); g.lineTo(Q / 2, Q * 0.2); g.moveTo(Q / 2, Q / 2); g.lineTo(Q * 0.7, Q / 2); g.stroke();
  }, { fit: true }],
  crops: [0.4, (g, c, R) => {   // planted rows (farm floors, field strips)
    g.fillStyle = '#6b5038'; g.fillRect(0, 0, Q, Q);
    for (let y = 0; y < Q; y += 8) for (let x = 0; x < Q; x += 4) { g.fillStyle = shade(c, R.range(-0.2, 0.2)); g.beginPath(); g.arc(x + 2, y + 4, R.range(1.5, 3), 0, 7); g.fill(); }
  }],
};

/** A textured surface material: id from SURF, its base colour, options { metal, rough, glow (colour for a lit version) }. */
export function surf(id, color = '#9aa0a6', opts = {}) {
  const [su, paint, o = {}] = SURF[id];
  return cached(`surf:${id}:${color}:${JSON.stringify(opts)}`, () => {
    const R = rng(hash(id + color));
    const c = canvas(Q, Q); paint(c.getContext('2d'), color, R);
    const m = new THREE.MeshStandardMaterial({ map: toTex(c), metalness: opts.metal ?? o.metal ?? 0.05, roughness: opts.rough ?? o.rough ?? 0.85 });
    return register(m, { su: opts.su ?? su, sv: opts.su ?? su, fit: !!o.fit, fitV: !!o.fitV });
  });
}

/** Skylight / greenhouse / grow-light glazing: glass by day, glowing at night (lit = the night colour). */
export function glazing(glass = '#5d8fae', lit = '#ffe2a6', share = 0.7) {
  return cached(`glz:${glass}:${lit}:${share}`, () => {
    const R = rng(hash(glass + lit));
    const c = canvas(Q, Q), e = canvas(Q, Q), g = c.getContext('2d'), l = e.getContext('2d');
    g.fillStyle = '#d5dade'; g.fillRect(0, 0, Q, Q); l.fillStyle = '#000'; l.fillRect(0, 0, Q, Q);
    for (let y = 0; y < Q; y += 16) for (let x = 0; x < Q; x += 16) {
      glassFill(g, x + 1, y + 1, 14, 14, glass, '#cfe3f0', R.range(-0.08, 0.08));
      if (R() < share) { l.fillStyle = lit; l.fillRect(x + 1, y + 1, 14, 14); }
    }
    const m = new THREE.MeshStandardMaterial({ map: toTex(c), emissiveMap: toTex(e), emissive: '#ffffff', emissiveIntensity: 1, metalness: 0.3, roughness: 0.25 });
    return register(m, { su: 0.5, sv: 0.5, glow: true, dayGlow: 0, baseEmissive: 0.8 });
  });
}

/** Neon strips, beacons, lamps: a light, `dayGlow` of it showing by day. */
export function glow(color, dayGlow = 0.4, strength = 1) {
  return cached(`glow:${color}:${dayGlow}:${strength}`, () => {
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: strength, roughness: 0.4 });
    return register(m, { su: 1, sv: 1, glow: true, dayGlow, baseEmissive: strength });
  });
}

/** A word-free sign: holo (Neon Age: bars and glyph blocks on black) or board (Today: a painted shop board with shapes).
 *  Never letters or brand marks (lessons rule 7). fit: the picture covers each face once. */
export function signMat(kind, color, seed = 1) {
  return cached(`sign:${kind}:${color}:${seed % 3}`, () => {
    const R = rng((seed % 3) * 131 + 7);
    const c = canvas(128, 64), g = c.getContext('2d');
    if (kind === 'holo') {
      g.fillStyle = '#05070c'; g.fillRect(0, 0, 128, 64); g.fillStyle = color;
      for (let y = 8; y < 56; y += 14) { const n = R.int(2, 5); for (let k = 0; k < n; k++) g.fillRect(8 + k * 24, y, R.int(10, 20), 8); }
      g.strokeStyle = color; g.lineWidth = 3; g.strokeRect(3, 3, 122, 58);
    } else {
      g.fillStyle = color; g.fillRect(0, 0, 128, 64); g.fillStyle = shade(color, -0.35); g.fillRect(0, 56, 128, 8);
      g.fillStyle = '#fbf6e8'; g.beginPath(); g.arc(28, 28, 16, 0, 7); g.fill();                 // a round emblem
      g.fillStyle = shade(color, 0.45); for (let k = 0; k < 3; k++) g.fillRect(54, 14 + k * 12, R.int(40, 62), 6);   // abstract bars, not words
    }
    const t = toTex(c);
    const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 1, roughness: 0.5 });
    return register(m, { su: 1, sv: 1, fit: true, glow: true, dayGlow: kind === 'holo' ? 0.65 : 0.05, baseEmissive: kind === 'holo' ? 1 : 0.55 });
  });
}

function register(m, ud) { Object.assign(m.userData, ud); AGE_MATS.add(m); return m; }

/** Day → night for every age material at once: k = 0 (noon) … 1 (night). Lit windows show only by night, neon and
 *  holo signs a little by day. Call it whenever the game's clock moves the light (cheap: one loop over ~100 materials). */
export function setAgeNight(k) {
  for (const m of AGE_MATS) if (m.userData.glow) m.emissiveIntensity = m.userData.baseEmissive * (m.userData.dayGlow + (1 - m.userData.dayGlow) * k);
}

export { shade, STYLES };
