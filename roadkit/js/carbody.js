// Road Kit — vehicle bodies made in code (R6 look round): lofted bodies with a hood, a raked windscreen, a roof and a
// boot (or a pickup bed, a van's tall box, a bus, a box truck, a semi's cab and trailer), wheels with tyres and rims set
// under arches, glass with its own shiny material, black trim, bumpers, grilles, mirrors, plates, and lamps as shapes.
//
//   vehicleParts(THREE, type) → { paint, detail, glass }   three BufferGeometries (position, normal, color), built
//     along +x (the nose), y up, origin on the ground at the vehicle's middle. `paint` takes the paint colour (instance
//     colour × vertex colour: police cars carry their black panels in vertex colour); `detail` keeps its own colours
//     (tyres, rims, trim, lamps); `glass` is drawn with a dark, reflective material.
//   carMaterials(THREE) → { paint, detail, glass }
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { VEHICLES } from './traffic.js';

/** A rounded-rectangle ring at x: half-width at the bottom wb, at the top wt; bottom yb, top yt; corner radius r. */
function ring(x, wb, wt, yb, yt, r) {
  const pts = [], n = 4;
  r = Math.min(r, (yt - yb) / 2, wt * 0.9);
  // from the bottom left, up the left side, round the corner, over the roof, down the right side (z = sideways)
  pts.push([x, yb, -wb]);
  for (let k = 0; k <= n; k++) { const t = (Math.PI / 2) * (k / n); pts.push([x, yt - r + r * Math.sin(t), -wt + r - r * Math.cos(t)]); }
  for (let k = 0; k <= n; k++) { const t = (Math.PI / 2) * (k / n); pts.push([x, yt - r + r * Math.cos(t), wt - r + r * Math.sin(t)]); }
  pts.push([x, yb, wb]);
  return pts;
}
/** Loft rings into a skin (+ end caps). colorAt(x, y) gives each vertex its colour. */
function loft(THREE, rings, colorAt = () => [1, 1, 1], caps = true) {
  const pos = [], col = [], idx = [];
  const put = p => { pos.push(p[0], p[1], p[2]); col.push(...colorAt(p[0], p[1], p[2])); return pos.length / 3 - 1; };
  const n = rings[0].length, base = rings.map(R => R.map(put)[0]);
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k + 1 < n; k++) {
    const a = base[i] + k, b = base[i] + k + 1, c = base[i + 1] + k + 1, d = base[i + 1] + k;
    idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  let out = g.toNonIndexed();
  if (caps) {
    const cp = [], cc = [];
    const put2 = p => { cp.push(p[0], p[1], p[2]); cc.push(...colorAt(p[0], p[1], p[2])); };
    for (const [R, flip] of [[rings[0], true], [rings[rings.length - 1], false]]) {
      const m = R.reduce((a, p) => [a[0] + p[0] / R.length, a[1] + p[1] / R.length, a[2] + p[2] / R.length], [0, 0, 0]);
      for (let k = 0; k < R.length; k++) { const p = R[k], q = R[(k + 1) % R.length]; if (flip) { put2(m); put2(p); put2(q); } else { put2(m); put2(q); put2(p); } }
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
    cg.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
    cg.computeVertexNormals();
    out = mergeGeometries([out, cg], false);
  }
  return out;
}
function solid(THREE, geo, col, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  const n = g.attributes.position.count, c = new Float32Array(n * 3), cc = new THREE.Color(col);
  for (let i = 0; i < n; i++) { c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
  return g;
}

const TYRE = '#1b1b1c', RIM = '#b9bec2', TRIM = '#16171a', CHROME = '#d6dadd', PLATE = '#e9e6d6';
/** Body profiles: [x as a share of the length (−0.5 rear … 0.5 front), bottom, top, half-width share at the belt, at the top]. */
const PROFILE = {
  car: { belt: 0.92, sections: [[-0.5, 0.36, 0.78, 0.96, 0.9], [-0.47, 0.32, 0.92, 1, 0.97], [-0.36, 0.32, 0.96, 1, 0.97], [-0.26, 0.32, 1.0, 1, 0.92], [-0.14, 0.32, 1.42, 1, 0.8], [0.06, 0.32, 1.44, 1, 0.8], [0.22, 0.32, 1.02, 1, 0.92], [0.4, 0.32, 0.9, 1, 0.97], [0.48, 0.34, 0.82, 0.97, 0.9], [0.5, 0.4, 0.72, 0.92, 0.85]], glass: [-0.255, 0.21], roof: [-0.15, 0.07, 1.46, 0.8] },
  police: null,
  suv: { belt: 1.12, sections: [[-0.5, 0.45, 1.05, 0.96, 0.92], [-0.48, 0.42, 1.25, 1, 0.95], [-0.42, 0.42, 1.68, 1, 0.86], [0.1, 0.42, 1.74, 1, 0.86], [0.24, 0.42, 1.2, 1, 0.95], [0.42, 0.42, 1.12, 1, 0.97], [0.5, 0.45, 0.98, 0.95, 0.9]], glass: [-0.47, 0.235], roof: [-0.43, 0.11, 1.77, 0.86] },
  van: { belt: 1.15, sections: [[-0.5, 0.42, 2.12, 1, 0.94], [0.26, 0.42, 2.14, 1, 0.94], [0.36, 0.42, 1.25, 1, 0.97], [0.5, 0.45, 1.05, 0.96, 0.92]], glass: [0.255, 0.36] },
};
PROFILE.police = PROFILE.car;

export function vehicleParts(THREE, type) {
  const P = VEHICLES[type], L = P.len, W = P.w, hw = W / 2;
  const paint = [], detail = [], glass = [];
  const wheel = (x, r, wd, dual = false) => {
    for (const s of [-1, 1]) {
      const z = s * (hw - wd / 2 - 0.03);
      detail.push(solid(THREE, new THREE.CylinderGeometry(r, r, wd, 14), TYRE, x, r, z, 0, Math.PI / 2));
      detail.push(solid(THREE, new THREE.TorusGeometry(r * 0.86, r * 0.13, 4, 14), '#232425', x, r, z + s * wd * 0.48));
      detail.push(solid(THREE, new THREE.CylinderGeometry(r * 0.6, r * 0.6, 0.02, 14), RIM, x, r, z + s * (wd / 2 + 0.005), 0, Math.PI / 2));
      detail.push(solid(THREE, new THREE.CylinderGeometry(r * 0.16, r * 0.16, 0.04, 8), '#8a8f93', x, r, z + s * (wd / 2 + 0.02), 0, Math.PI / 2));
      // the arch: a dark lip over the wheel
      const arch = new THREE.TorusGeometry(r + 0.06, 0.045, 5, 14, Math.PI);
      detail.push(solid(THREE, arch, TRIM, x, r, s * (hw + 0.005)));
      if (dual) detail.push(solid(THREE, new THREE.CylinderGeometry(r, r, wd, 14), TYRE, x, r, z - s * (wd + 0.02), 0, Math.PI / 2));
    }
  };
  const lamp = (x, y, z, w, h, d, col) => detail.push(solid(THREE, new THREE.BoxGeometry(d, h, w), col, x, y, z));
  const box = (arr, l, h, w, col, x, y, z = 0) => arr.push(solid(THREE, new THREE.BoxGeometry(l, h, w), col, x, y, z));
  // a painted roof skin over the glass between the windscreen and the rear window: [x0, x1 shares, roof y, width share]
  const roofPanel = ([x0, x1, y, wS], col = () => [1, 1, 1]) => paint.push(loft(THREE, [x0, x0 + 0.02, x1 - 0.02, x1].map((fx, i) => ring(fx * L, hw * wS + 0.02, hw * wS + (i === 0 || i === 3 ? 0.0 : 0.022), y - 0.09, y + (i === 0 || i === 3 ? 0.0 : 0.018), 0.08)), col));
  const prof = PROFILE[type];
  if (prof) {
    // the lofted body: paint below the belt and over the roof; glass in the greenhouse band
    const rings = prof.sections.map(([fx, yb, yt, wbS, wtS]) => ring(fx * L, hw * wbS, hw * wtS, yb, yt, 0.16));
    const police = type === 'police';
    paint.push(loft(THREE, rings, (x, y) => police && (y < 0.78 || x > L * 0.3 || x < -L * 0.36) && y < 1.3 ? [0.06, 0.06, 0.07] : [1, 1, 1]));
    // glass: the same loft a hair bigger, only between the belt and the roof edge, only along the greenhouse
    const [g0, g1] = prof.glass;
    const gl = prof.sections.filter(s => s[0] >= g0 - 0.02 && s[0] <= g1 + 0.02).map(([fx, yb, yt, wbS, wtS]) => ring(fx * L, hw * wbS * 0.985 + 0.012, hw * wtS + 0.012, prof.belt, yt + 0.012, 0.16));
    // clip the glass's first and last ring to the slope's real start / end
    if (gl.length >= 2) glass.push(loft(THREE, gl, () => [1, 1, 1], false));
    if (prof.roof) roofPanel(prof.roof);
    // pillars: black trim strips where the doors meet
    box(detail, 0.08, (prof.sections[Math.floor(prof.sections.length / 2)][2] - prof.belt) * 0.92, W + 0.03, TRIM, L * -0.02, (prof.belt + prof.sections[Math.floor(prof.sections.length / 2)][2]) / 2 - 0.03);
    // bumpers, grille, plate, mirrors, door handles, side trim
    box(detail, 0.14, 0.2, W * 0.98, type === 'suv' ? TRIM : '#2a2b2e', L / 2 + 0.01, 0.42);
    box(detail, 0.14, 0.2, W * 0.98, '#2a2b2e', -L / 2 - 0.01, 0.42);
    box(detail, 0.04, 0.2, W * 0.42, '#0e0f10', L / 2 + 0.005, type === 'suv' || type === 'van' ? 0.78 : 0.6);
    box(detail, 0.03, 0.14, 0.32, PLATE, -L / 2 - 0.08, 0.58);
    for (const s of [-1, 1]) {
      detail.push(solid(THREE, new THREE.BoxGeometry(0.16, 0.1, 0.14), TRIM, L * (type === 'van' ? 0.27 : 0.14), prof.belt + 0.05, s * (hw + 0.07)));
      box(detail, L * 0.7, 0.04, 0.02, TRIM, -L * 0.02, 0.5, s * (hw + 0.005));
      // headlamps and tail lamps as shapes
      lamp(L / 2 + 0.005, type === 'van' || type === 'suv' ? 0.85 : 0.62, s * hw * 0.68, 0.38, 0.13, 0.08, '#e8eef2');
      lamp(-L / 2 - 0.005, type === 'van' || type === 'suv' ? 0.95 : 0.66, s * hw * 0.7, 0.34, 0.15, 0.08, '#9a1612');
      lamp(-L / 2 - 0.006, type === 'van' || type === 'suv' ? 0.95 : 0.66, s * hw * 0.42, 0.12, 0.15, 0.07, '#e6e6e6');   // reversing lamp
    }
    const r = type === 'suv' ? 0.38 : type === 'van' ? 0.36 : 0.33;
    wheel(L * 0.32, r, 0.23); wheel(-L * 0.3, r, 0.23);
    if (type === 'police') { box(detail, 0.32, 0.12, W * 0.66, '#202020', -L * 0.04, 1.5); box(detail, 0.28, 0.1, W * 0.3, '#d21f1f', -L * 0.04, 1.6, -W * 0.17); box(detail, 0.28, 0.1, W * 0.3, '#1f4fd2', -L * 0.04, 1.6, W * 0.17); }
  } else if (type === 'pickup') {
    // a crew cab with a hood in front, an open bed behind
    const rings = [[-0.06, 0.42, 1.12, 1, 0.97], [0.0, 0.42, 1.88, 1, 0.86], [0.2, 0.42, 1.9, 1, 0.86], [0.3, 0.42, 1.2, 1, 0.97], [0.47, 0.42, 1.14, 1, 0.97], [0.5, 0.45, 1.0, 0.96, 0.92]].map(([fx, yb, yt, a, b]) => ring(fx * L, hw * a, hw * b, yb, yt, 0.14));
    paint.push(loft(THREE, rings));
    roofPanel([0.0, 0.2, 1.92, 0.86]);
    glass.push(loft(THREE, [[0.005, 1.14, 1.84, 0.99, 0.87], [0.19, 1.14, 1.86, 0.99, 0.87], [0.28, 1.14, 1.24, 0.99, 0.96]].map(([fx, yb, yt, a, b]) => ring(fx * L, hw * a + 0.012, hw * b + 0.012, yb, yt, 0.12)), () => [1, 1, 1], false));
    // the bed: floor, sides, tailgate
    box(paint, L * 0.44, 0.08, W, '#ffffff', -L * 0.28, 0.92);
    for (const s of [-1, 1]) box(paint, L * 0.44, 0.5, 0.07, '#ffffff', -L * 0.28, 1.15, s * (hw - 0.035));
    box(paint, 0.07, 0.5, W, '#ffffff', -L * 0.5 + 0.035, 1.15);
    box(detail, L * 0.42, 0.04, W * 0.9, '#2a2622', -L * 0.28, 0.97);
    box(detail, 0.16, 0.22, W, CHROME, L / 2 + 0.01, 0.55); box(detail, 0.16, 0.22, W, CHROME, -L / 2 - 0.02, 0.55);
    box(detail, 0.04, 0.32, W * 0.6, '#0e0f10', L / 2 + 0.005, 0.82);
    for (const s of [-1, 1]) { lamp(L / 2 - 0.01, 0.95, s * hw * 0.7, 0.34, 0.16, 0.06, '#e8eef2'); lamp(-L / 2 + 0.03, 1.1, s * (hw - 0.05), 0.08, 0.36, 0.08, '#8a1410'); detail.push(solid(THREE, new THREE.BoxGeometry(0.18, 0.12, 0.16), TRIM, L * 0.29, 1.22, s * (hw + 0.08))); }
    wheel(L * 0.33, 0.4, 0.27); wheel(-L * 0.3, 0.4, 0.27);
  } else if (type === 'bus') {
    paint.push(loft(THREE, [[-0.5, 0.35, 2.95, 1, 0.95], [0.48, 0.35, 3.0, 1, 0.95], [0.5, 0.4, 2.9, 0.98, 0.93]].map(([fx, yb, yt, a, b]) => ring(fx * L, hw * a, hw * b, yb, yt, 0.25))));
    for (const s of [-1, 1]) box(glass, L * 0.86, 0.95, 0.02, '#ffffff', -L * 0.04, 2.05, s * (hw + 0.012));
    box(glass, 0.03, 1.5, W * 0.88, '#ffffff', L / 2 + 0.012, 1.95);
    box(detail, L, 0.32, W + 0.04, '#24262a', 0, 0.55);
    box(detail, 0.03, 0.22, W * 0.7, '#111', L / 2 + 0.02, 2.82);   // destination sign housing
    for (const s of [-1, 1]) { lamp(L / 2 + 0.005, 0.85, s * hw * 0.75, 0.3, 0.16, 0.04, '#e8eef2'); lamp(-L / 2 - 0.005, 1.0, s * hw * 0.8, 0.14, 0.34, 0.04, '#8a1410'); }
    wheel(L * 0.32, 0.5, 0.3); wheel(-L * 0.25, 0.5, 0.3, true);
  } else if (type === 'box' || type === 'semi') {
    // a conventional cab with a hood, a boxy body / a long trailer behind
    const cabL = type === 'semi' ? 4.2 : 2.4, cx = L / 2 - cabL / 2;
    const cab = type === 'semi'
      ? [[-0.5, 0.62, 2.95, 1, 0.9], [0.05, 0.62, 3.0, 1, 0.9], [0.12, 0.62, 2.85, 1, 0.92], [0.18, 0.62, 1.9, 1, 0.95], [0.48, 0.62, 1.75, 0.9, 0.82], [0.5, 0.65, 1.6, 0.85, 0.8]]
      : [[-0.5, 0.55, 2.4, 1, 0.92], [0.05, 0.55, 2.45, 1, 0.92], [0.22, 0.55, 1.55, 1, 0.95], [0.5, 0.6, 1.4, 0.95, 0.88]];
    paint.push(loft(THREE, cab.map(([fx, yb, yt, a, b]) => ring(cx + fx * cabL, hw * a, hw * b, yb, yt, 0.18))));
    glass.push(loft(THREE, (type === 'semi' ? [[0.06, 2.0, 2.92, 1, 0.91], [0.17, 2.0, 1.95, 1, 0.95]] : [[0.06, 1.6, 2.38, 1, 0.93], [0.2, 1.6, 1.62, 1, 0.95]]).map(([fx, yb, yt, a, b]) => ring(cx + fx * cabL, hw * a + 0.012, hw * b + 0.012, yb, yt, 0.12)), () => [1, 1, 1], false));
    const bodyL = L - cabL - (type === 'semi' ? -1.2 : 0.15), bx = -L / 2 + bodyL / 2;
    box(paint, bodyL, type === 'semi' ? 2.7 : 2.5, W, '#ffffff', bx, type === 'semi' ? 2.62 : 2.05);
    for (let k = 0; k < bodyL / 0.6; k++) for (const s of [-1, 1]) box(detail, 0.05, type === 'semi' ? 2.6 : 2.4, 0.02, '#c9cbcc', -L / 2 + 0.3 + k * 0.6, type === 'semi' ? 2.62 : 2.05, s * (hw + 0.01));
    box(detail, bodyL, 0.25, W * 0.96, '#2a2b2e', bx, type === 'semi' ? 1.15 : 0.75);
    box(detail, 0.18, 0.28, W, CHROME, L / 2 + 0.03, 0.78);
    box(detail, 0.04, 0.7, W * 0.62, '#151617', L / 2 + 0.005, 1.25);
    if (type === 'semi') for (const s of [-1, 1]) { detail.push(solid(THREE, new THREE.CylinderGeometry(0.09, 0.09, 1.6, 10), CHROME, L / 2 - cabL * 0.5, 2.6, s * (hw - 0.05))); box(detail, 1.1, 0.55, 0.45, CHROME, L / 2 - cabL * 0.4, 0.95, s * (hw - 0.1)); }
    for (const s of [-1, 1]) { lamp(L / 2 + 0.01, 1.05, s * hw * 0.72, 0.34, 0.18, 0.06, '#e8eef2'); lamp(-L / 2 - 0.01, 1.05, s * hw * 0.85, 0.14, 0.3, 0.04, '#8a1410'); detail.push(solid(THREE, new THREE.BoxGeometry(0.12, 0.3, 0.12), TRIM, L / 2 - cabL * 0.75, 2.1, s * (hw + 0.14))); }
    if (type === 'semi') { wheel(L / 2 - 1.0, 0.52, 0.3); wheel(L / 2 - cabL * 0.85, 0.52, 0.3, true); wheel(L / 2 - cabL * 1.1, 0.52, 0.3, true); wheel(-L / 2 + 1.6, 0.52, 0.3, true); wheel(-L / 2 + 2.9, 0.52, 0.3, true); }
    else { wheel(L * 0.36, 0.46, 0.3); wheel(-L * 0.28, 0.46, 0.3, true); }
  }
  const merge = list => { const g = list.length ? mergeGeometries(list, false) : new THREE.BufferGeometry(); g.computeBoundingSphere?.(); return g; };
  return { paint: merge(paint), detail: merge(detail), glass: merge(glass) };
}

/** A small sky-and-ground cube picture so paint and glass have something to reflect (no renderer needed). */
function skyCube(THREE) {
  const face = (top, bot, horizon = 0.5) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, top); g.addColorStop(horizon, '#dfe6ea'); g.addColorStop(Math.min(1, horizon + 0.04), '#6d6a60'); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c; };
  const solidC = col => { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 16, 16); return c; };
  const side = face('#7fa6c9', '#3a3a36');
  const t = new THREE.CubeTexture([side, side, solidC('#9cbad6'), solidC('#333230'), side, side]);
  t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
const mats = new WeakMap();
export function carMaterials(THREE) {
  if (mats.has(THREE)) return mats.get(THREE);
  const env = typeof document !== 'undefined' ? skyCube(THREE) : null;
  const m = {
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.45, envMap: env, envMapIntensity: 0.7, side: THREE.DoubleSide }),
    detail: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35, envMap: env, envMapIntensity: 0.5 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x27343d, roughness: 0.06, metalness: 0.85, envMap: env, envMapIntensity: 1.1, side: THREE.DoubleSide }),
  };
  mats.set(THREE, m);
  return m;
}
/** One vehicle as a Group (the player's car). */
export function vehicleGroup(THREE, type = 'car', paint = '#9b2a2a') {
  const P = vehicleParts(THREE, type), M = carMaterials(THREE), g = new THREE.Group();
  const pm = M.paint.clone(); pm.color.set(paint);
  for (const [geo, mat] of [[P.paint, pm], [P.detail, M.detail], [P.glass, M.glass]]) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  return g;
}
