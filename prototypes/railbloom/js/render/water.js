// Water drawn with the Water Kit (one shader for every body; looks are uniforms): the sea as one plane at sea level
// reaching past the map's edge to the horizon, and lakes + rivers as surfaces at their own levels — each water tile plus
// a ring of bank tiles (the ground hides what is above it, so water always meets its banks, never floats beside them).
import * as THREE from 'three';
import { waterMaterial, waterAttributes, waterStyle, tickWater, setWaterScale } from '../../../../waterkit/js/kit.js';
import { N, WATER } from '../sim/worldgen.js';
import { YS } from './units.js';

/** The looks: a temperate sea, clear lakes, and a clear blue river. R7: the forest brook's shaded, tea-brown look read
 *  as a strip of tarmac from above — a river here is the lake's water, moving. */
const LOOKS = { sea: 'temperate_sea', lake: 'clear_lake', river: 'clear_lake' };
const RIVER = { shallow: '#7cc4cf', deep: '#2a7396', murk: 0.5, clarity: 1.4, caustics: 0.2, flow: 0.7, foam: 0.08, shoreFoam: 0.3 };
// from far above, fine ripples and glints alias into sparkle: keep them soft
const look = (kind) => ({ ...waterStyle(LOOKS[kind]), ...(kind === 'river' ? RIVER : {}), ripple: 0.14, glow: 0.05 });

export function createWater({ scene, mirror, quality = 'medium' }) {
  const W = mirror.world, group = new THREE.Group(); group.name = 'water';
  setWaterScale(16);              // the Water Kit works in metres; a tile is 16 m
  scene.add(group);
  const q = quality === 'low' ? 'low' : quality === 'high' ? 'high' : 'medium';

  // ---- shore distance (metres) for foam and colour, from a two-pass distance transform on tiles
  const shore = new Float32Array(N * N).fill(1e9);
  for (let i = 0; i < N * N; i++) if (!W.water[i]) shore[i] = 0;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const i = z * N + x; if (x) shore[i] = Math.min(shore[i], shore[i - 1] + 1); if (z) shore[i] = Math.min(shore[i], shore[i - N] + 1); }
  for (let z = N - 1; z >= 0; z--) for (let x = N - 1; x >= 0; x--) { const i = z * N + x; if (x < N - 1) shore[i] = Math.min(shore[i], shore[i + 1] + 1); if (z < N - 1) shore[i] = Math.min(shore[i], shore[i + N] + 1); }
  const shoreAt = (x, z) => shore[Math.max(0, Math.min(N - 1, Math.floor(z))) * N + Math.max(0, Math.min(N - 1, Math.floor(x)))] * 16;
  const groundM = (x, z) => W.H[Math.max(0, Math.min(N, z)) * (N + 1) + Math.max(0, Math.min(N, x))];

  // ---- the sea: one plane, finer near the map (waves + depth), coarse out to the horizon
  {
    const size = N * 5, segs = 160;
    const g = new THREE.PlaneGeometry(size, size, segs, segs); g.rotateX(-Math.PI / 2); g.translate(N / 2, 0, N / 2);
    const p = g.getAttribute('position'), wa = new Float32Array(p.count * 4);
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), z = p.getZ(k), inside = x >= 0 && z >= 0 && x <= N && z <= N;
      const depth = inside ? Math.max(0.2, -groundM(Math.round(x), Math.round(z))) : 30;
      wa[k * 4] = depth; wa[k * 4 + 1] = inside ? shoreAt(x, z) : 400; wa[k * 4 + 2] = 0; wa[k * 4 + 3] = 0;
    }
    waterAttributes(g, wa);
    const m = new THREE.Mesh(g, waterMaterial(look('sea'), { quality: q, dir: 0.9 }));
    m.position.y = 0.02; m.renderOrder = 1; m.name = 'sea';
    group.add(m);
  }

  // ---- lakes and rivers: per-corner water level from the water tiles around each corner (spread one tile onto banks)
  const S1 = N + 1, wlC = new Float32Array(S1 * S1).fill(NaN), kindC = new Uint8Array(S1 * S1);
  for (let pass = 0; pass < 3; pass++) {
    const next = wlC.slice();
    for (let z = 0; z <= N; z++) for (let x = 0; x <= N; x++) {
      const j = z * S1 + x;
      if (!Number.isNaN(wlC[j])) continue;
      let s = 0, n = 0, kind = 0;
      if (pass === 0) {
        for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const tx = x + dx, tz = z + dz; if (tx < 0 || tz < 0 || tx >= N || tz >= N) continue; const i = tz * N + tx; const wv = W.water[i]; if (wv === WATER.LAKE || wv === WATER.RIVER) { s += W.wl[i]; n++; kind = wv; } }
      } else {
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const jj = (z + dz) * S1 + x + dx; if (x + dx < 0 || z + dz < 0 || x + dx > N || z + dz > N || Number.isNaN(wlC[jj])) continue; s += wlC[jj]; n++; kind = kindC[jj]; }
      }
      if (n) { next[j] = s / n; kindC[j] = kind; }
    }
    wlC.set(next);
  }
  const mats = { [WATER.LAKE]: waterMaterial(look('lake'), { quality: q, dir: 0.4 }), [WATER.RIVER]: waterMaterial(look('river'), { quality: q, dir: 0.4 }) };
  for (const kind of [WATER.LAKE, WATER.RIVER]) {
    const pos = [], wa = [], idx = [];
    const vmap = new Map();
    const vert = (x, z) => {
      const j = z * S1 + x;
      let v = vmap.get(j);
      if (v !== undefined) return v;
      v = pos.length / 3; vmap.set(j, v);
      const lvl = wlC[j];
      pos.push(x, lvl * YS + 0.012, z);
      // flow along the river: toward the lower neighbour corner
      let fx = 0, fz = 0;
      if (kind === WATER.RIVER) { for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const jj = (z + dz) * S1 + x + dx; if (x + dx < 0 || z + dz < 0 || x + dx > N || z + dz > N || Number.isNaN(wlC[jj])) continue; const d = lvl - wlC[jj]; if (d > 0) { fx += dx * d; fz += dz * d; } } const l = Math.hypot(fx, fz) || 1; fx = fx / l * 1.2; fz = fz / l * 1.2; }
      wa.push(Math.max(0.1, lvl - groundM(x, z)), shoreAt(x, z), fx, fz);
      return v;
    };
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const js = [z * S1 + x, z * S1 + x + 1, (z + 1) * S1 + x, (z + 1) * S1 + x + 1];
      if (js.some(j => Number.isNaN(wlC[j]) || kindC[j] !== kind)) continue;
      // only near water tiles of this kind
      let near = false;
      for (let dz = -1; dz <= 1 && !near; dz++) for (let dx = -1; dx <= 1; dx++) { const tx = x + dx, tz = z + dz; if (tx >= 0 && tz >= 0 && tx < N && tz < N && W.water[tz * N + tx] === kind) { near = true; break; } }
      if (!near) continue;
      const a = vert(x, z), b = vert(x + 1, z), c = vert(x, z + 1), d = vert(x + 1, z + 1);
      idx.push(a, c, b, b, c, d);
    }
    if (!idx.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    waterAttributes(g, new Float32Array(wa));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mats[kind]); m.renderOrder = 1; m.name = kind === WATER.LAKE ? 'lakes' : 'rivers';
    group.add(m);
  }

  let t = 0;
  return {
    group,
    update(dt, sky) { t += dt; tickWater(t, { sky }); },
  };
}
