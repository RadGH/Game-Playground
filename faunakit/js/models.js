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
import { createGait, findBone } from './gait.js';
import { tidyLegWeights } from './tidy.js';
export { tidyLegWeights };
import { buildCamel } from './camel.js';
import { buildPet } from './pets.js';
import { buildWild } from './wild.js';
import { createSealMotion } from './wild-motion.js';
import { faunaMaterial, skinnedFrom, linColor } from './material.js';
import { hex } from './rng.js';

const ROOT = new URL('../../', import.meta.url);        // the playground folder
export const RIGS = await (await fetch(new URL('../data/rigs.json', import.meta.url))).json();
const loader = new GLTFLoader();
const cache = new Map();

/** Paint colours for an untextured model (the CC0 base mesh): back / belly / accent. */
const MODEL_PAINT = { camel: { a: '#c98f52', b: '#e6bd86', c: '#94582e' } };

/**
 * A code-built pet (js/pets.js: species, type, coat, size, eyes, seed) on our four-leg rig, walking on the gait.
 *   const p = loadPet({ species: 'dog', type: 'collie', coat: { pattern: 'tricolour', base: 'black' } }, { groundAt });
 */
export function loadPet(spec = {}, { groundAt = null, quality = 'high' } = {}) {
  const p = buildPet({ ...spec, quality });
  const mat = faunaMaterial({ instanced: false, kind: 'fur', seed: 7 + (spec.seed || 0) });
  const u = mat.userData.fk; u.uColA.value.copy(linColor(p.colors.a)); u.uColB.value.copy(linColor(p.colors.b)); u.uColC.value.copy(linColor(p.colors.c));
  const group = new THREE.Group(); group.name = 'pet ' + p.type;
  group.add(skinnedFrom(p.arrays, p.bones, mat));
  const gait = createGait(group, RIGS.rigs.quad_rig, { hip: p.hip, groundAt });
  return { id: 'pet_' + p.type, def: { label: p.label, height: p.h, hip: p.hip }, group, gait, pet: p, stats: { triangles: p.triangles, texture: 'painted in code (coat pattern + fur picture)', licence: 'ours (code)', cost: 0 }, update: (dt, o) => gait.update(dt, o) };
}

/** young: { head, legs, body, neck } — a young one by bone scale (js/young.js); the adult's model shrunk, head and legs grown back. */
export async function loadAnimal(id, { groundAt = null, quality = 'high', look, young = null } = {}) {
  const def = RIGS.models[id];
  if (!def) throw new Error('faunakit: unknown model ' + id);
  const rig = RIGS.rigs[def.rig];
  const group = new THREE.Group(); group.name = id;
  let stats, tidied = 0;
  if (def.procedural === 'wild') {   // T6: the seal and the monkey, built in code (js/wild.js)
    const w = buildWild(def.kind, { quality, look: look || def.look, seed: def.seed || 1 });
    const mat = faunaMaterial({ instanced: false, kind: def.paint || 'fur', seed: 11 });
    const u = mat.userData.fk; u.uColA.value.copy(linColor(w.colors.a)); u.uColB.value.copy(linColor(w.colors.b)); u.uColC.value.copy(linColor(w.colors.c));
    group.add(skinnedFrom(w.arrays, w.bones, mat));
    stats = { triangles: w.triangles, texture: 'painted in code (colour regions + brush picture)', licence: def.licence, cost: def.cost };
  } else if (def.procedural === 'camel') {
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
    // once per geometry: clones share it, so a second, third… animal of a kind no longer re-tidies the same points
    // (Realm Kit S3c brings herds in while you play; each re-tidy was milliseconds on the main thread)
    if (def.rig === 'quad_rig') { let moved = 0; model.traverse(o => { if (o.isSkinnedMesh && !o.geometry.userData.fkTidied) { moved += tidyLegWeights(o, rig); o.geometry.userData.fkTidied = true; } }); tidied = moved; }
    if (def.treat === 'cc0') { tris = cc0Treatment(model); texSize = texSize || 'its own colours + our painted fur'; }
    group.add(model);
    stats = { triangles: Math.round(tris), texture: texSize || (def.paint ? 'none in the file — painted here' : 'none'), licence: def.licence, cost: def.cost };
  }
  let hip = def.hip;
  if (young) {
    const model = group.children[0];
    hip = def.hip * youngBones(model, rig, young);
    reground(model);
    stats.young = { ...young };
  }
  const gait = def.motion === 'seal' ? createSealMotion(group, rig, { hip }) : createGait(group, rig, { hip, style: def.style || {}, groundAt, poles: def.poles || null });
  stats.tidied = tidied;
  return { id, def, group, gait, stats, update: (dt, o) => gait.update(dt, o) };
}

/**
 * Scale a rigged four-legged model into a young one, in place. model = the object holding the skeleton (its own scale is
 * the adult's size); the body shrinks by `body`, then the head bone grows by `head` and each leg chain's top bone by
 * `legs` (its children follow), the neck by `neck`. Returns the new hip height share (legs make it taller than `body`).
 */
export function youngBones(model, rig, { head = 1.3, legs = 1.15, body = 0.55, neck = 1 } = {}) {
  model.scale.multiplyScalar(body);
  model.position.multiplyScalar(body);
  const hb = findBone(model, rig.head); if (hb) hb.scale.multiplyScalar(head);
  if (neck !== 1) for (const n of rig.neck || []) { const b = findBone(model, n); if (b) b.scale.multiplyScalar(neck); }
  for (const k of ['lf', 'rf', 'lh', 'rh']) { const top = findBone(model, rig.legs?.[k]?.[0]); if (top) top.scale.multiplyScalar(legs); }
  model.updateMatrixWorld(true);
  return body * (1 + (legs - 1) * 0.85);
}

/** Stand a (skinned) model back on y = 0 after its bones changed: the lowest skinned point touches the ground. */
export function reground(model) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  if (Number.isFinite(box.min.y)) { model.position.y -= box.min.y; model.updateMatrixWorld(true); }
  return box;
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
