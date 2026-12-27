// Transit Kit — train models, built in code: each car is a loft (rounded sections along its length) plus a few boxes,
// merged into ONE geometry on ONE code-painted canvas (body wrap, front and rear faces, colour swatches) — so a car is
// one draw, and a whole fleet is one instanced draw per model.
//
//   trainModel(THREE, kind, { car: 'head' | 'mid' | 'tail' | 'loco' | 'boxcar' | 'tanker' | 'container' | 'pod', livery })
//     → Group (built along +x, origin on the track profile's centre line, length = the kind's carLength)
//   createTrainLayer(THREE, parent) → { update(poses), group, count, dispose() }   (InstancedMesh per kind × model)
//
// Canvas layout (512 × 512, v up): wrap v 0..0.78 (u = along the car, v = round the body: left side, roof, right side),
// front face u 0..0.5 / v 0.8..1, rear face u 0.5..0.75, swatches u 0.75..1 (dark, metal, stripe, glass).

import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { makeCanvas, speckle } from './paint.js';
import { kindOf } from './kinds.js';
import { rideHeight, canvasTexture } from './meshes.js';
import { modelFor } from './runner.js';

const WRAP = 0.78;
const SW = { dark: [0.78, 0.9], metal: [0.845, 0.9], stripe: [0.905, 0.9], glass: [0.965, 0.9] };
const FRONT = [0, 0.8, 0.5, 0.2], REAR = [0.5, 0.8, 0.25, 0.2];     // u, v, du, dv

/** One cross-section ring: [lateral, up, v] from the left bottom round the top to the right bottom. */
function ring({ w, yb, yt, r, rb = 0 }) {
  r = Math.min(r, w, (yt - yb) / 2); rb = Math.min(rb, w, (yt - yb) / 2);
  const out = [];
  const arc = (cx, cy, rad, a0, a1, v0, v1, n = 3) => { for (let k = 0; k <= n; k++) { const t = k / n, a = a0 + (a1 - a0) * t; out.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a), v0 + (v1 - v0) * t]); } };
  const line = (x0, y0, x1, y1, v0, v1, n = 3) => { for (let k = 1; k < n; k++) { const t = k / n; out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, v0 + (v1 - v0) * t]); } };
  arc(-w + rb, yb + rb, rb, -Math.PI / 2, -Math.PI, 0, 0.04);
  line(-w, yb + rb, -w, yt - r, 0.04, 0.3);
  arc(-w + r, yt - r, r, Math.PI, Math.PI / 2, 0.3, 0.36);
  line(-w + r, yt, w - r, yt, 0.36, 0.64);
  arc(w - r, yt - r, r, Math.PI / 2, 0, 0.64, 0.7);
  line(w, yt - r, w, yb + rb, 0.7, 0.96);
  arc(w - rb, yb + rb, rb, 0, -Math.PI / 2, 0.96, 1);
  return out;
}

