// Roads, drawn per chunk (land tile) as one mesh with one textured material (an atlas of street / avenue / highway /
// concrete): each road tile is a junction disc plus a ribbon to each tile it links to, following the ground; bridge
// tiles stand on their planned deck height with railings and piers to the ground or river bed; where a road goes into a
// hill a portal is set into the slope, and the tunnel itself is not drawn (an underground view will show it).
import * as THREE from 'three';
import { N, WATER } from '../sim/worldgen.js';
import { DIRS, STRUCT } from '../sim/consts.js';
import { YS, CHUNK, CN, groundY } from './units.js';
import { makeCanvas } from './canvas.js';

const WIDTH = [0, 0.52, 0.78, 0.94];
const COLS = 4;      // atlas columns: 0 street, 1 avenue, 2 highway, 3 concrete

function roadAtlas() {
  const w = 256, h = 256, c = makeCanvas(w * COLS, h), g = c.getContext('2d');
  let s = 11; const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const asphalt = (x0, base) => {
    g.fillStyle = base; g.fillRect(x0, 0, w, h);
    for (let k = 0; k < 2600; k++) { const v = 40 + rnd() * 40; g.fillStyle = `rgba(${v},${v},${v + 4},0.35)`; g.fillRect(x0 + rnd() * w, rnd() * h, 1.5, 1.5); }
  };
  // street: worn asphalt, kerb edges, a dashed white centre line
  asphalt(0, '#4a4b4f');
  g.fillStyle = '#b9b6ad'; g.fillRect(0, 0, 10, h); g.fillRect(w - 10, 0, 10, h);
  g.fillStyle = 'rgba(240,240,230,0.85)'; for (let y = 0; y < h; y += 64) g.fillRect(w / 2 - 3, y + 8, 6, 36);
  // avenue: darker, double yellow centre, dashed lane lines
  asphalt(w, '#3f4044');
  g.fillStyle = '#b9b6ad'; g.fillRect(w, 0, 8, h); g.fillRect(2 * w - 8, 0, 8, h);
  g.fillStyle = '#e8c547'; g.fillRect(w + w / 2 - 7, 0, 4, h); g.fillRect(w + w / 2 + 3, 0, 4, h);
  g.fillStyle = 'rgba(240,240,230,0.8)'; for (let y = 0; y < h; y += 64) { g.fillRect(w + w * 0.27 - 2, y + 10, 4, 30); g.fillRect(w + w * 0.73 - 2, y + 10, 4, 30); }
  // highway: pale concrete lanes, solid edge lines, dashed lanes
  asphalt(2 * w, '#55565a');
  g.fillStyle = '#e8e6de'; g.fillRect(2 * w + 12, 0, 4, h); g.fillRect(3 * w - 16, 0, 4, h);
  g.fillStyle = '#d9b443'; g.fillRect(2 * w + w / 2 - 2, 0, 4, h);
  g.fillStyle = 'rgba(240,240,230,0.8)'; for (let y = 0; y < h; y += 64) for (const f of [0.3, 0.7]) g.fillRect(2 * w + w * f - 2, y + 6, 4, 32);
  // concrete for decks, piers and portals
  g.fillStyle = '#9d9a92'; g.fillRect(3 * w, 0, w, h);
  for (let k = 0; k < 2200; k++) { const v = 120 + rnd() * 60; g.fillStyle = `rgba(${v},${v},${v - 6},0.3)`; g.fillRect(3 * w + rnd() * w, rnd() * h, 2, 2); }
  g.fillStyle = 'rgba(60,58,54,0.35)'; for (let y = 0; y < h; y += 32) g.fillRect(3 * w, y, w, 2);
  g.fillStyle = '#121214'; g.fillRect(3 * w, 0, 16, 16);   // the tunnel mouth's dark
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createRoads({ scene, mirror }) {
  const W = mirror.world, group = new THREE.Group(); group.name = 'roads';
  scene.add(group);
  const mat = new THREE.MeshStandardMaterial({ map: roadAtlas(), roughness: 0.88, metalness: 0, side: THREE.DoubleSide, emissive: '#ffb860', emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const meshes = new Array(CN * CN).fill(null);

  const yOf = (i) => {
    const x = i % N, z = (i - x) / N;
    return mirror.struct[i] === STRUCT.GROUND ? groundY(W, x + 0.5, z + 0.5) : mirror.roadH[i] * YS;
  };

  function build(c) {
    const cx = c % CN, cz = (c - cx) / CN;
    const P = [], UV = [], I = [];
    const quad = (a, b, cc, d, col, u0, u1, v0, v1) => {   // a b / c d, counter-clockwise seen from above
      const n = P.length / 3;
      P.push(...a, ...b, ...cc, ...d);
      const U0 = (col + u0) / COLS, U1 = (col + u1) / COLS;
      UV.push(U0, v0, U1, v0, U0, v1, U1, v1);
      I.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
    };
    const box = (x0, y0, z0, x1, y1, z1) => {    // concrete box (piers, deck sides)
      const f = [[[x0, y1, z0], [x1, y1, z0], [x0, y1, z1], [x1, y1, z1]], [[x0, y0, z1], [x1, y0, z1], [x0, y1, z1], [x1, y1, z1]], [[x1, y0, z0], [x0, y0, z0], [x1, y1, z0], [x0, y1, z0]],
        [[x0, y0, z0], [x0, y0, z1], [x0, y1, z0], [x0, y1, z1]], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z1], [x1, y1, z0]]];
      for (const [a, b, cc, d] of f) quad(cc, d, a, b, 3, 0.1, 0.9, 0, Math.max(0.3, (y1 - y0) * 2));
    };
    for (let tz = cz * CHUNK; tz < (cz + 1) * CHUNK; tz++) for (let tx = cx * CHUNK; tx < (cx + 1) * CHUNK; tx++) {
      const i = tz * N + tx, k = mirror.road[i];
      if (!k) continue;
      const st = mirror.struct[i];
      const L = mirror.roadDir[i];
      if (st === STRUCT.TUNNEL) {
        // portals where the tunnel meets a ground road
        for (let d = 0; d < 8; d++) if (L & (1 << d)) {
          const jx = tx + DIRS[d][0], jz = tz + DIRS[d][1], j = jz * N + jx;
          if (mirror.struct[j] !== STRUCT.GROUND) continue;
          portal(P, UV, I, tx + 0.5 + DIRS[d][0] * 0.5, tz + 0.5 + DIRS[d][1] * 0.5, d, WIDTH[k], groundY(W, tx + 0.5 + DIRS[d][0] * 0.5, tz + 0.5 + DIRS[d][1] * 0.5), quad, box);
        }
        continue;
      }
      const cxw = tx + 0.5, czw = tz + 0.5, y0 = yOf(i) + 0.025, w = WIDTH[k], col = k - 1;
      let links = 0;
      for (let d = 0; d < 8; d++) if (L & (1 << d)) {
        links++;
        const [dx, dz] = DIRS[d], len = Math.hypot(dx, dz) * 0.5;
        const j = (tz + dz) * N + tx + dx;
        const yEdge = mirror.struct[j] === STRUCT.TUNNEL ? y0 : (st === STRUCT.GROUND && mirror.struct[j] === STRUCT.GROUND) ? null : (y0 + yOf(j) + 0.025) / 2;
        const ux = dx / (len * 2), uz = dz / (len * 2), px = -uz * w / 2, pz = ux * w / 2;
        const steps = 3;
        for (let s = 0; s < steps; s++) {
          const t0 = s / steps, t1 = (s + 1) / steps;
          const ax = cxw + dx * 0.5 * t0, az = czw + dz * 0.5 * t0, bx = cxw + dx * 0.5 * t1, bz = czw + dz * 0.5 * t1;
          const ya = yEdge == null ? groundY(W, ax, az) + 0.025 : y0 + (yEdge - y0) * t0;
          const yb = yEdge == null ? groundY(W, bx, bz) + 0.025 : y0 + (yEdge - y0) * t1;
          const v0 = (t0 * len) * 2, v1 = (t1 * len) * 2;
          quad([ax - px, ya, az - pz], [ax + px, ya, az + pz], [bx - px, yb, bz - pz], [bx + px, yb, bz + pz], col, 0, 1, v0, v1);
        }
        if (st === STRUCT.BRIDGE) {
          // deck sides and railings along this half
          const ye = yEdge ?? y0;
          for (const sgn of [-1, 1]) {
            const ox = px * sgn * 1.04, oz = pz * sgn * 1.04;
            quad([cxw + ox, y0 - 0.12, czw + oz], [cxw + ox + dx * 0.5, ye - 0.12, czw + oz + dz * 0.5], [cxw + ox, y0 + 0.05, czw + oz], [cxw + ox + dx * 0.5, ye + 0.05, czw + oz + dz * 0.5], 3, 0.2, 0.8, 0, 0.3);
            quad([cxw + ox, y0 + 0.05, czw + oz], [cxw + ox + dx * 0.5, ye + 0.05, czw + oz + dz * 0.5], [cxw + ox * 0.96, y0 + 0.05, czw + oz * 0.96], [cxw + ox * 0.96 + dx * 0.5, ye + 0.05, czw + oz * 0.96 + dz * 0.5], 3, 0.2, 0.8, 0, 0.3);
          }
          // underside
          quad([cxw + px * 1.04, y0 - 0.12, czw + pz * 1.04], [cxw - px * 1.04, y0 - 0.12, czw - pz * 1.04], [cxw + px * 1.04 + dx * 0.5, ye - 0.12, czw + pz * 1.04 + dz * 0.5], [cxw - px * 1.04 + dx * 0.5, ye - 0.12, czw - pz * 1.04 + dz * 0.5], 3, 0, 1, 0, 1);
        }
      }
      // the junction: an octagon at the centre (also a dead end's round end)
      const r = w / 2, n0 = P.length / 3;
      P.push(cxw, y0 + 0.001, czw); UV.push((col + 0.3) / COLS, 0.012);
      for (let a = 0; a < 8; a++) { const ang = a / 8 * Math.PI * 2 + Math.PI / 8; P.push(cxw + Math.cos(ang) * r * 1.03, y0 + 0.001, czw + Math.sin(ang) * r * 1.03); UV.push((col + 0.3) / COLS, 0.012); }
      for (let a = 0; a < 8; a++) I.push(n0, n0 + 1 + ((a + 1) % 8), n0 + 1 + a);
      // piers under every other bridge tile, down to the ground or the river bed
      if (st === STRUCT.BRIDGE && (tx + tz) % 2 === 0) {
        const gy = W.water[i] ? (W.H[tz * (N + 1) + tx] * YS) : groundY(W, cxw, czw);
        const pw = Math.min(0.18, w * 0.25);
        box(cxw - pw, Math.min(gy, y0) - 0.4, czw - pw, cxw + pw, y0 - 0.12, czw + pw);
      }
    }
    if (meshes[c]) { group.remove(meshes[c]); meshes[c].geometry.dispose(); meshes[c] = null; }
    if (!I.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; m.userData.chunk = c;
    meshes[c] = m; group.add(m);
  }

  for (let c = 0; c < CN * CN; c++) build(c);
  // street lights at night: the roads take a warm glow (the night picture reads as a lit street plan)
  // (R7: night is brighter now — at 0.16 the streets read as dirt tracks)
  const setNight = (k) => { mat.emissiveIntensity = k * 0.03; };
  return { group, build, meshes, setNight };
}

/** A tunnel mouth at (x, z) facing link direction d (pointing into the hill), set into the slope. */
function portal(P, UV, I, x, z, d, w, gy, quad, box) {
  const [dx, dz] = DIRS[d], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, px = -uz, pz = ux;
  const hw = w * 0.62, h = 0.42, t = 0.16;
  // the face: a concrete frame around a dark mouth
  const ox = x - ux * 0.04, oz = z - uz * 0.04;
  const corner = (a, b, y) => [ox + px * a + ux * b, y, oz + pz * a + uz * b];
  // two side pillars and a lintel as boxes along the facing
  const bx = (a0, a1, y0, y1) => {
    const p = [corner(a0, 0, y0), corner(a1, 0, y0), corner(a0, 0, y1), corner(a1, 0, y1), corner(a0, t, y0), corner(a1, t, y0), corner(a0, t, y1), corner(a1, t, y1)];
    quad(p[2], p[3], p[0], p[1], 3, 0, 1, 0, 0.5);  // front
    quad(p[6], p[7], p[2], p[3], 3, 0, 1, 0, 0.3);  // top
  };
  bx(-hw - 0.12, -hw, gy - 0.2, gy + h);
  bx(hw, hw + 0.12, gy - 0.2, gy + h);
  bx(-hw - 0.12, hw + 0.12, gy + h - 0.1, gy + h + 0.08);
  // the dark mouth (uses the darkest strip of the highway column's edge... a plain dark quad)
  const n = P.length / 3;
  P.push(...corner(-hw, 0.02, gy - 0.05), ...corner(hw, 0.02, gy - 0.05), ...corner(-hw, 0.02, gy + h - 0.1), ...corner(hw, 0.02, gy + h - 0.1));
  const U = 3.02 / COLS; UV.push(U, 0.02, U, 0.02, U, 0.02, U, 0.02);
  I.push(n + 2, n + 3, n, n, n + 3, n + 1);
}
