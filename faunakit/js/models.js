// Fauna Kit — rigged four-legged models (fal.ai, CC0, or our procedural ones) walked by js/gait.js (three.js).
//
//   import { loadAnimal, RIGS } from '<playground>/faunakit/js/models.js';
//   const a = await loadAnimal('camel_fal', { groundAt });   // a row of data/rigs.json "models"
//   scene.add(a.group);   every frame: move a.group, then a.update(dt, { speed })
//   a.stats → { triangles, texture: '1024 × 1024' | 'painted in code', licence, cost }
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { paintTexture } from './paint.js';
import { createGait } from './gait.js';
import { buildCamel } from './camel.js';
import { faunaMaterial, skinnedFrom, linColor } from './material.js';
import { hex } from './rng.js';

const ROOT = new URL('../../', import.meta.url);        // the playground folder
export const RIGS = await (await fetch(new URL('../data/rigs.json', import.meta.url))).json();
const loader = new GLTFLoader();
const cache = new Map();

/** Paint colours for an untextured model (the CC0 base mesh): back / belly / accent. */
const MODEL_PAINT = { camel: { a: '#c98f52', b: '#e6bd86', c: '#94582e' } };

export async function loadAnimal(id, { groundAt = null, quality = 'high', look } = {}) {
  const def = RIGS.models[id];
  if (!def) throw new Error('faunakit: unknown model ' + id);
  const rig = RIGS.rigs[def.rig];
  const group = new THREE.Group(); group.name = id;
  let stats, tidied = 0;
  if (def.procedural === 'camel') {
    const c = buildCamel({ quality, look });
    const mat = faunaMaterial({ instanced: false, kind: 'fur', seed: 5 });
    const u = mat.userData.fk; u.uColA.value.copy(linColor(c.colors.a)); u.uColB.value.copy(linColor(c.colors.b)); u.uColC.value.copy(linColor(c.colors.c));
    const mesh = skinnedFrom(c.arrays, c.bones, mat);
    group.add(mesh);
    stats = { triangles: c.triangles, texture: 'painted in code (256 × 256 brush picture)', licence: def.licence, cost: def.cost };
  } else {
    if (!cache.has(def.file)) cache.set(def.file, loader.loadAsync(new URL(def.file, ROOT).href));
    const src = await cache.get(def.file);
    const model = SkeletonUtils.clone(src.scene);
    // stand it up: feet on y = 0, scaled to its real height, facing +Z, centred
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const s = def.height / Math.max(1e-6, box.max.y - box.min.y);
    model.scale.setScalar(s);
    model.position.set(-(box.min.x + box.max.x) / 2 * s, -box.min.y * s, -(box.min.z + box.max.z) / 2 * s);
    let tris = 0, texSize = null;
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      const m = o.material;
      if (m?.map?.image) texSize = `${m.map.image.width} × ${m.map.image.height}`;
      if (def.paint && !m?.map) {   // an untextured model gets our painted look (rule 77)
        paintModel(o.geometry, MODEL_PAINT[def.paint]);
        const mat = faunaMaterial({ instanced: false, kind: 'fur', seed: 9 });
        const P = MODEL_PAINT[def.paint], u = mat.userData.fk;
        u.uColA.value.copy(linColor(hex(P.a))); u.uColB.value.copy(linColor(hex(P.b))); u.uColC.value.copy(linColor(hex(P.c)));
        o.material = mat; o.customDepthMaterial = mat.userData.depth;
      } else if (m && m.isMeshStandardMaterial) { m.roughness = Math.max(m.roughness, 0.8); m.metalness = 0; }
    });
    if (def.rig === 'quad_rig') { let moved = 0; model.traverse(o => { if (o.isSkinnedMesh) moved += tidyLegWeights(o, rig); }); tidied = moved; }
    if (def.treat === 'cc0') { tris = cc0Treatment(model); texSize = texSize || 'its own colours + our painted fur'; }
    group.add(model);
    stats = { triangles: Math.round(tris), texture: texSize || (def.paint ? 'none in the file — painted here' : 'none'), licence: def.licence, cost: def.cost };
  }
  const gait = createGait(group, rig, { hip: def.hip, style: def.style || {}, groundAt });
  stats.tidied = tidied;
  return { id, def, group, gait, stats, update: (dt, o) => gait.update(dt, o) };
}

