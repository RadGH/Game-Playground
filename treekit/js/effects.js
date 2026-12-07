// Tree Kit — leaf effects (round 3, 2026-11-30, owner: "effects like falling leaves and leaf piles").
//
// FALLING LEAVES are one draw call for the whole scene and cost the processor nothing per frame: every leaf is a small
// square whose whole life is worked out in the vertex shader from the wind's own clock (uWindWave.z) — it starts somewhere
// in its tree's crown, tumbles down, drifts downwind by the same push that bends the trees (js/wind.js owWindPush),
// lands, lies flat for a few seconds, shrinks away and starts again from a new spot in the crown (a hash of its cycle).
// Leaves only fall from the trees you hand it, so a game passes the trees near the camera now and then.
//
//   const fall = createFallingLeaves({ wind, sources, count, season, looks })
//     wind     a createWind() object (required: the leaves read its clock and push)
//     sources  [{ x, z, y0, y1, r, ground }]  a crown: leaves start between y0 and y1 within r of (x, z), land on `ground`
//              (treeSource(x, z, groundY, tree) makes one from a built tree's height and radius)
//     count    how many leaves are in the air at once (default 300)
//     season   'spring' (pink petals) | 'summer' (a few green) | 'autumn' (reds, golds, browns) | 'winter' (a few brown)
//   fall.mesh (add to the scene) · fall.setSources(list) · fall.setSeason(s) · fall.dispose()
//
// LEAF PILES are a low mound of earth covered in flat leaves lying every which way (and LEAF LITTER, a flat carpet
// round a tree's foot). They use the tree card material, so they wear the same snow as the trees.
//
//   makeLeafPile({ seed, radius, height, season, lod, flat }) → BufferGeometry
//   await makeLeafPiles(list, { season, quality, wind, heightAt? }) → { group, stats, dispose() }   list: [{ x, z, y?, r?, rot?, flat? }]
//     (heightAt(x, z): flat litter is laid leaf by leaf on the ground — real-size leaves that follow slopes)
import * as THREE from 'three';
import { cardAtlas, CARD_CELLS_ONLY } from './cards.js';
import { WIND_GLSL } from './wind.js';
import { treeMaterials } from './materials.js';

