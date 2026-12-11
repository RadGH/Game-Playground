// Realm Kit — the drawn ground: picks pieces by distance (js/lod.js), has the workers build them (js/nodebuild.js),
// keeps them as three.js meshes sharing one index buffer and one material (js/groundmat.js).
//
//   const ground = createGround({ THREE, scene, realm, pool, look, quality, water })
//                                water (optional, W2): { material } — every piece with still water on it also draws
//                                its own triangles with this material (js/water3d.js): the water arrives with its ground
//   ground.update(camera)        every frame: choose, request, show / hide
//   ground.stats                 { drawn, built, pending, buildMs, tris }
//   ground.settled               true when nothing near the camera is waiting
//   ground.setQuality(q)         'low' | 'medium' | 'high' (rebuilds)
import { createLod } from './lod.js';
import { nodeIndices } from './nodebuild.js';
import { note } from './lagnote.js';

const TIERS = {
  low: { N: 16, K: 2.2, maxJobs: 6, keep: 700 },
  medium: { N: 32, K: 2.3, maxJobs: 8, keep: 900 },
  high: { N: 32, K: 2.9, maxJobs: 10, keep: 1300 },
};

export function createGround({ THREE, scene, realm, pool, look, quality = 'medium', water = null }) {
  const group = new THREE.Group(); group.name = 'ground'; scene.add(group);
  const wgroup = new THREE.Group(); wgroup.name = 'still water'; scene.add(wgroup);
  let T = TIERS[quality] || TIERS.medium;
  const S = realm.size, LEAF = 64;
  // the root covers the realm and ~1.5 realms of far view on every side
  let rootSize = LEAF; while (rootSize < S * 4) rootSize *= 2;
  const maxLevel = Math.round(Math.log2(rootSize / LEAF));
  // a height range per piece before it is built: from the plan grid (a min/max pyramid), with room for fine detail
  const g = realm.water.grid;
  const est = (x0, z0, size) => {
    if (x0 + size < 0 || z0 + size < 0 || x0 > S || z0 > S) return [-300, 4200];
    const i0 = Math.max(0, Math.floor(x0 / g.cell)), j0 = Math.max(0, Math.floor(z0 / g.cell));
    const i1 = Math.min(g.n - 1, Math.floor((x0 + size) / g.cell)), j1 = Math.min(g.n - 1, Math.floor((z0 + size) / g.cell));
    let lo = 1e9, hi = -1e9; const st = Math.max(1, Math.floor((i1 - i0) / 16));
    for (let j = j0; j <= j1; j += st) for (let i = i0; i <= i1; i += st) { const h = g.H[j * g.n + i]; if (h < lo) lo = h; if (h > hi) hi = h; }
    return [Math.min(lo, 0) - 80, hi + 450];
  };
  let lod, index, morphFns;
  const built = new Map();       // key → { mesh, node, last }
  const pending = new Set();
  const stats = { drawn: 0, built: 0, pending: 0, buildMs: 0, tris: 0, jobs: 0 };
  function setup() {
    lod = createLod({ center: [S / 2, S / 2], rootSize, maxLevel, K: T.K, far: rootSize, range: (l, i, j, n) => est(n.x0, n.z0, n.size) });
    index = new THREE.BufferAttribute(nodeIndices(T.N), 1);
    look.setMorph(l => lod.morphRange(l));
  }
  setup();

  function makeMesh(nd) {
    const geo = new THREE.BufferGeometry();
    geo.setIndex(index);
    geo.setAttribute('position', new THREE.BufferAttribute(nd.position, 3));
    geo.setAttribute('aMorph', new THREE.BufferAttribute(nd.morph, 2));
    geo.setAttribute('normal', new THREE.BufferAttribute(nd.normal, 4, true));
    geo.setAttribute('aNormP', new THREE.BufferAttribute(nd.normalP, 4, true));
    geo.setAttribute('aW0', new THREE.BufferAttribute(nd.w0, 4, true));
    geo.setAttribute('aW1', new THREE.BufferAttribute(nd.w1, 4, true));
    geo.setAttribute('aTint', new THREE.BufferAttribute(nd.tint, 4, true));
    geo.setAttribute('aRock', new THREE.BufferAttribute(nd.rock, 4, true));
    geo.setAttribute('aRule', new THREE.BufferAttribute(nd.rule, 4, true));
    geo.setAttribute('aWater', new THREE.BufferAttribute(nd.water, 2));
    geo.setAttribute('aWLook', new THREE.BufferAttribute(nd.wlook, 4));
    const lo = nd.minH - 20, hi = Math.max(nd.maxH, nd.minH + 1) + 20;
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(0, lo, 0), new THREE.Vector3(nd.size, hi, nd.size));
    geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(geo, look.material); note('ground piece ' + nd.key);
    if (look.shadows) { mesh.castShadow = true; mesh.customDepthMaterial = look.depthMaterial; }
    mesh.position.set(nd.x0, 0, nd.z0); mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    mesh.visible = false; mesh.name = 'ground ' + nd.key;
    group.add(mesh);
    // W2: the still water on this piece — the same triangles at the water's level, drawn where it is over the ground
    if (water && nd.wet > 0) {
      const wm = new THREE.Mesh(geo, water.material); wm.name = 'water ' + nd.key; wm.renderOrder = 2;
      wm.position.copy(mesh.position); wm.matrixAutoUpdate = false; wm.updateMatrix(); wm.visible = false;
      wgroup.add(wm); mesh.userData.water = wm;
    }
    return mesh;
  }
  const drop = b => { b.mesh.removeFromParent(); b.mesh.userData.water?.removeFromParent(); b.mesh.geometry.dispose(); };
  function request(n) {
    if (pending.has(n.key) || built.has(n.key)) return;
    pending.add(n.key);
    const ver = version;
    pool.call({ op: 'node', node: { level: n.level, i: n.i, j: n.j, size: n.size, x0: n.x0, z0: n.z0, N: T.N } }, undefined, undefined, true).then(m => {
      pending.delete(n.key);
      if (ver !== version) return;
      const nd = m.node;
      stats.buildMs = stats.buildMs * 0.9 + nd.ms * 0.1;
      lod.setRange(nd.key, nd.minH - 5, nd.maxH + 5);
      built.set(nd.key, { mesh: makeMesh(nd), node: nd, last: frame });
    }).catch(err => { pending.delete(n.key); console.error(err); });
  }
  let frame = 0, version = 0;
  const cam = [0, 0, 0];
  let lastWant = 0;
  function update(camera) {
    frame++;
    cam[0] = camera.position.x; cam[1] = camera.position.y; cam[2] = camera.position.z;
    const { draw, want } = lod.select(cam, k => built.has(k));
    for (const b of built.values()) { b.mesh.visible = false; if (b.mesh.userData.water) b.mesh.userData.water.visible = false; }
    let tris = 0, wet = 0;
    for (const n of draw) { const b = built.get(n.key); b.mesh.visible = true; b.last = frame; tris += T.N * T.N * 2; if (b.mesh.userData.water) { b.mesh.userData.water.visible = true; wet++; } }
    // ask for the most urgent pieces, a few in flight at a time
    let room = T.maxJobs - pending.size;
    for (const n of want) { if (room <= 0) break; if (!pending.has(n.key)) { request(n); room--; } }
    lastWant = want.length;
    // forget pieces not drawn for a while, the farthest first, above the keep limit
    // never a coarser piece over what is drawn now: it is what the view falls back to when you turn or rise, and
    // without it the view had nothing to stand in for a moment (the empty-ground flashes on phones, 2026-12-10)
    if (built.size > T.keep && frame % 10 === 0) {
      const keepUp = new Set();
      for (const n of draw) for (let l = n.level - 1, i = n.i >> 1, j = n.j >> 1; l >= 0; l--, i >>= 1, j >>= 1) { const k = `${l}:${i}:${j}`; if (keepUp.has(k)) break; keepUp.add(k); }
      const old = [...built.entries()].filter(([k, b]) => frame - b.last > 120 && !keepUp.has(k)).sort((a, b) => a[1].last - b[1].last);
      // a few at a time (freeing hundreds at once was a stall on phones)
      for (const [k, b] of old.slice(0, Math.min(16, built.size - T.keep))) { drop(b); built.delete(k); }
    }
    stats.drawn = draw.length; stats.built = built.size; stats.pending = pending.size; stats.tris = tris; stats.want = lastWant; stats.water = wet;
  }
  return {
    group, waterGroup: wgroup, update, stats,
    /** The drawn pieces with their built data (tests / tools). */
    drawnNodes() { const out = []; for (const b of built.values()) if (b.mesh.visible) out.push(b.node); return out; },
    get settled() { return pending.size === 0 && lastWant === 0; },
    get lod() { return lod; },
    /** The levels as the shader slides them, finest first: { s (vertex spacing m), start, end (morph metres) }
     *  (the trees stand on the same drawn ground: js/trees3d.js). */
    levels() {
      const out = [];
      for (let l = maxLevel; l >= 1 && out.length < 6; l--) { const [start, end] = lod.morphRange(l); out.push({ s: lod.sizeOf(l) / T.N, start, end }); }
      return out;
    },
    setQuality(q) {
      T = TIERS[q] || TIERS.medium; version++;
      for (const b of built.values()) drop(b);
      built.clear(); pending.clear(); setup();
    },
  };
}