/** Loft sections [{ x, w, yb, yt, r, rb }] into a hull with caps. */
function loft(THREE, sections, L) {
  const rings = sections.map(ring), m = rings[0].length, n = sections.length;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < n; i++) for (const [a, up, v] of rings[i]) { pos.push(sections[i].x, up, a); uv.push((sections[i].x + L / 2) / L, v * WRAP); }
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < m; j++) { const a = i * m + j, b = a + 1, c = a + m, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return [g, cap(THREE, sections[n - 1], rings[n - 1], FRONT, true), cap(THREE, sections[0], rings[0], REAR, false)];
}
function cap(THREE, s, rg, [u0, v0, du, dv], front) {
  const pos = [s.x, (s.yb + s.yt) / 2, 0], uv = [u0 + du / 2, v0 + dv / 2], idx = [];
  const W = Math.max(1e-6, s.w), H = Math.max(1e-6, s.yt - s.yb);
  for (const [a, up] of rg) { pos.push(s.x, up, a); uv.push(u0 + du * (front ? (W - a) : (a + W)) / (2 * W), v0 + dv * (up - s.yb) / H); }
  for (let j = 1; j < rg.length; j++) front ? idx.push(0, j, j + 1) : idx.push(0, j + 1, j);
  front ? idx.push(0, rg.length, 1) : idx.push(0, 1, rg.length);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** A box with every uv on one swatch. */
function swatchBox(THREE, sw, w, h, d, x, y, z, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, SW[sw][0], SW[sw][1]);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

/** A cylinder with every uv on one swatch; axis 'z' (across the track: wheels, drums), 'x' (along) or 'y'. */
function swatchCyl(THREE, sw, r, len, x, y, z, axis = 'z', seg = 12) {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, SW[sw][0], SW[sw][1]);
  if (axis === 'z') g.rotateX(Math.PI / 2); else if (axis === 'x') g.rotateZ(Math.PI / 2);
  g.translate(x, y, z);
  return g;
}
/** Freight running gear and detail (R6): three-piece trucks with wheels on the rails, couplers and draft gear at both
 *  ends, end ladders and brake wheels; per model: hopper ribs, bays and the load heaped in the top; tank car walkway,
 *  dome and end platforms; boxcar ribs, door tracks and a plug door; a road diesel's trucks, fuel tank, walkway
 *  handrails, radiator fans, exhaust stack and lights. Units are tiles (1 = 16 m); built along +x. */