const TAU = Math.PI * 2;
function rngOf(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const cards = () => (typeof document !== 'undefined' ? cardAtlas() : CARD_CELLS_ONLY);

/** Which single-leaf pictures (data/leaves.json cards.single looks) fall in each season, with weights. */
export const SEASON_LEAVES = Object.freeze({
  spring: [[6, 6], [0, 1]],
  summer: [[0, 3], [7, 1]],
  autumn: [[1, 3], [2, 3], [3, 2], [4, 2], [5, 2]],
  winter: [[4, 2], [7, 1]],
});
/** How many leaves are in the air, as a share of `count`, by season (summer: the odd leaf; autumn: the full fall). */
const SEASON_SHARE = { spring: 0.6, summer: 0.2, autumn: 1, winter: 0.12 };

const pickLook = (r, season) => {
  const list = SEASON_LEAVES[season] || SEASON_LEAVES.autumn, total = list.reduce((s, [, w]) => s + w, 0);
  let x = r() * total; for (const [look, w] of list) { x -= w; if (x <= 0) return look; } return list[0][0];
};

/** A falling-leaf source from a tree standing at x, z on ground y: leaves start in the crown's lower two thirds. */
export function treeSource(x, z, ground, tree) {
  const h = tree.height ?? tree.h ?? 18, r = tree.radius ?? tree.crown ?? h * 0.3;
  return { x, z, y0: ground + h * 0.4, y1: ground + h * 0.9, r: r * 0.85, ground };
}

const FALL_VERTEX = /* glsl */`
  {
    float life = uLeafLife.x;
    float tt = uWindWave.z + aMore.z * life;
    float cyc = floor(tt / life), age = fract(tt / life) * life;
    vec2 h = fract(sin(vec2(cyc * 12.9898 + aMore.z * 78.233, cyc * 39.346 + aMore.z * 11.135)) * 43758.5453);
    float ang = h.x * 6.2831853, rad = sqrt(h.y) * aSrc.w;
    vec3 p0 = vec3(aSrc.x + cos(ang) * rad, mix(aSrc2.y, aSrc.y, fract(h.x * 7.13 + h.y * 3.7)), aSrc.z + sin(ang) * rad);
    float fall = uLeafLife.y * (0.75 + 0.5 * fract(aMore.z * 5.3));
    float tLand = max(0.0, (p0.y - aSrc2.x) / fall);
    float tf = min(age, tLand);
    float push = owWindPush(p0.xz);
    vec3 pos = p0;
    pos.y -= fall * tf;
    pos.xz += uWind.xy * (0.35 + push * 2.4) * tf + vec2(sin(tf * 2.3 + aMore.z * 20.0), cos(tf * 1.7 + aMore.z * 13.0)) * 0.7;
    float landed = step(tLand, age);
    pos.y = max(pos.y, aSrc2.x + 0.03);
    // tumble while falling (two turning axes), flat on the ground once landed
    float a1 = tf * (2.2 + fract(aMore.z * 3.1) * 3.0) + aMore.z * 10.0, a2 = tf * 1.3 + aMore.z * 4.0;
    vec3 q = position * aMore.w;
    vec3 qx = vec3(q.x, q.y * cos(a1), q.y * sin(a1));
    vec3 qf = vec3(qx.x * cos(a2) + qx.z * sin(a2), qx.y, -qx.x * sin(a2) + qx.z * cos(a2));
    float g = aMore.z * 31.0;
    vec3 qg = vec3(q.x * cos(g) - q.y * sin(g), 0.0, q.x * sin(g) + q.y * cos(g));
    vec3 local = mix(qf, qg, landed);
    float rest = age - tLand;
    float k = landed > 0.5 ? clamp(1.0 - (rest - uLeafLife.z) / 1.5, 0.0, 1.0) : smoothstep(0.0, 0.5, age);
    transformed = pos + local * k;
  }`;

export function createFallingLeaves({ wind, sources = [], count = 300, season = 'autumn', life = 16, fall = 1.2, rest = 5, size = 0.22 } = {}) {
  if (!wind) throw new Error('treekit: createFallingLeaves needs a wind (createWind())');
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index; geo.setAttribute('position', quad.getAttribute('position')); geo.setAttribute('uv', quad.getAttribute('uv')); geo.setAttribute('normal', quad.getAttribute('normal'));
  const aSrc = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4), aSrc2 = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2);
  const aMore = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4), aCellR = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  geo.setAttribute('aSrc', aSrc); geo.setAttribute('aSrc2', aSrc2); geo.setAttribute('aMore', aMore); geo.setAttribute('aCellR', aCellR);
  const atlas = cards();
  const mat = new THREE.MeshLambertMaterial({ map: atlas.texture, alphaTest: 0.45, side: THREE.DoubleSide });
  mat.userData.kind = 'leaf';                    // material kind tag (pixel-art pass ink)
  const uLeafLife = { value: new THREE.Vector3(life, fall, rest) };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, wind.uniforms, { uLeafLife });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSrc; attribute vec2 aSrc2; attribute vec4 aMore; attribute vec4 aCellR; uniform vec3 uLeafLife;\n' + WIND_GLSL)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + FALL_VERTEX)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = vec2(mix(aCellR.x, aCellR.z, uv.x), mix(aCellR.y, aCellR.w, uv.y));\n#endif');
  };
  mat.customProgramCacheKey = () => 'tk-falling-leaves';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.name = 'falling leaves'; mesh.castShadow = false; mesh.receiveShadow = true;
  let cur = season;
  function fill() {
    const r = rngOf(7), n = sources.length;
    const active = n ? Math.round(count * (SEASON_SHARE[cur] ?? 1)) : 0;
    for (let i = 0; i < count; i++) {
      const s = sources[Math.floor(r() * Math.max(1, n)) % Math.max(1, n)] || { x: 0, z: 0, y0: 0, y1: 0, r: 0, ground: 0 };
      aSrc.setXYZW(i, s.x, s.y1, s.z, s.r); aSrc2.setXY(i, s.ground ?? 0, s.y0);
      const look = pickLook(r, cur), c = atlas.cell('single', look);
      aMore.setXYZW(i, s.ground ?? 0, s.y0, r(), size * (0.8 + r() * 0.5) * (look === 6 ? 0.7 : 1));
      aCellR.setXYZW(i, c.u0, c.v0, c.u1, c.v1);
    }
    geo.instanceCount = active;
    for (const a of [aSrc, aSrc2, aMore, aCellR]) a.needsUpdate = true;
  }
  fill();
  return {
    mesh, uniforms: { uLeafLife },
    get count() { return geo.instanceCount; },
    setSources(list) { sources = list || []; fill(); },
    setSeason(s) { cur = s; fill(); },
    dispose() { mesh.removeFromParent(); geo.dispose(); quad.dispose(); mat.dispose(); },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Leaf piles and leaf litter
// ---------------------------------------------------------------------------------------------------------------------
/**
 * One pile: a low mound (or a flat carpet, `flat`) with leaves lying on it every which way. Attributes match a tree's
 * (position, normal, uv, color, aWind, aSway) so it draws with the tree card material (wind 0: it does not sway).
 */
export function makeLeafPile({ seed = 1, radius = 1.2, height = 0.35, season = 'autumn', lod = 0, flat = false } = {}) {
  const r = rngOf(seed * 97 + 3), at = cards();
  const pos = [], nor = [], uv = [], col = [], idx = [];
  const H = flat ? 0.02 : height;
  const dome = (x, z) => { const d = Math.min(1, Math.hypot(x, z) / radius); return H * (1 - d * d) * (1 - d * 0.2); };
  const v = (x, y, z, n, u, vv, c) => { pos.push(x, y, z); nor.push(n[0], n[1], n[2]); uv.push(u, vv); col.push(c[0], c[1], c[2]); return pos.length / 3 - 1; };
  // the mound: a low dome under the leaves, in the brown leaf's solid middle
  if (!flat) {
    const sides = lod === 0 ? 9 : 6, c4 = at.cell('single', 4), mu = (c4.u0 + c4.u1) / 2, mv = (c4.v0 + c4.v1) / 2;
    const top = v(0, H, 0, [0, 1, 0], mu, mv, [0.55, 0.45, 0.4]);
    const ring = [];
    for (let s = 0; s <= sides; s++) { const a = s / sides * TAU, k = 1 + 0.12 * Math.sin(a * 3 + seed); ring.push(v(Math.cos(a) * radius * k, -0.03, Math.sin(a) * radius * k, [Math.cos(a) * 0.5, 0.85, Math.sin(a) * 0.5], mu, mv, [0.42, 0.34, 0.3])); }
    const mid = [];
    for (let s = 0; s <= sides; s++) { const a = s / sides * TAU, k = 0.6 * (1 + 0.1 * Math.sin(a * 2 + seed)); mid.push(v(Math.cos(a) * radius * k, dome(Math.cos(a) * radius * k, Math.sin(a) * radius * k), Math.sin(a) * radius * k, [Math.cos(a) * 0.3, 0.95, Math.sin(a) * 0.3], mu, mv, [0.5, 0.4, 0.35])); }
    for (let s = 0; s < sides; s++) { idx.push(top, mid[s + 1], mid[s]); idx.push(mid[s], mid[s + 1], ring[s + 1], mid[s], ring[s + 1], ring[s]); }
  }
  // the leaves: flat cards lying on the dome, turned every which way, a little tilted
  const n = Math.round((flat ? 34 : 46) * (lod === 0 ? 1 : lod === 1 ? 0.6 : 0.35) * Math.max(0.5, radius / 1.2));
  for (let k = 0; k < n; k++) {
    const a = r() * TAU, d = Math.sqrt(r()) * radius * 0.98, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const y = dome(x, z) + 0.01 + k * 0.0006, s = (0.16 + r() * 0.12) * (flat ? 1 : 1.1), rot = r() * TAU, tilt = (r() - 0.5) * 0.5;
    const look = pickLook(r, season), c = at.cell('single', look), shade = 0.75 + r() * 0.35;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const base = pos.length / 3;
    for (const [cx, cz, u, vv] of [[-1, -1, c.u0, c.v0], [1, -1, c.u1, c.v0], [1, 1, c.u1, c.v1], [-1, 1, c.u0, c.v1]]) {
      const lx = (cx * cs - cz * sn) * s, lz = (cx * sn + cz * cs) * s;
      v(x + lx, y + cx * tilt * s, z + lz, [0, 1, 0], u, vv, [shade, shade, shade]);
    }
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  const g = new THREE.BufferGeometry();
  const count = pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aWind', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  const sway = new Float32Array(count * 4); for (let i = 0; i < count; i++) sway[i * 4] = 1e4;
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 4));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

/**
 * Litter carpets that lie ON the ground (Oathwild #210: a carpet scaled up from a 1 m disc made each leaf a metre wide
 * and stayed one flat plane, hovering over any slope). Every leaf keeps its real size (0.25-0.45 m, the storybook big
 * leaf), and each of its four corners sits on `heightAt` — so the carpet follows bumps and slopes. Carpets are merged
 * per `chunk` metres (one draw per chunk, culled with it). Same vertex layout as makeLeafPile.
 */
function litterChunks(list, { heightAt, season, lod, chunk = 64 }) {
  const at = cards(), byChunk = new Map();
  for (const p of list) { const k = `${Math.floor(p.x / chunk)},${Math.floor(p.z / chunk)}`; if (!byChunk.has(k)) byChunk.set(k, []); byChunk.get(k).push(p); }
  const out = [];
  const dens = lod === 0 ? 2.6 : lod === 1 ? 1.7 : 1.0;      // leaves per square metre
  for (const items of byChunk.values()) {
    const pos = [], nor = [], uv = [], col = [], idx = [];
    for (const p of items) {
      const R = p.r ?? 1.2, r = rngOf(Math.floor(Math.abs(p.x * 131 + p.z * 977)) + 7);
      const n = Math.min(260, Math.round(Math.PI * R * R * dens));
      for (let k = 0; k < n; k++) {
        // denser near the trunk, thinning to the edge
        const a = r() * TAU, d = Math.pow(r(), 0.65) * R, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
        const s = 0.13 + r() * 0.09, rot = r() * TAU, cs = Math.cos(rot), sn = Math.sin(rot);
        const look = pickLook(r, season), c = at.cell('single', look), shade = 0.72 + r() * 0.35, lift = 0.03 + (k % 7) * 0.003;
        const base = pos.length / 3;
        for (const [cx, cz, u, vv] of [[-1, -1, c.u0, c.v0], [1, -1, c.u1, c.v0], [1, 1, c.u1, c.v1], [-1, 1, c.u0, c.v1]]) {
          const wx = x + (cx * cs - cz * sn) * s, wz = z + (cx * sn + cz * cs) * s;
          pos.push(wx, heightAt(wx, wz) + lift, wz); nor.push(0, 1, 0); uv.push(u, vv); col.push(shade, shade, shade);
        }
        idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }
    }
    if (!idx.length) continue;
    const g = new THREE.BufferGeometry(), count = pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aWind', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    const sway = new Float32Array(count * 4); for (let i = 0; i < count; i++) sway[i * 4] = 1e4;
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 4));
    g.setIndex(idx); g.computeBoundingSphere();
    out.push(g);
  }
  return out;
}