/**
 * Give a plain model the attributes faunaMaterial reads: belly lighter (normal pointing down / low), back darker,
 * a painted top-light baked in, box-projected picture coordinates (the CC0 mesh has none).
 */
export function paintModel(g) {
  const pos = g.attributes.position, nrm = g.attributes.normal || (g.computeVertexNormals(), g.attributes.normal), n = pos.count;
  g.computeBoundingBox(); const bb = g.boundingBox, h = Math.max(1e-6, bb.max.y - bb.min.y);
  const paint = new Float32Array(n * 4), col = new Float32Array(n * 3), anim = new Float32Array(n * 4), piv = new Float32Array(n * 3), fold = new Float32Array(n * 3), glow = new Float32Array(n), shade = new Float32Array(n), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const y = (pos.getY(i) - bb.min.y) / h, ny = nrm.getY(i), nx = nrm.getX(i), nz = nrm.getZ(i);
    const belly = Math.min(1, Math.max(0, -ny * 0.9 + (y < 0.45 ? 0.5 : 0)));
    const top = Math.max(0, ny - 0.75) * 2.5 * (y > 0.8 ? 1 : 0);
    const b = belly * (1 - top), c = top;
    paint.set([Math.max(0, 1 - b - c), b, c, 0], i * 4);
    fold.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3);
    shade[i] = 0.68 + 0.42 * (0.65 * (ny * 0.5 + 0.5) + 0.35 * y);
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), S = 2.5;
    if (ax >= ay && ax >= az) { uv[i * 2] = pos.getZ(i) * S; uv[i * 2 + 1] = pos.getY(i) * S; }
    else if (ay >= az) { uv[i * 2] = pos.getX(i) * S; uv[i * 2 + 1] = pos.getZ(i) * S; }
    else { uv[i * 2] = pos.getX(i) * S; uv[i * 2 + 1] = pos.getY(i) * S; }
  }
  g.setAttribute('aPaint', new THREE.BufferAttribute(paint, 4));
  g.setAttribute('aAnim', new THREE.BufferAttribute(anim, 4)); g.setAttribute('aPivot', new THREE.BufferAttribute(piv, 3));
  g.setAttribute('aFold', new THREE.BufferAttribute(fold, 3));
  const misc = new Float32Array(n * 3); for (let i = 0; i < n; i++) misc[i * 3 + 1] = shade[i];
  g.setAttribute('aMisc', new THREE.BufferAttribute(misc, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/**
 * Loose bits that bone heat tied to a leg (owner 2026-11-30: the saddled camel's "forwardmost tassel and the back one
 * jump around … attached to the left bone"): a point weighted to a leg but far outside that leg (further from the leg's
 * bones than 2.2 × the leg's own thickness) and above its knee is a saddle cloth, a tassel, a strap or a belly hair —
 * its leg weight moves to the body bone the leg hangs from (spine_3 for a fore leg, hips for a hind leg).
 * Works on the bind pose, once, at load. Returns how many points were moved.
 */
export function tidyLegWeights(mesh, rig) {
  const sk = mesh.skeleton; if (!sk || !rig?.legs) return 0;
  const g = mesh.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const idx = n => sk.bones.findIndex(b => b.name === n || b.name === THREE.PropertyBinding.sanitizeNodeName(n));
  const bindPos = j => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[j].clone().invert()).applyMatrix4(mesh.bindMatrixInverse);
  const segDist = (p, a, b) => { const ab = _sub(b, a), t = Math.max(0, Math.min(1, _sub(p, a).dot(ab) / Math.max(1e-9, ab.lengthSq()))); return p.distanceTo(a.clone().addScaledVector(ab, t)); };
  const _sub = (a, b) => a.clone().sub(b);
  let moved = 0;
  const p = new THREE.Vector3();
  // the legs, and the tail too (a saddle cloth's back corner was tied to the tail and flapped with it)
  const chains = Object.entries(rig.legs).map(([k, names]) => ({ k, names, body: k[1] === 'f' ? rig.spine[rig.spine.length - 1] : rig.hips }));
  if (rig.tail?.length >= 2) chains.push({ k: 'tail', names: rig.tail, body: rig.hips, tail: true });
  for (const { k, names, body: bodyName, tail } of chains) {
    const ids = names.map(idx); if (ids.some(i => i < 0)) continue;
    const body = idx(bodyName); if (body < 0) continue;
    const pts = ids.map(bindPos);
    const segs = []; for (let i = 0; i + 1 < pts.length; i++) segs.push([pts[i], pts[i + 1]]);
    const last = pts[pts.length - 1], prev = pts[pts.length - 2]; segs.push([last, last.clone().addScaledVector(_sub(last, prev), 0.45)]);
    const B = pts[1];
    const dist = q => Math.min(...segs.map(([a, b]) => segDist(q, a, b)));
    const legW = v => { let w = 0; for (let c = 0; c < 4; c++) if (ids.includes(si.getComponent(v, c))) w += sw.getComponent(v, c); return w; };
    // the leg's own thickness: points fully on the leg, below the knee
    const ds = [];
    for (let v = 0; v < pos.count; v++) { p.fromBufferAttribute(pos, v); if ((tail || p.y < B.y) && legW(v) > 0.8) ds.push(dist(p)); }
    if (ds.length < 8) continue;
    ds.sort((a, b) => a - b); const R = ds[Math.floor(ds.length * 0.85)];
    for (let v = 0; v < pos.count; v++) {
      if (legW(v) <= 0) continue;
      p.fromBufferAttribute(pos, v);
      if ((!tail && p.y < B.y) || dist(p) < R * 2.2) continue;
      // move this leg's weights to the body bone
      let add = 0;
      for (let c = 0; c < 4; c++) if (ids.includes(si.getComponent(v, c))) { add += sw.getComponent(v, c); sw.setComponent(v, c, 0); }
      let put = false;
      for (let c = 0; c < 4 && !put; c++) if (si.getComponent(v, c) === body) { sw.setComponent(v, c, sw.getComponent(v, c) + add); put = true; }
      for (let c = 0; c < 4 && !put; c++) if (sw.getComponent(v, c) === 0) { si.setComponent(v, c, body); sw.setComponent(v, c, add); put = true; }
      moved++;
    }
  }
  if (moved) { si.needsUpdate = true; sw.needsUpdate = true; }
  return moved;
}

/**
 * Our treatment for a free low-poly model (owner 2026-11-30: "CC0 for now … so they don't read as blocky"): its flat
 * facets become smooth (points welded, normals averaged), and it gets the painted look — light baked from the top, a
 * darker belly and feet, and our brush-stroke fur picture over its own colours (box-projected; a model that already
 * has a picture keeps it). Its own colour per part stays. Returns the triangle count.
 */
export function cc0Treatment(model) {
  let tris = 0;
  const fur = paintTexture('fur', { seed: 21 }); fur.colorSpace = THREE.NoColorSpace;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model), H = Math.max(1e-6, box.max.y - box.min.y);
  model.traverse(o => {
    if (!o.isMesh) return;
    let g = o.geometry.clone();
    g.deleteAttribute('normal');
    g = mergeVertices(g, 1e-4);
    g.computeVertexNormals();
    const pos = g.attributes.position, nrm = g.attributes.normal, n = pos.count;
    g.computeBoundingBox(); const bb = g.boundingBox, h = Math.max(1e-6, bb.max.y - bb.min.y), size = Math.max(bb.max.x - bb.min.x, h, bb.max.z - bb.min.z);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = (pos.getY(i) - bb.min.y) / h, ny = nrm.getY(i);
      const v = 0.72 + 0.4 * (0.6 * (ny * 0.5 + 0.5) + 0.4 * y) - 0.12 * Math.max(0, 0.25 - y);
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const hadMap = [].concat(o.material).some(m => m?.map);
    if (!hadMap) {   // box-projected picture coordinates for the fur
      const uv = new Float32Array(n * 2), S = 6 / size;
      for (let i = 0; i < n; i++) {
        const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
        const [a, b] = ax >= ay && ax >= az ? [pos.getZ(i), pos.getY(i)] : ay >= az ? [pos.getX(i), pos.getZ(i)] : [pos.getX(i), pos.getY(i)];
        uv[i * 2] = a * S; uv[i * 2 + 1] = b * S;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    o.geometry = g;
    tris += (g.index ? g.index.count : pos.count) / 3;
    const conv = m => new THREE.MeshStandardMaterial({ color: m.color ? m.color.clone().multiplyScalar(1.12) : 0xffffff, map: m.map || fur, vertexColors: true, roughness: 0.9, metalness: 0, side: m.side });
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
    o.castShadow = true; o.receiveShadow = true;
  });
  return Math.round(tris);
}