function freightDetail(THREE, car, L, ride, parts) {
  const hl = L / 2, M = 1 / 16, wr = 0.46 * M, wy = ride + wr - 0.004, gz = 0.72 * M;     // wheel radius, axle height, half gauge
  const truck = (x, axles, pitch) => {
    for (let a = 0; a < axles; a++) {
      const ax = x + (a - (axles - 1) / 2) * pitch;
      for (const z of [-gz, gz]) { parts.push(swatchCyl(THREE, 'dark', wr, 0.1 * M, ax, wy, z, 'z', 14)); parts.push(swatchCyl(THREE, 'metal', wr * 0.55, 0.12 * M, ax, wy, z * 1.02, 'z', 10)); }
      parts.push(swatchCyl(THREE, 'dark', 0.08 * M, gz * 2.3, ax, wy, 0, 'z', 6));          // the axle
    }
    for (const z of [-1, 1]) parts.push(swatchBox(THREE, 'dark', pitch * (axles - 1) + 0.9 * M, 0.42 * M, 0.12 * M, x, wy + 0.05 * M, z * (gz + 0.16 * M)));   // side frames
    parts.push(swatchBox(THREE, 'dark', 0.5 * M, 0.3 * M, gz * 2.6, x, wy + 0.2 * M, 0));      // the bolster
  };
  const coupler = sx => {
    parts.push(swatchBox(THREE, 'metal', 0.9 * M, 0.22 * M, 0.26 * M, sx * (hl + 0.25 * M), ride + 0.9 * M, 0));
    parts.push(swatchBox(THREE, 'dark', 0.22 * M, 0.34 * M, 0.36 * M, sx * (hl + 0.65 * M), ride + 0.9 * M, 0));
    parts.push(swatchBox(THREE, 'dark', 0.6 * M, 0.5 * M, 0.5 * M, sx * (hl - 0.2 * M), ride + 0.9 * M, 0));    // draft gear pocket
  };
  if (car === 'loco') {
    // a six-axle road diesel: two three-axle trucks, a fuel tank slung between them, walkway handrails, fans, stack
    for (const sx of [-1, 1]) truck(sx * L * 0.33, 3, 2.0 * M);
    parts.push(swatchBox(THREE, 'dark', L * 0.34, 1.1 * M, 2.4 * M, 0, ride + 1.05 * M, 0));
    parts.push(swatchCyl(THREE, 'dark', 0.55 * M, L * 0.34, 0, ride + 0.95 * M, 0, 'x', 12));
    for (const z of [-1, 1]) {
      parts.push(swatchBox(THREE, 'metal', L * 0.94, 0.05 * M, 0.05 * M, 0, ride + 2.25 * M, z * 1.55 * M));                      // handrail
      for (let k = 0; k <= 10; k++) parts.push(swatchBox(THREE, 'metal', 0.05 * M, 1.0 * M, 0.05 * M, -L * 0.47 + k * L * 0.094, ride + 1.75 * M, z * 1.55 * M));
    }
    for (let k = 0; k < 3; k++) parts.push(swatchCyl(THREE, 'dark', 0.55 * M, 0.08 * M, -hl + 1.6 * M + k * 1.3 * M, ride + 3.25 * M, 0, 'y', 14));   // radiator fans
    parts.push(swatchBox(THREE, 'dark', 0.5 * M, 0.35 * M, 0.35 * M, -hl * 0.15, ride + 3.3 * M, 0));                          // exhaust stack
    parts.push(swatchBox(THREE, 'glass', 0.05 * M, 0.3 * M, 0.5 * M, hl + 0.01, ride + 3.5 * M, 0));                            // headlight
    for (const z of [-1, 1]) parts.push(swatchBox(THREE, 'glass', 0.08 * M, 0.2 * M, 0.2 * M, hl + 0.02, ride + 1.3 * M, z * 1.1 * M));   // ditch lights
    for (const sx of [-1, 1]) coupler(sx);
    return;
  }
  for (const sx of [-1, 1]) { truck(sx * L * 0.36, 2, 1.75 * M); coupler(sx); }
  // end ladders (the right-hand corners) and a brake wheel at the B end
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) parts.push(swatchBox(THREE, 'metal', 0.05 * M, 0.05 * M, 0.5 * M, sx * (hl + 0.04 * M), ride + 1.4 * M + k * 0.45 * M, sx * 1.1 * M));
  parts.push(swatchCyl(THREE, 'dark', 0.28 * M, 0.04 * M, -hl - 0.08 * M, ride + 3.3 * M, -0.6 * M, 'x', 12));
  if (car === 'hopper') {
    // outside ribs, three discharge bays under the body, the load heaped above the sides
    for (let k = 0; k <= 8; k++) for (const z of [-1, 1]) parts.push(swatchBox(THREE, 'dark', 0.12 * M, 2.1 * M, 0.08 * M, -hl + 0.6 * M + k * (L - 1.2 * M) / 8, ride + 2.25 * M, z * 1.47 * M));
    for (let k = -1; k <= 1; k++) { const g = new THREE.ConeGeometry(0.9 * M, 0.9 * M, 4, 1); g.rotateY(Math.PI / 4); g.rotateX(Math.PI); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, SW.dark[0], SW.dark[1]); g.scale(1.6, 1, 1.5); g.translate(k * L * 0.22, ride + 1.0 * M, 0); parts.push(g); }
    const load = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const lp = load.attributes.position; for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), z = lp.getZ(i); lp.setY(i, lp.getY(i) * (0.8 + 0.25 * Math.sin(x * 9 + z * 7))); }
    const uv = load.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, SW.dark[0], SW.dark[1]);
    load.scale(hl - 0.5 * M, 0.55 * M, 1.38 * M); load.translate(0, ride + 3.15 * M, 0); load.computeVertexNormals(); parts.push(load);
  } else if (car === 'tanker') {
    // a walkway along the top, the dome and its hatch, end platforms with railings, a centre sill under the barrel
    parts.push(swatchBox(THREE, 'metal', L * 0.5, 0.05 * M, 0.6 * M, 0, ride + 3.42 * M, 0));
    parts.push(swatchCyl(THREE, 'metal', 0.42 * M, 0.45 * M, 0, ride + 3.55 * M, 0, 'y', 14));
    for (const sx of [-1, 1]) { parts.push(swatchBox(THREE, 'dark', 1.0 * M, 0.08 * M, 2.9 * M, sx * (hl - 0.45 * M), ride + 1.25 * M, 0)); for (const z of [-1, 1]) parts.push(swatchBox(THREE, 'metal', 0.05 * M, 0.9 * M, 0.05 * M, sx * (hl - 0.1 * M), ride + 1.7 * M, z * 1.35 * M)); }
    parts.push(swatchBox(THREE, 'dark', L * 0.9, 0.35 * M, 0.5 * M, 0, ride + 1.05 * M, 0));
  } else if (car === 'boxcar') {
    // vertical ribs (posts) down each side, the door tracks, a plug door standing a little proud
    for (let k = 0; k <= 12; k++) { const x = -hl + 0.35 * M + k * (L - 0.7 * M) / 12; if (Math.abs(x) < 1.6 * M) continue; for (const z of [-1, 1]) parts.push(swatchBox(THREE, 'dark', 0.1 * M, 3.0 * M, 0.06 * M, x, ride + 2.4 * M, z * 1.53 * M)); }
    for (const z of [-1, 1]) {
      for (const y of [0.95, 3.95]) parts.push(swatchBox(THREE, 'metal', 3.6 * M, 0.08 * M, 0.08 * M, 0, ride + y * M, z * 1.56 * M));
      parts.push(swatchBox(THREE, 'dark', 3.0 * M, 2.95 * M, 0.06 * M, 0, ride + 2.45 * M, z * 1.545 * M));
      for (const x of [-0.9, 0.9]) parts.push(swatchBox(THREE, 'metal', 0.06 * M, 2.9 * M, 0.05 * M, x * M, ride + 2.45 * M, z * 1.58 * M));
    }
  } else if (car === 'container') {
    for (const sx of [-1, 1]) for (const z of [-1, 1]) parts.push(swatchBox(THREE, 'metal', 0.2 * M, 0.2 * M, 0.2 * M, sx * (L * 0.43 - 0.1 * M), ride + 1.25 * M, z * 1.2 * M));
  }
}