/** Many piles / litter carpets, instanced (one draw per look: mound or flat). With `heightAt(x, z)`, flat carpets are
 *  laid leaf by leaf on the ground instead (litterChunks). */
export async function makeLeafPiles(list, { season = 'autumn', quality = 'medium', wind = null, looks = 2, heightAt = null } = {}) {
  const lod = quality === 'high' ? 0 : quality === 'low' ? 2 : 1;
  const mats = await treeMaterials({ cheap: quality === 'low', wind });
  const group = new THREE.Group(); group.name = 'leaf piles';
  const geos = new Map(), byKey = new Map();
  let triangles = 0;
  if (heightAt) {
    const ground = litterChunks(list.filter(p => p.flat), { heightAt, season, lod });
    ground.forEach((g, i) => { const m = new THREE.Mesh(g, mats.card); m.receiveShadow = true; m.name = 'leaf litter ' + i; group.add(m); geos.set('g' + i, g); triangles += g.index.count / 3; });
    list = list.filter(p => !p.flat);
  }
  for (const p of list) { const k = `${p.flat ? 'f' : 'm'}${Math.floor(Math.abs(Math.sin(p.x * 12.9 + p.z * 78.2) * 43758.5) % looks)}`; if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(p); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const [k, items] of byKey) {
    const flat = k[0] === 'f', look = +k.slice(1);
    const geo = makeLeafPile({ seed: 11 + look * 37, radius: 1, height: 0.3, season, lod, flat }); geos.set(k, geo);
    const m = new THREE.InstancedMesh(geo, mats.card, items.length);
    items.forEach((p, i) => { q.setFromAxisAngle(up, p.rot ?? (p.x * 3.1 + p.z) % TAU); const r = p.r ?? 1.2; s.set(r, flat ? 1 : r * 0.9, r); v.set(p.x, p.y ?? 0, p.z); m.setMatrixAt(i, m4.compose(v, q, s)); });
    m.receiveShadow = true; m.castShadow = false; m.computeBoundingSphere(); m.name = 'leaf piles ' + k; group.add(m);
    triangles += geo.index.count / 3 * items.length;
  }
  // the leaf-by-leaf litter carpets (64 m pieces, one draw each) only near the camera: a 0.2 m leaf is a few pixels at
  // 80 m, and 150 pieces are 150 draws (Oathwild P3 2026-12-06). update(cameraPosition, far): pieces past far are hidden
  const chunks = group.children.filter(m => m.name.startsWith('leaf litter'));
  const update = (at, far = 0) => {
    if (!far || !at) return;
    for (const m of chunks) { const b = m.geometry.boundingSphere; m.visible = Math.hypot(b.center.x - at.x, b.center.z - at.z) - b.radius < far; }
  };
  return { group, update, stats: { piles: list.length, meshes: group.children.length, triangles }, dispose() { group.removeFromParent(); for (const g of geos.values()) g.dispose(); } };
}
