// Drive mini game models made in code, all textured from ONE painted canvas atlas (lessons 77): the civil rescue
// helicopter (red / white rescue livery, spinning main and tail rotors, a fire bucket and a rescue line), the hover car
// (Green Age on), the stranded hiker's tent and the hiker, plus the objective markers (a ring and a beam — lessons 67)
// and soft contact shadows. Every material is made once and kept (no rebuilds in play — lessons 29).
// Built in metres, then scaled into Railbloom's draw units by the caller (a tile is 16 m).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeCanvas } from '../render/canvas.js';

const C = 128, COLS = 4, ROWS = 4;                // atlas: 4 × 4 cells of 128 px
const CELL = { cabin: 0, boom: 1, cowl: 2, fin: 3, metal: 4, blade: 5, bucket: 6, hiker: 7, tent: 8, hbody: 9, hglass: 10, hglow: 11, rope: 12 };
let ATLAS = null;
function atlas() {
  if (ATLAS) return ATLAS;
  const cv = makeCanvas(C * COLS, C * ROWS), g = cv.getContext('2d');
  let s = 17; const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const cell = (k, f) => { g.save(); g.translate((k % COLS) * C, Math.floor(k / COLS) * C); g.beginPath(); g.rect(0, 0, C, C); g.clip(); f(g); g.restore(); };
  const grain = (a = 0.06, n = 260) => { for (let k = 0; k < n; k++) { g.fillStyle = `rgba(0,0,0,${rnd() * a})`; g.fillRect(rnd() * C, rnd() * C, 2, 2); } };
  const RED = '#c92a2a', WHITE = '#f2f1ec', GLASS = '#1d2a3a';
  // the cabin (sphere UVs: u around, 0.25 = the nose; v top → bottom)
  cell(CELL.cabin, g => {
    g.fillStyle = RED; g.fillRect(0, 0, C, C);
    g.fillStyle = WHITE; g.fillRect(0, 0, C, C * 0.14); g.fillRect(0, C * 0.56, C, C * 0.13);
    g.fillStyle = '#7a1414'; g.fillRect(0, C * 0.69, C, 3);
    const glass = (u0, u1, v0, v1) => { const gr = g.createLinearGradient(0, v0 * C, 0, v1 * C); gr.addColorStop(0, '#5f86a8'); gr.addColorStop(0.35, GLASS); gr.addColorStop(1, '#0f1824'); g.fillStyle = gr; g.fillRect(u0 * C, v0 * C, (u1 - u0) * C, (v1 - v0) * C); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(u0 * C + 3, v0 * C + 3, (u1 - u0) * C * 0.3, 3); };
    glass(0.13, 0.37, 0.16, 0.52);                     // the windscreen, wrapped round the nose
    glass(0.41, 0.53, 0.2, 0.47); glass(-0.03, 0.09, 0.2, 0.47); glass(0.97, 1.03, 0.2, 0.47);   // the side doors' windows
    g.strokeStyle = 'rgba(60,10,10,0.55)'; g.lineWidth = 1.5; for (const u of [0.4, 0.55, 0.1, 0.95]) { g.beginPath(); g.moveTo(u * C, C * 0.16); g.lineTo(u * C, C * 0.7); g.stroke(); }
    grain(0.05);
  });
  cell(CELL.boom, g => { g.fillStyle = WHITE; g.fillRect(0, 0, C, C); g.fillStyle = RED; for (let k = -2; k < 6; k++) { g.beginPath(); g.moveTo(0, k * 32); g.lineTo(C, k * 32 + 40); g.lineTo(C, k * 32 + 54); g.lineTo(0, k * 32 + 14); g.fill(); } grain(0.05); });
  cell(CELL.cowl, g => { g.fillStyle = '#e8e6e0'; g.fillRect(0, 0, C, C); g.fillStyle = '#6e7276'; for (let k = 0; k < 5; k++) g.fillRect(C * 0.3, C * (0.3 + k * 0.08), C * 0.4, 4); g.fillStyle = '#3a3c40'; g.fillRect(C * 0.42, C * 0.8, C * 0.16, C * 0.14); grain(0.05); });
  cell(CELL.fin, g => {
    g.fillStyle = RED; g.fillRect(0, 0, C, C);
    g.fillStyle = WHITE; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(C * 0.1, C * (0.2 + k * 0.22)); g.lineTo(C * 0.5, C * (0.05 + k * 0.22)); g.lineTo(C * 0.9, C * (0.2 + k * 0.22)); g.lineTo(C * 0.9, C * (0.28 + k * 0.22)); g.lineTo(C * 0.5, C * (0.13 + k * 0.22)); g.lineTo(C * 0.1, C * (0.28 + k * 0.22)); g.fill(); }
    g.font = '700 22px Outfit, Manrope, sans-serif'; g.textAlign = 'center'; g.fillStyle = WHITE; g.fillText('RB-07', C / 2, C * 0.93);
    grain(0.05);
  });
  cell(CELL.metal, g => { const gr = g.createLinearGradient(0, 0, 0, C); gr.addColorStop(0, '#b8bcc0'); gr.addColorStop(0.5, '#8a8e94'); gr.addColorStop(1, '#a4a8ae'); g.fillStyle = gr; g.fillRect(0, 0, C, C); for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.12})`; g.fillRect(0, rnd() * C, C, 1); } });
  cell(CELL.blade, g => { g.fillStyle = '#2b2e33'; g.fillRect(0, 0, C, C); g.fillStyle = '#f2c230'; g.fillRect(0, 0, C, C * 0.1); g.fillRect(0, C * 0.9, C, C * 0.1); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(C * 0.2, 0, C * 0.1, C); });
  cell(CELL.bucket, g => { g.fillStyle = '#e8762a'; g.fillRect(0, 0, C, C); g.fillStyle = '#2a2c30'; for (let k = 0; k < 4; k++) g.fillRect(0, k * 34 + 6, C, 3); g.fillStyle = '#ffd25a'; g.fillRect(0, C * 0.45, C, 8); grain(0.08); });
  cell(CELL.hiker, g => { g.fillStyle = '#e85a1a'; g.fillRect(0, 0, C, C * 0.55); g.fillStyle = '#2c4a7a'; g.fillRect(0, C * 0.55, C, C * 0.45); g.fillStyle = '#e8c4a0'; g.fillRect(0, 0, C, C * 0.14); g.fillStyle = '#f2d23a'; g.fillRect(0, C * 0.32, C, 5); grain(0.08); });
  cell(CELL.tent, g => { g.fillStyle = '#f08a24'; g.fillRect(0, 0, C, C); g.fillStyle = '#c4581a'; for (let k = 0; k < C; k += 32) g.fillRect(k, 0, 6, C); g.fillStyle = '#3a2a1a'; g.fillRect(C * 0.42, C * 0.55, C * 0.16, C * 0.45); grain(0.08); });
  cell(CELL.hbody, g => {
    const gr = g.createLinearGradient(0, 0, 0, C); gr.addColorStop(0, '#f6f8fb'); gr.addColorStop(0.6, '#dfe6ee'); gr.addColorStop(1, '#9aa6b4'); g.fillStyle = gr; g.fillRect(0, 0, C, C);
    g.fillStyle = '#2fd8e8'; g.fillRect(0, C * 0.55, C, 5); g.fillStyle = '#3fe0b0'; g.fillRect(0, C * 0.6, C, 2);
    g.strokeStyle = 'rgba(40,60,80,0.35)'; g.lineWidth = 1.5; for (const u of [0.12, 0.38, 0.62, 0.88]) { g.beginPath(); g.moveTo(u * C, C * 0.2); g.lineTo(u * C, C * 0.8); g.stroke(); }
  });
  cell(CELL.hglass, g => { const gr = g.createLinearGradient(0, 0, 0, C); gr.addColorStop(0, '#7fd8ff'); gr.addColorStop(0.4, '#1a3a5a'); gr.addColorStop(1, '#0b1a2a'); g.fillStyle = gr; g.fillRect(0, 0, C, C); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(C * 0.15, C * 0.12, C * 0.3, 4); });
  cell(CELL.hglow, g => { g.fillStyle = '#7ff6ff'; g.fillRect(0, 0, C, C); g.fillStyle = '#ffffff'; g.fillRect(0, C * 0.4, C, C * 0.2); });
  cell(CELL.rope, g => { g.fillStyle = '#d8d0b8'; g.fillRect(0, 0, C, C); g.fillStyle = '#9a9078'; for (let k = 0; k < C; k += 8) g.fillRect(0, k, C, 3); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false;
  ATLAS = t;
  return t;
}
/** Put a geometry's 0..1 UVs into one atlas cell (a small inset so the edges never bleed). */
function inCell(geo, k, wrapU = 1) {
  const uv = geo.getAttribute('uv'), cx = k % COLS, cy = Math.floor(k / COLS), e = 2 / C;
  for (let i = 0; i < uv.count; i++) {
    let u = uv.getX(i) * wrapU; u -= Math.floor(u * 0.9999);
    const v = uv.getY(i);
    uv.setXY(i, (cx + e + u * (1 - 2 * e)) / COLS, (cy + e + (1 - v) * (1 - 2 * e)) / ROWS);
  }
  return geo;
}
const prep = (geo, k, { s = [1, 1, 1], p = [0, 0, 0], r = [0, 0, 0] } = {}) => {
  const g = inCell(geo.index ? geo.toNonIndexed() : geo, k);
  g.scale(...s); g.rotateX(r[0]); g.rotateY(r[1]); g.rotateZ(r[2]); g.translate(...p);
  for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
  return g;
};

let MAT = null;
export function driveMaterial() {
  if (!MAT) MAT = new THREE.MeshStandardMaterial({ map: atlas(), roughness: 0.5, metalness: 0.12 });
  return MAT;
}

/** The civil rescue helicopter (metres; +z the nose, origin on the skids). userData: { rotor, tail, disc, bucket, line, hiker } */
export function buildHelicopter() {
  const mat = driveMaterial();
  const root = new THREE.Group(); root.name = 'rescue helicopter';
  const body = mergeGeometries([
    prep(new THREE.SphereGeometry(1, 28, 18), CELL.cabin, { s: [1.2, 1.18, 2.3], p: [0, 1.55, 0.5] }),
    prep(new THREE.CylinderGeometry(0.2, 0.52, 4.8, 14, 1, true), CELL.boom, { r: [-Math.PI / 2 + 0.06, 0, 0], p: [0, 1.95, -3.55] }),
    prep(new THREE.SphereGeometry(1, 18, 12), CELL.cowl, { s: [0.68, 0.46, 1.5], p: [0, 2.68, -0.35] }),
    prep(new THREE.BoxGeometry(0.14, 1.55, 1.05), CELL.fin, { r: [-0.35, 0, 0], p: [0, 2.55, -5.75] }),
    prep(new THREE.BoxGeometry(2.1, 0.08, 0.5), CELL.fin, { p: [0, 1.88, -4.7] }),
    prep(new THREE.CylinderGeometry(0.07, 0.07, 3.8, 8), CELL.metal, { r: [Math.PI / 2, 0, 0], p: [0.98, 0.07, 0.35] }),
    prep(new THREE.CylinderGeometry(0.07, 0.07, 3.8, 8), CELL.metal, { r: [Math.PI / 2, 0, 0], p: [-0.98, 0.07, 0.35] }),
    ...[[0.98, 1.2], [0.98, -0.5], [-0.98, 1.2], [-0.98, -0.5]].map(([x, z]) => prep(new THREE.CylinderGeometry(0.055, 0.055, 0.95, 6), CELL.metal, { r: [0, 0, x > 0 ? 0.42 : -0.42], p: [x * 0.82, 0.5, z] })),
    prep(new THREE.CylinderGeometry(0.2, 0.2, 0.45, 10), CELL.metal, { p: [0, 3.1, -0.2] }),
  ]);
  const hull = new THREE.Mesh(body, mat); hull.castShadow = true; hull.name = 'hull';
  root.add(hull);
  // main rotor: four blades on a hub (spins about y)
  const rotor = new THREE.Group(); rotor.position.set(0, 3.32, -0.2); rotor.name = 'main rotor';
  const blades = mergeGeometries([0, 1, 2, 3].map(k => prep(new THREE.BoxGeometry(0.34, 0.05, 5).translate(0, 0, 2.6), CELL.blade, { r: [0, k * Math.PI / 2, 0] })).concat([prep(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 12), CELL.metal, {})]));
  const bladesMesh = new THREE.Mesh(blades, mat); bladesMesh.castShadow = true;
  rotor.add(bladesMesh);
  // the blur of the turning rotor (a faint disc, one material made once)
  const discTex = (() => { const S = 128, cv = makeCanvas(S, S), g = cv.getContext('2d'); const gr = g.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S / 2); gr.addColorStop(0, 'rgba(40,44,50,0.0)'); gr.addColorStop(0.2, 'rgba(40,44,50,0.35)'); gr.addColorStop(0.9, 'rgba(60,64,70,0.28)'); gr.addColorStop(0.97, 'rgba(242,194,48,0.55)'); gr.addColorStop(1, 'rgba(242,194,48,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: discTex, transparent: true, depthWrite: false, opacity: 0.8, side: THREE.DoubleSide }));
  disc.position.set(0, 3.3, -0.2); disc.renderOrder = 4;
  root.add(rotor, disc);
  // tail rotor (spins about x) on the fin's left side
  const tail = new THREE.Group(); tail.position.set(0.16, 2.55, -5.85); tail.name = 'tail rotor';
  tail.add(new THREE.Mesh(mergeGeometries([prep(new THREE.BoxGeometry(0.06, 1.3, 0.2), CELL.blade, {}), prep(new THREE.BoxGeometry(0.06, 1.3, 0.2), CELL.blade, { r: [Math.PI / 2, 0, 0] })]), mat));
  root.add(tail);
  // the fire bucket on its line and the rescue line with the hiker (shown when the job needs them)
  const bucket = new THREE.Group(); bucket.name = 'bucket';
  bucket.add(new THREE.Mesh(prep(new THREE.CylinderGeometry(0.035, 0.035, 1, 5), CELL.rope, { p: [0, -0.5, 0] }), mat));
  const pail = new THREE.Mesh(prep(new THREE.CylinderGeometry(0.62, 0.45, 0.9, 14), CELL.bucket, { p: [0, -1.45, 0] }), mat); pail.castShadow = true;
  bucket.add(pail); bucket.position.set(0, 0.1, 0.4); bucket.visible = false;
  const line = new THREE.Mesh(prep(new THREE.CylinderGeometry(0.03, 0.03, 1, 5), CELL.rope, { p: [0, -0.5, 0] }), mat);
  line.position.set(0.9, 1.2, 0.7); line.visible = false;
  const hiker = buildHiker(); hiker.visible = false;
  root.add(bucket, line, hiker);
  root.userData = { rotor, tail, disc, bucket, line, hiker, length: 11.6, width: 2.6 };
  return root;
}

/** A person in a hiking jacket (metres, feet at 0). */
export function buildHiker() {
  const g = new THREE.Group(); g.name = 'hiker';
  const m = new THREE.Mesh(prep(new THREE.CapsuleGeometry(0.26, 1.1, 4, 10), CELL.hiker, { p: [0, 0.82, 0] }), driveMaterial());
  m.castShadow = true; g.add(m);
  return g;
}
/** The hiker's little orange tent (metres). */
export function buildTent() {
  const m = new THREE.Mesh(prep(new THREE.ConeGeometry(1.5, 1.6, 4, 1), CELL.tent, { p: [0, 0.8, 0], r: [0, Math.PI / 4, 0] }), driveMaterial());
  m.castShadow = true;
  return m;
}

/** The hover car of the later ages (metres; +z the nose, origin on the ground under it). userData.glow pulses. */
export function buildHoverCar() {
  const mat = driveMaterial();
  const root = new THREE.Group(); root.name = 'hover car';
  const body = mergeGeometries([
    prep(new THREE.SphereGeometry(1, 26, 14), CELL.hbody, { s: [1.0, 0.42, 2.35], p: [0, 0.78, 0] }),
    prep(new THREE.SphereGeometry(1, 20, 12), CELL.hglass, { s: [0.72, 0.42, 1.15], p: [0, 1.05, -0.05] }),
    prep(new THREE.CapsuleGeometry(0.26, 2.6, 4, 10), CELL.hbody, { r: [Math.PI / 2, 0, 0], p: [1.05, 0.62, -0.1] }),
    prep(new THREE.CapsuleGeometry(0.26, 2.6, 4, 10), CELL.hbody, { r: [Math.PI / 2, 0, 0], p: [-1.05, 0.62, -0.1] }),
    prep(new THREE.BoxGeometry(0.1, 0.5, 0.7), CELL.hbody, { r: [-0.5, 0, 0], p: [0, 1.15, -2.05] }),
  ]);
  const hull = new THREE.Mesh(body, mat); hull.castShadow = true;
  const glowMat = new THREE.MeshBasicMaterial({ map: atlas(), color: '#9ffcff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(mergeGeometries([
    prep(new THREE.CylinderGeometry(0.2, 0.2, 2.4, 10, 1, true), CELL.hglow, { r: [Math.PI / 2, 0, 0], p: [1.05, 0.42, -0.1] }),
    prep(new THREE.CylinderGeometry(0.2, 0.2, 2.4, 10, 1, true), CELL.hglow, { r: [Math.PI / 2, 0, 0], p: [-1.05, 0.42, -0.1] }),
  ]), glowMat);
  root.add(hull, glow);
  root.userData = { glow, length: 4.8, width: 2.6 };
  return root;
}

// ---------------------------------------------------------------- markers + shadows (draw units)
function gradTex(kind) {
  const S = 128, cv = makeCanvas(S, S), g = cv.getContext('2d');
  if (kind === 'beam') { const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0.85)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
  else if (kind === 'ring') { const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, 'rgba(255,255,255,0.08)'); gr.addColorStop(0.78, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.86, 'rgba(255,255,255,1)'); gr.addColorStop(0.95, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
  else { const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.38)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const MARK_COLORS = { goal: '#f2b84b', fire: '#ff5a3a', water: '#5fc4e8', drop: '#3fe0b0', photo: '#ffffff' };
/** A pool of objective markers: a ground ring + a tall beam, each with its own colour. */
export function createMarkers(scene, n = 6) {
  const ringT = gradTex('ring'), beamT = gradTex('beam');
  const ringG = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), beamG = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0);
  const list = [];
  for (let k = 0; k < n; k++) {
    const ring = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ map: ringT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    const beam = new THREE.Mesh(beamG, new THREE.MeshBasicMaterial({ map: beamT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    ring.renderOrder = 7; beam.renderOrder = 7; ring.frustumCulled = beam.frustumCulled = false;
    const g = new THREE.Group(); g.add(ring, beam); g.visible = false; scene.add(g);
    list.push({ g, ring, beam });
  }
  let t = 0;
  return {
    /** marks: [{ x, y, z, r, color, beam: height }] — the rest are hidden */
    set(marks) {
      list.forEach((m, k) => {
        const o = marks[k];
        m.g.visible = !!o;
        if (!o) return;
        m.g.position.set(o.x, o.y + 0.03, o.z);
        m.ring.scale.set(o.r, 1, o.r);
        const bw = Math.min(0.16, Math.max(0.07, o.r * 0.12));
        m.beam.scale.set(bw, o.beam ?? 5, bw);
        m.ring.material.color.set(o.color); m.beam.material.color.set(o.color);
      });
    },
    update(dt) { t += dt; const p = 0.75 + Math.sin(t * 4) * 0.25; for (const m of list) { m.ring.material.opacity = p; m.beam.material.opacity = 0.55 + 0.25 * Math.sin(t * 2.3); } },
    hide() { for (const m of list) m.g.visible = false; },
  };
}
/** A soft round shadow on the ground (draw units); scale it to the vehicle. */
export function createShadow(scene) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: gradTex('shadow'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
  m.renderOrder = 3; m.visible = false; scene.add(m);
  return m;
}