// ------------------------------------------------------------------------------------------------ shapes per model
function sectionsFor(kind, car, L, ride) {
  const hl = L / 2, K = kindOf(kind), look = K.look;
  const S = (x, w, yb, yt, r, rb = 0) => ({ x, w, yb, yt, r, rb });
  const box = (w, yb, yt, r, endIn = 0.012) => [S(-hl, w - endIn, yb + 0.005, yt - endIn, r + endIn / 2), S(-hl + 0.03, w, yb, yt, r), S(hl - 0.03, w, yb, yt, r), S(hl, w - endIn, yb + 0.005, yt - endIn, r + endIn / 2)];
  if (car === 'pod') {
    const w = 0.055, yb = ride + 0.005, yt = ride + 0.125, out = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12, x = -hl + L * t, e = Math.min(t, 1 - t) / 0.3, f = e >= 1 ? 1 : Math.sqrt(1 - (1 - e) ** 2);
      const ww = Math.max(0.006, w * f), mid = (yb + yt) / 2, hh = Math.max(0.006, (yt - yb) / 2 * f);
      out.push(S(x, ww, mid - hh, mid + hh, ww, ww));
    }
    return out;
  }
  if (car === 'tanker') {
    const r = 0.072, c = ride + 0.14, out = [];
    for (const [x, f] of [[-hl + 0.04, 0.55], [-hl + 0.07, 0.9], [-hl + 0.1, 1], [hl - 0.1, 1], [hl - 0.07, 0.9], [hl - 0.04, 0.55]]) out.push(S(x, r * f, c - r * f, c + r * f, r * f, r * f));
    return out;
  }
  if (car === 'container') return box(0.078, ride + 0.07, ride + 0.225, 0.006, 0.004).map(s => ({ ...s, x: s.x * 0.86 }));
  if (car === 'boxcar') return box(0.094, ride + 0.05, ride + 0.25, 0.015);
  if (car === 'hopper') return box(0.09, ride + 0.07, ride + 0.2, 0.008).map((q, i, arr) => ({ ...q, yb: q.yb + (i === 0 || i === arr.length - 1 ? 0.03 : 0) }));   // an open hopper (R4)
  if (car === 'loco') {
    // long hood behind, cab at the front, a short nose
    return [
      S(-hl, 0.055, ride + 0.07, ride + 0.19, 0.02), S(-hl + 0.02, 0.06, ride + 0.065, ride + 0.2, 0.02),
      S(hl - 0.25, 0.06, ride + 0.065, ride + 0.2, 0.02), S(hl - 0.24, 0.094, ride + 0.065, ride + 0.255, 0.025),
      S(hl - 0.08, 0.094, ride + 0.065, ride + 0.255, 0.025), S(hl - 0.07, 0.07, ride + 0.065, ride + 0.16, 0.02),
      S(hl - 0.01, 0.068, ride + 0.065, ride + 0.15, 0.03), S(hl, 0.06, ride + 0.07, ride + 0.14, 0.03),
    ];
  }
  const W = look === 'paved' ? 0.082 : 0.096;
  const yb = look === 'beam' ? ride - 0.04 : ride + 0.035, yt = ride + (look === 'paved' ? 0.215 : look === 'beam' ? 0.205 : 0.25);
  const R = look === 'beam' ? 0.07 : kind === 'highspeed' ? 0.06 : 0.04;
  const rb = look === 'beam' ? 0.03 : 0;
  if (car === 'mid') return box(W, yb, yt, R).map(s => ({ ...s, rb }));
  // head (the tail is the head turned round)
  const out = [S(-hl, W - 0.01, yb + 0.005, yt - 0.01, R + 0.005, rb), S(-hl + 0.03, W, yb, yt, R, rb)];
  if (kind === 'highspeed' || look === 'beam') {
    const ln = L * (look === 'beam' ? 0.36 : 0.42), x0 = hl - ln;
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, x = x0 + ln * t;
      const w = Math.max(0.012, W * (1 - 0.82 * t ** 2.2)), top = yb + (yt - yb) * (1 - 0.72 * t ** 1.5);
      const bot = yb + (look === 'beam' ? 0.035 : 0.01) * t;
      out.push(S(x, w, bot, Math.max(bot + 0.015, top), Math.min(w, R + (top - bot) * 0.5 * t), Math.min(w, rb + 0.02 * t)));
    }
  } else {
    // a commuter cab: a slightly raked, rounded front
    out.push(S(hl - 0.1, W, yb, yt, R, rb), S(hl - 0.035, W - 0.004, yb, yt - 0.012, R + 0.02, rb), S(hl, W - 0.016, yb + 0.006, yt - 0.04, R + 0.035, rb));
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the painted canvas
const toY = (v, H) => (1 - v) * H;
function paintCar(ctx, W, H, kind, car, livery) {
  const K = kindOf(kind), look = K.look;
  const liv = { ...K.livery, ...(livery || {}) };
  const band = (v0, v1, fill, u0 = 0, u1 = 1) => {
    for (const [a, b] of [[v0, v1], [1 - v1, 1 - v0]]) { ctx.fillStyle = fill; ctx.fillRect(u0 * W, toY(b * WRAP, H), (u1 - u0) * W, (b - a) * WRAP * H); }
  };
  const freightBody = { hopper: '#4b4038', boxcar: '#8a4a2e', tanker: '#2f3338', container: ['#2c6e8f', '#b8562f', '#3e7d46', '#c9a23a'][(kind.length + car.length) % 4] }[car];
  // body
  speckle(ctx, W, H, freightBody || liv.body, { n: 2200, spread: 10, size: 1.4, seed: 5 + car.length });
  band(0.36, 0.64, liv.roof);
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; for (let u = 0; u < 1; u += 1 / 24) ctx.fillRect(u * W, toY(0.64 * WRAP, H), 1.5, 0.28 * WRAP * H);   // roof panel lines
  if (car === 'boxcar' || car === 'container') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; for (let u = 0; u < 1; u += 1 / 40) ctx.fillRect(u * W, toY(WRAP, H), 2, WRAP * H);              // corrugation
    if (car === 'boxcar') band(0.04, 0.3, 'rgba(0,0,0,0.25)', 0.38, 0.62);                                                                   // sliding door
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; band(0.2, 0.23, 'rgba(255,255,255,0.65)', 0.1, 0.3);
  } else if (car === 'hopper') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; for (let u = 0.06; u < 1; u += 1 / 9) ctx.fillRect(u * W, toY(WRAP * 0.36, H), 4, WRAP * 0.32 * H);   // ribs
    band(0.36, 0.64, '#1d1b1a');                                                                                                           // the load (coal / stone) showing on top
  } else if (car === 'tanker') {
    band(0.47, 0.53, '#5b6066', 0.45, 0.55);                                                                                               // filler dome
    band(0.12, 0.16, liv.stripe, 0.08, 0.92);
  } else if (car === 'loco') {
    band(0.05, 0.12, liv.stripe);
    band(0.17, 0.26, liv.window, 0.78, 0.92);                                                                                               // cab side windows
    band(0.3, 0.7, liv.window, 0.9, 0.93);                                                                                                  // windscreen top edge
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; for (let u = 0.08; u < 0.7; u += 0.06) band(0.12, 0.27, 'rgba(0,0,0,0.25)', u, u + 0.03);          // hood grilles
  } else {
    band(0.05, 0.09, liv.stripe);
    if (kind === 'highspeed') band(0.11, 0.125, liv.stripe);
    const winV = look === 'beam' ? [0.16, 0.25] : [0.15, 0.245];
    const doors = car === 'pod' ? [0.5] : look === 'paved' || look === 'metro' ? [0.22, 0.5, 0.78] : kind === 'regional' ? [0.25, 0.75] : [0.12];
    const u0 = car === 'head' ? 0.04 : 0.03, u1 = car === 'head' ? (kind === 'highspeed' || look === 'beam' ? 0.55 : 0.84) : 0.97;
    // windows with pillars, doors between
    const nW = Math.round((u1 - u0) * (car === 'pod' ? 10 : 22));
    for (let k = 0; k < nW; k++) {
      const a = u0 + (u1 - u0) * k / nW, b = a + (u1 - u0) / nW * 0.8;
      if (doors.some(d => Math.abs((a + b) / 2 - d) < 0.05)) continue;
      band(winV[0], winV[1], liv.window, a, b);
      band(winV[1] - 0.02, winV[1], 'rgba(255,255,255,0.18)', a, b);
    }
    for (const d of doors) { if (d > u1 || d < u0) continue; band(0.03, 0.27, 'rgba(0,0,0,0.25)', d - 0.035, d + 0.035); band(0.04, 0.26, liv.window, d - 0.03, d - 0.003); band(0.04, 0.26, liv.window, d + 0.003, d + 0.03); }
    if (car === 'head') {
      // windscreen over the front: on a bullet nose where it starts to slope, on a cab at the very front
      if (kind === 'highspeed' || look === 'beam') { band(0.2, 0.5, liv.window, 0.62, 0.8); band(0.2, 0.5, liv.window, 0.62, 0.8); }
      else band(0.16, 0.5, liv.window, 0.93, 1);
      band(0.06, 0.1, '#fff6d8', 0.97, 1);
    }
    if (car === 'pod') { band(0.3, 0.7, liv.window, 0.12, 0.24); band(0.3, 0.7, liv.window, 0.76, 0.88); }
  }
  // front face: windscreen, lights, stripe; rear face: body + tail lights
  const face = ([u, v, du, dv], fn) => { ctx.save(); ctx.translate(u * W, toY(v + dv, H)); fn(du * W, dv * H); ctx.restore(); };
  const bullet = car === 'head' && (kind === 'highspeed' || look === 'beam');
  face(FRONT, (w, h) => {
    ctx.fillStyle = freightBody || liv.body; ctx.fillRect(0, 0, w, h);
    if (bullet) { ctx.fillStyle = liv.stripe; ctx.fillRect(0, h * 0.2, w, h * 0.12); }
    else if (!['boxcar', 'tanker', 'container', 'hopper'].includes(car)) {
      ctx.fillStyle = liv.window; ctx.fillRect(w * 0.12, h * 0.1, w * 0.76, h * 0.4);
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(w * 0.12, h * 0.1, w * 0.76, h * 0.06);
      ctx.fillStyle = liv.stripe; ctx.fillRect(0, h * 0.62, w, h * 0.1);
      ctx.fillStyle = '#fff6d8'; ctx.fillRect(w * 0.1, h * 0.76, w * 0.14, h * 0.1); ctx.fillRect(w * 0.76, h * 0.76, w * 0.14, h * 0.1);
    }
  });
  face(REAR, (w, h) => { ctx.fillStyle = freightBody || liv.body; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#c02a2a'; ctx.fillRect(w * 0.1, h * 0.76, w * 0.12, h * 0.1); ctx.fillRect(w * 0.78, h * 0.76, w * 0.12, h * 0.1); });
  // swatches
  for (const [k, col] of [['dark', '#24272b'], ['metal', '#8d949c'], ['stripe', liv.stripe], ['glass', liv.window]]) { const [u, v] = SW[k]; ctx.fillStyle = col; ctx.fillRect((u - 0.03) * W, toY(v + 0.1, H), 0.06 * W, 0.2 * H); }
}

// ------------------------------------------------------------------------------------------------ models
const geoCache = new WeakMap();
/** The merged geometry and material of one car model (cached per THREE). */
export function carAsset(THREE, kind, car = 'mid', livery = null) {
  if (!geoCache.has(THREE)) geoCache.set(THREE, new Map());
  const c = geoCache.get(THREE), key = kind + ':' + car + ':' + (livery ? JSON.stringify(livery) : '');
  if (c.has(key)) return c.get(key);
  const K = kindOf(kind), L = K.carLength, ride = rideHeight(kind === 'freight' ? 'regional' : kind);
  const shapeCar = car === 'tail' ? 'head' : car;
  const parts = loft(THREE, sectionsFor(kind, shapeCar, L, ride), L);
  const hl = L / 2, look = K.look;
  // running gear (freight: real trucks, couplers and detail — R6, Road Kit look round)
  const freightCar = kind === 'freight' && ['loco', 'boxcar', 'hopper', 'tanker', 'container'].includes(shapeCar);
  if (freightCar) freightDetail(THREE, shapeCar, L, ride, parts);
  else if (look !== 'beam' && look !== 'tube') {
    for (const sx of [-0.34, 0.34]) parts.push(swatchBox(THREE, 'dark', Math.min(0.17, L * 0.18), 0.045, 0.14, sx * L, ride + 0.028, 0));
    if (shapeCar !== 'tanker') parts.push(swatchBox(THREE, 'dark', L * 0.9, 0.025, 0.17, 0, ride + 0.048, 0));
  }
  if (!freightCar && (shapeCar === 'tanker' || shapeCar === 'container')) parts.push(swatchBox(THREE, 'dark', L * 0.96, 0.03, 0.18, 0, ride + 0.06, 0));
  if (freightCar && shapeCar !== 'loco') parts.push(swatchBox(THREE, 'dark', L * 0.98, 0.022, 0.19, 0, ride + 0.07, 0));     // the underframe / centre sill
  if (shapeCar === 'loco') parts.push(swatchBox(THREE, 'metal', L * 0.96, 0.012, 0.2, 0, ride + 0.062, 0));
  // roof gear: air-con boxes and a pantograph where the kind takes power from a wire
  const roofY = ride + (look === 'paved' ? 0.215 : look === 'beam' ? 0.205 : 0.25);
  const wired = kind === 'regional' || kind === 'highspeed' || kind === 'tram';
  if (['mid', 'head'].includes(shapeCar) && look !== 'tube') {
    parts.push(swatchBox(THREE, 'metal', 0.14, 0.022, 0.09, -hl * 0.45, roofY + 0.008, 0));
    if (shapeCar === 'mid') parts.push(swatchBox(THREE, 'metal', 0.14, 0.022, 0.09, hl * 0.45, roofY + 0.008, 0));
    if (wired && (shapeCar === 'mid' || kind === 'tram')) {
      const px = shapeCar === 'mid' ? 0 : -hl * 0.1;
      parts.push(swatchBox(THREE, 'dark', 0.08, 0.01, 0.07, px, roofY + 0.006, 0));
      parts.push(swatchBox(THREE, 'metal', 0.075, 0.006, 0.006, px - 0.03, roofY + 0.035, 0, 0.75));
      parts.push(swatchBox(THREE, 'metal', 0.075, 0.006, 0.006, px + 0.01, roofY + 0.035, 0, -0.75));
      parts.push(swatchBox(THREE, 'metal', 0.012, 0.006, 0.11, px - 0.01, roofY + 0.06, 0));
    }
  }
  if (shapeCar === 'loco') { parts.push(swatchBox(THREE, 'dark', 0.08, 0.02, 0.05, -hl * 0.3, ride + 0.205, 0)); parts.push(swatchBox(THREE, 'metal', 0.1, 0.015, 0.1, -hl * 0.6, ride + 0.205, 0)); }
  let geo = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (car === 'tail') geo.rotateY(Math.PI);
  const tex = canvasTexture(THREE, 'car:' + key, 512, 512, (ctx, w, h) => paintCar(ctx, w, h, kind, shapeCar, livery), { repeat: false });
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.15 });
  mat.name = 'transitkit-car-' + key;
  const out = { geometry: geo, material: mat };
  c.set(key, out);
  return out;
}

