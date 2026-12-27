// Road Kit — three.js side of the roads: shared materials (painted in code) and a road layer that turns the pure
// geometry parts (build.js) into meshes, merged per 256 m chunk, one mesh per material, rebuilt only where something
// changed. THREE is passed in.
//
//   const layer = createRoadLayer(THREE, net, { chunk: 256 })
//   layer.group                → add to the scene
//   layer.sync()               → rebuild what changed since the last call (returns { edges, nodes, chunks, ms })
//   layer.geos                 → Map(node id → junction geometry) from the last sync
//   roadMaterial(THREE, name)  → the shared material; warmRoadMaterials(THREE) → all of them (compile at load)
import { createParts, buildEdge, buildJunction, endsFor } from './build.js';
import { junctionGeometry } from './junction.js';
import { makeCanvas, paintAsphalt, paintConcretePanel, paintSidewalk, paintCurb, paintGrass, paintGravel, paintDirt, paintDeck, paintSteelPlate, paintPaintMask, paintDecals, paintGalv, paintTiles, paintSoundWall } from './paint.js';

const caches = new WeakMap();
function cache(THREE) { if (!caches.has(THREE)) caches.set(THREE, { tex: new Map(), mat: new Map() }); return caches.get(THREE); }

export function texture(THREE, key, w, h, paint, { repeat = true, aniso = 8, srgb = true } = {}) {
  const c = cache(THREE);
  if (c.tex.has(key)) return c.tex.get(key);
  const cv = makeCanvas(w, h), ctx = cv.getContext('2d');
  paint(ctx, w, h);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  c.tex.set(key, t);
  return t;
}

export const MATERIALS = ['asphalt', 'asphaltTop', 'panel', 'walk', 'curb', 'grass', 'gravel', 'dirt', 'deck', 'barrier', 'paint', 'decal', 'rumble', 'steel', 'galv', 'tunnel', 'lamp', 'wall'];
export function roadMaterial(THREE, name) {
  const c = cache(THREE);
  if (c.mat.has(name)) return c.mat.get(name);
  const T = (k, w, h, p, o) => texture(THREE, k, w, h, p, o);
  const std = o => new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, vertexColors: true, ...o });
  let m;
  switch (name) {
    case 'asphalt': m = std({ map: T('asphalt', 1024, 1024, paintAsphalt), roughness: 0.88 }); break;
    case 'asphaltTop': m = std({ map: T('asphalt', 1024, 1024, paintAsphalt), roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); break;
    case 'panel': m = std({ map: T('panel4', 256, 2048, paintConcretePanel, { aniso: 16 }), roughness: 0.85 }); break;
    case 'walk': m = std({ map: T('walk', 256, 256, paintSidewalk), roughness: 0.9 }); break;
    case 'curb': m = std({ map: T('curb', 256, 128, paintCurb), roughness: 0.85 }); break;
    case 'grass': m = std({ map: T('grass', 512, 512, paintGrass), roughness: 1 }); break;
    case 'gravel': m = std({ map: T('gravel', 512, 512, paintGravel), roughness: 1 }); break;
    case 'dirt': m = std({ map: T('dirt', 512, 512, paintDirt), roughness: 1 }); break;
    case 'deck': m = std({ map: T('deck', 256, 256, paintDeck), roughness: 0.85 }); break;
    case 'barrier': m = std({ map: T('barrier', 256, 256, (x, w, h) => paintDeck(x, w, h, { base: '#bdb9b0', seed: 83 })), roughness: 0.8 }); break;
    case 'steel': m = std({ map: T('steel', 256, 256, paintSteelPlate), roughness: 0.55, metalness: 0.45 }); break;
    case 'galv': m = std({ map: T('galv', 256, 64, paintGalv), roughness: 0.4, metalness: 0.6 }); break;
    case 'paint': m = std({ map: T('paintmask2', 64, 256, paintPaintMask, { aniso: 16 }), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); break;
    case 'decal': m = std({ map: T('decals', 1024, 1024, paintDecals, { repeat: false }), transparent: true, depthWrite: false, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3 }); break;
    case 'rumble': m = std({ map: T('rumble', 32, 64, (x, w, h) => { x.fillStyle = '#4a4a4c'; x.fillRect(0, 0, w, h); x.fillStyle = '#1f1f21'; x.fillRect(0, 0, w, h * 0.45); x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(0, h * 0.45, w, 2); }), polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3 }); break;
    case 'tunnel': m = std({ map: T('tunnel2', 256, 256, paintTiles), roughness: 0.45 }); break;
    case 'lamp': m = std({ color: 0xfff1d0, emissive: 0xffe2b0, emissiveIntensity: 1.6, roughness: 0.4 }); break;
    case 'wall': m = std({ map: T('soundwall', 256, 256, paintSoundWall), roughness: 0.9 }); break;
    default: throw new Error('no road material ' + name);
  }
  m.name = 'roadkit-' + name;
  c.mat.set(name, m);
  return m;
}
export function warmRoadMaterials(THREE) { return MATERIALS.map(n => roadMaterial(THREE, n)); }
const CASTS = new Set(['deck', 'barrier', 'curb', 'steel', 'galv', 'wall', 'tunnel']);

/** Plain arrays → one BufferGeometry per material. */
export function partsToGroup(THREE, parts, { name = 'roads' } = {}) {
  const g = new THREE.Group(); g.name = name;
  for (const [key, P] of parts) {
    if (!P.i.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P.p, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(P.u, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(P.c, 3));
    geo.setIndex(P.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(P.i, 1) : new THREE.Uint16BufferAttribute(P.i, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, roadMaterial(THREE, key));
    mesh.name = key;
    mesh.receiveShadow = true;
    mesh.castShadow = CASTS.has(key);
    if (key === 'decal') mesh.renderOrder = 2;
    if (key === 'paint' || key === 'rumble') mesh.renderOrder = 1;
    g.add(mesh);
  }
  return g;
}

/** Merge several parts maps into one. */
function mergeParts(list) {
  const out = new Map();
  for (const parts of list) for (const [k, P] of parts) {
    if (!out.has(k)) out.set(k, { p: [], u: [], c: [], i: [] });
    const O = out.get(k), base = O.p.length / 3;
    for (const v of P.p) O.p.push(v);
    for (const v of P.u) O.u.push(v);
    for (const v of P.c) O.c.push(v);
    for (const v of P.i) O.i.push(v + base);
  }
  return out;
}

export function createRoadLayer(THREE, net, { chunk = 256 } = {}) {
  const group = new THREE.Group(); group.name = 'road-layer';
  const items = new Map();          // 'e:id' | 'n:id' → { sig, parts, chunk }
  const chunks = new Map();         // key → Group
  const layer = { group, geos: new Map(), ends: new Map() };
  const chunkKey = (x, z) => Math.floor(x / chunk) + ',' + Math.floor(z / chunk);
  function sync() {
    const t0 = performance.now();
    const geos = new Map();
    for (const n of net.nodes()) geos.set(n.id, junctionGeometry(net, n.id));
    const ends = endsFor(net, geos);
    layer.geos = geos; layer.ends = ends;
    const seen = new Set(), dirty = new Set();
    let nE = 0, nN = 0;
    for (const e of net.edges()) {
      const id = 'e:' + e.id, E = ends.get(e.id);
      const sig = e.version_ = (e.ys.length + ':' + e.kind + ':' + e.lanes + ':' + [E.tA, E.tB, E.pA, E.pB, E.nA, E.nB, E.jA, E.jB].map(v => typeof v === 'number' ? v.toFixed(2) : v).join(','));
      seen.add(id);
      const it = items.get(id);
      if (it && it.obj === e && it.sig === sig) continue;
      const B = createParts();
      buildEdge(B, net, e, E);
      const mid = e.pts[Math.floor(e.pts.length / 2)];
      if (it) dirty.add(it.chunk);
      const ck = chunkKey(mid.x, mid.z);
      items.set(id, { obj: e, sig, parts: B.parts, chunk: ck });
      dirty.add(ck); nE++;
    }
    for (const [nid, g] of geos) {
      const id = 'n:' + nid;
      seen.add(id);
      const sig = g ? JSON.stringify([g.type, g.control, g.legs.map(l => [l.edge, l.trim.toFixed(2), l.y.toFixed(2)]), g.node.y.toFixed(2)]) : '';
      const it = items.get(id);
      if (it && it.sig === sig) continue;
      const B = createParts();
      buildJunction(B, net, g);
      if (it) dirty.add(it.chunk);
      const ck = chunkKey(g.centre.x, g.centre.z);
      items.set(id, { sig, parts: B.parts, chunk: ck });
      dirty.add(ck); nN++;
    }
    for (const [id, it] of [...items]) if (!seen.has(id)) { dirty.add(it.chunk); items.delete(id); }
    for (const ck of dirty) {
      const old = chunks.get(ck);
      if (old) { group.remove(old); old.traverse(o => o.geometry?.dispose()); }
      const list = [...items.values()].filter(it => it.chunk === ck).map(it => it.parts);
      if (!list.length) { chunks.delete(ck); continue; }
      const g = partsToGroup(THREE, mergeParts(list), { name: 'chunk ' + ck });
      chunks.set(ck, g); group.add(g);
    }
    return { edges: nE, nodes: nN, chunks: dirty.size, ms: Math.round(performance.now() - t0) };
  }
  layer.sync = sync;
  layer.stats = () => { let draws = 0, tris = 0; group.traverse(o => { if (o.isMesh) { draws++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } }); return { draws, tris: Math.round(tris), chunks: chunks.size }; };
  return layer;
}