/** A car as a Group (one mesh). */
export function trainModel(THREE, kind, { car = 'mid', livery = null } = {}) {
  if (kind === 'freight' && ['head', 'mid', 'tail'].includes(car)) car = car === 'head' ? 'loco' : 'boxcar';
  if (kind === 'hyperloop') car = 'pod';
  const { geometry, material } = carAsset(THREE, kind, car, livery);
  const g = new THREE.Group();
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = true;
  g.add(m);
  g.name = 'transitkit-car-' + kind + '-' + car;
  return g;
}

/** Every train model at once: an InstancedMesh per kind × model, filled from runner.poses() each frame. */
export function createTrainLayer(THREE, parent) {
  const group = new THREE.Group();
  group.name = 'transitkit-trains';
  parent?.add(group);
  const layers = new Map();
  const dummy = new THREE.Object3D();
  function layer(key, kind, model, need) {
    let L = layers.get(key);
    if (L && L.cap >= need) return L;
    const cap = Math.max(16, 2 ** Math.ceil(Math.log2(need)));
    const { geometry, material } = carAsset(THREE, kind, model);
    const mesh = new THREE.InstancedMesh(geometry, material, cap);
    mesh.castShadow = true; mesh.frustumCulled = false; mesh.count = 0;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (L) group.remove(L.mesh);
    group.add(mesh);
    L = { mesh, cap };
    layers.set(key, L);
    return L;
  }
  function update(poses) {
    const by = new Map();
    for (const p of poses) {
      if (p.hidden) continue;
      const model = p.model || modelFor(p.kind, p.car, 2), key = p.kind + ':' + model;
      if (!by.has(key)) by.set(key, { kind: p.kind, model, list: [] });
      by.get(key).list.push(p);
    }
    for (const [key, L] of layers) if (!by.has(key)) L.mesh.count = 0;
    let count = 0;
    for (const [key, { kind, model, list }] of by) {
      const L = layer(key, kind, model, list.length);
      list.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.roll || 0, -p.heading, p.pitch || 0, 'YZX');
        dummy.updateMatrix();
        L.mesh.setMatrixAt(i, dummy.matrix);
      });
      L.mesh.count = list.length;
      L.mesh.instanceMatrix.needsUpdate = true;
      count += list.length;
    }
    return count;
  }
  return { group, update, get draws() { let n = 0; for (const L of layers.values()) if (L.mesh.count) n++; return n; }, dispose() { group.removeFromParent(); } };
}
