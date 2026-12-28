// Eugene Drive — the streamed world near the player: 512 m squares built in a worker (Road Kit roads, junctions,
// furniture, footprint buildings, the pressed ground, trees) and turned into meshes here a little at a time.
// Also the questions the player asks of the ground: how high is it here, what surface, what solid thing is near.
//
//   const W = createChunks({ THREE, scene, world, heights, land, base, quality, atlas, wind })
//   W.update(x, z, dt)        load what is near, drop what is far, finish meshes within a frame budget
//   W.groundAt(x, z)           the drawn ground (the pressed 4 m grid where loaded, else the 16 m elevation)
//   W.surfaceAt(x, z, nearY)   { y, on: 'road' | 'walk' | 'ground', edge? }  (decks, sidewalks, the ground under you)
//   W.waterAt(x, z)            water surface height or null
//   W.solids(x, z, r)          buildings near as oriented boxes { x, z, w, d, yaw, y0, y1 } (Drive Kit's boxes)
//   W.insideBuilding(x, z)     true inside a footprint (the walker)
//   W.nearestRoad(x, z, within) { x, z, heading, name, kind } on a loaded square
//   W.setNight(f) · W.setGraphics(g) · W.stats() · W.ready(x, z) (every square within 300 m built)
import { CHUNK, WSTEP, WN, chunkKey, chunkOf, sqX0, heightSampler, landSampler } from '../world/format.js';
import { wanted, drops } from '../world/streamer.js';
import { chunkNetwork, groundIn, GN, GSTEP } from '../world/chunkbuild.js';
import { partsToGroup, roadMaterial } from '../../../../roadkit/js/meshes.js';
import { buildProps } from '../../../../roadkit/js/props.js';
import { surfaceQuery } from '../../../../roadkit/js/shape.js';
import { junctionGeometry } from '../../../../roadkit/js/junction.js';
import { footprintMesh, setFootprintNight } from '../../../../roadkit/js/footprints3d.js';
import { orientedBox } from '../../../../roadkit/js/footprints.js';
import { makeForest } from '../../../../treekit/js/kit.js';
import { waterMaterial, waterAttributes, waterStyle, gridWater } from '../../../../waterkit/js/kit.js';
import { trackMesh } from '../../../../transitkit/js/meshes.js';

const TREE_SPECIES = [['maple', 'oak', 'maple', 'oak', 'beech'], ['fir', 'fir', 'cedar', 'fir'], ['birch', 'poplar']];
const STREET_TREES = ['maple', 'oak', 'beech', 'maple', 'birch', 'oak'];

export function createChunks({ THREE, scene, world, heights, land, base, quality = 'high', atlas, wind = null, onBuilt = () => {} }) {
  const elevation = heightSampler(world.height, heights);
  const landAt = landSampler(world.land, land);
  const loaded = new Map();            // key → square
  const pending = new Map();           // id → key
  const queue = [];                    // finished worker answers waiting for their meshes
  const G = { radius: quality === 'low' ? 800 : quality === 'medium' ? 1050 : 1300, trees: true, props: true, buildings: true, treeQuality: quality === 'low' ? 'low' : 'medium', shadows: true };
  let finishing = false;
  let night = 0, nextId = 1, focus = [0, 0], inFlight = 0, workerReady = false;
  const group = new THREE.Group(); group.name = 'chunks'; scene.add(group);

  // ---------------------------------------------------------------- the worker
  const worker = new Worker(new URL('../world/worker.js', import.meta.url), { type: 'module' });
  const ready = new Promise(res => { worker.addEventListener('message', function on(e) { if (e.data.type === 'ready') { workerReady = true; worker.removeEventListener('message', on); res(); } }); });
  worker.postMessage({ type: 'init', world, heights: heights.buffer.slice(0), land: land.buffer.slice(0), base });
  worker.addEventListener('message', e => {
    const m = e.data;
    if (m.type === 'ready') return;
    inFlight = Math.max(0, inFlight - 1);
    const key = pending.get(m.id); pending.delete(m.id);
    const sq = loaded.get(key);
    if (!sq || sq.id !== m.id) return;                   // dropped while it was building
    if (m.type === 'chunk') queue.push(m);
    else if (m.type === 'empty') { sq.state = 'empty'; }
    else { console.warn('chunk', key, m.message); sq.state = 'failed'; }
  });

  // ---------------------------------------------------------------- materials
  const grain = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
    g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, 256, 256);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 9000; k++) { const v = r(); g.fillStyle = v > 0.5 ? `rgba(255,255,255,${(v - 0.5) * 0.5})` : `rgba(0,0,0,${(0.5 - v) * 0.45})`; const z = 1 + r() * 3; g.fillRect(r() * 256, r() * 256, z, z); }
    for (let k = 0; k < 260; k++) { g.strokeStyle = `rgba(${r() < 0.5 ? '40,60,20' : '255,255,230'},${0.06 + r() * 0.08})`; g.lineWidth = 1; g.beginPath(); const x = r() * 256, y = r() * 256; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y - 3 - r() * 6); g.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  const groundMat = new THREE.MeshStandardMaterial({ map: grain, vertexColors: true, roughness: 0.97, metalness: 0 });
  groundMat.name = 'eugene-ground';
  let waterMat = null;
  // the Willamette reads green-blue and fairly clear from its banks: the lowland lake look, flowing by the grid
  try { waterMat = waterMaterial(waterStyle('lowland_lake'), { quality: quality === 'low' ? 'low' : 'medium' }); }
  catch { waterMat = waterMaterial(waterStyle('lowland_lake'), { quality: quality === 'low' ? 'low' : 'medium' }); }

  // ---------------------------------------------------------------- building a square's meshes from the worker's arrays
  function groundMesh(gr, colors) {
    const n = gr.n, geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, x = gr.x0 + i * gr.step, z = gr.z0 + j * gr.step; pos[k * 3] = x; pos[k * 3 + 1] = gr.h[k]; pos[k * 3 + 2] = z; uv[k * 2] = x / 7; uv[k * 2 + 1] = z / 7; }
    const idx = new Uint32Array((n - 1) * (n - 1) * 6); let q = 0;
    for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, groundMat); m.receiveShadow = true; m.name = 'ground';
    return m;
  }
  function waterMesh(sq) {
    const W = sq.chunk.water; if (!W) return null;
    const n = WN + 1, grid = { nx: n, nz: n, cell: WSTEP, minX: sq.x0, minZ: sq.z0, water: Float32Array.from(W, v => (v ? v / 10 : NaN)) };
    const gw = gridWater(grid, { flow: 0.8, slopeFull: 0.004, reach: 10 });
    const pos = [], att = [], idx = [], id = new Int32Array(n * n).fill(-1);
    const vtx = (a, b, lv) => { const k = b * n + a; if (id[k] >= 0) return id[k]; id[k] = pos.length / 3; const x = sq.x0 + a * WSTEP, z = sq.z0 + b * WSTEP; pos.push(x, lv, z); const w = gw.at(x, z); const depth = Math.max(0.2, lv - groundIn(sq.ground, x, z)); att.push(depth, Math.max(0, w.shore), w.fx, w.fz); return id[k]; };
    for (let b = 0; b + 1 < n; b++) for (let a = 0; a + 1 < n; a++) {
      const ks = [[a, b], [a + 1, b], [a, b + 1], [a + 1, b + 1]], lv = ks.map(([x, z]) => W[z * n + x]).filter(v => v);
      if (!lv.length) continue;
      const L = Math.max(...lv) / 10;
      const v = ks.map(([x, z]) => vtx(x, z, W[z * n + x] ? W[z * n + x] / 10 : L));
      idx.push(v[0], v[2], v[1], v[1], v[2], v[3]);
    }
    if (!idx.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    waterAttributes(geo, att);
    const m = new THREE.Mesh(geo, waterMat); m.name = 'water'; m.receiveShadow = true; m.renderOrder = 3;
    return m;
  }
  /** The rail lines in a square: Transit Kit track (single track per mapped way), its units are 16 m tiles. */
  function railMeshes(chunk, sq) {
    if (!chunk.rail?.length) return null;
    const T = 16, grp = new THREE.Group(); grp.name = 'rail'; grp.scale.setScalar(T);
    for (const r of chunk.rail) {
      // samples every ~4 m along the mapped line (tiles), heading and distance from the polyline
      const S = [], Y = [], K = [];
      for (let i = 0; i + 1 < r.pts.length; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 4)), h = Math.atan2(bz - az, bx - ax);
        for (let k = 0; k < n || (i + 2 === r.pts.length && k === n); k++) { const f = k / n; S.push({ x: (ax + (bx - ax) * f) / T, z: (az + (bz - az) * f) / T, heading: h, s: 0 }); Y.push((r.ys[i] + (r.ys[i + 1] - r.ys[i]) * f + 0.35) / T); K.push(r.bridge ? 'bridge' : r.tunnel ? 'tunnel' : 'ground'); }
      }
      for (let k = 1; k < S.length; k++) S[k].s = S[k - 1].s + Math.hypot(S[k].x - S[k - 1].x, S[k].z - S[k - 1].z);
      if (S.length < 2) continue;
      try { grp.add(trackMesh(THREE, { samples: S, ys: Y, kinds: K, kind: 'regional', single: true, quality: quality === 'low' ? 'low' : 'medium', groundAt: (x, z) => groundIn(sq.ground, x * T, z * T) / T, waterAt: (x, z) => (waterAt(x * T, z * T) != null ? 0 : false) })); } catch (err) { console.warn('rail', err); }
    }
    return grp.children.length ? grp : null;
  }
  function solidsOf(chunk) {
    // buildings as oriented boxes (cars bump them; the walker stays out of the footprints)
    return chunk.buildings.filter(b => b.use !== 'roof').map(b => { const ob = orientedBox(b.ring); if (!ob) return null; return { x: ob.cx, z: ob.cz, w: ob.W, d: ob.L, yaw: Math.atan2(ob.ux, ob.uz), y0: -1e4, y1: 1e4, ring: b.ring, fill: ob.fill }; }).filter(Boolean);
  }
  async function finish(m) {
    const key = chunkKey(m.i, m.j), sq = loaded.get(key);
    if (!sq || sq.id !== m.id) return;
    const t0 = performance.now();
    const chunk = m.chunk; chunk.x0 = sqX0(m.i); chunk.z0 = sqX0(m.j);
    sq.chunk = chunk; sq.ground = m.ground; sq.ground.x0 = chunk.x0; sq.ground.z0 = chunk.z0;
    const g = new THREE.Group(); g.name = 'square ' + key;
    // the square is shown at once and grows a piece a frame: each piece's buffers reach the graphics card on their own
    // frame (one square's ~50 buffers in a single frame was a 100-170 ms stop while driving)
    sq.group = g; group.add(g);
    g.add(groundMesh(m.ground, m.colors));
    await nextFrame(); if (loaded.get(key) !== sq) return;
    const roads = new Map(m.roads.map(([k, p, u, c, i]) => [k, { p, u, c, i }]));
    const rg = partsToGroup(THREE, roads, { name: 'roads ' + key });
    g.add(rg);
    await nextFrame(); if (loaded.get(key) !== sq) return;
    if (m.buildings.i.length) { const bm = footprintMesh(THREE, m.buildings); bm.castShadow = G.shadows; bm.visible = G.buildings; g.add(bm); sq.buildingsMesh = bm; }
    const wm = waterMesh(sq); if (wm) g.add(wm);
    const rails = railMeshes(chunk, sq); if (rails) g.add(rails);
    // the rest on later frames (a square used to be one long stop: lag p99 170 ms while driving)
    await nextFrame(); if (loaded.get(key) !== sq) return;
    // the main thread's own copy of the network (same data → the same ids as the worker's furniture)
    const N = chunkNetwork(chunk, { groundAt: (x, z) => groundIn(sq.ground, x, z) });
    sq.net = N.net;
    sq.geos = new Map(sq.net.nodes().map(n => [n.id, junctionGeometry(sq.net, n.id)]));
    sq.surface = surfaceQuery(sq.net, (x, z) => groundIn(sq.ground, x, z), { geos: sq.geos });
    sq.solids = solidsOf(chunk);
    sq.items = m.items;
    await nextFrame(); if (loaded.get(key) !== sq) return;
    const furniture = m.items.filter(it => it.type !== 'tree');
    if (furniture.length) {
      sq.props = buildProps(THREE, furniture, { atlas, quality: quality === 'low' ? 'low' : 'high' });
      sq.props.setNight(night); sq.props.group.visible = G.props;
      g.add(sq.props.group);
    }
    sq.state = 'ready'; sq.stats = { ...m.stats, mainMs: Math.round(performance.now() - t0) };
    onBuilt(sq);
    // trees (Tree Kit, instanced, async)
    if (G.trees) plantTrees(sq, m.trees, m.items);
  }
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
  async function plantTrees(sq, list, items) {
    const trees = [];
    const r = (k) => (Math.sin(k * 12.9898) * 43758.5453) % 1;
    list.forEach((t, k) => { const sp = TREE_SPECIES[t[3]]; trees.push({ id: sp[Math.abs(Math.floor(r(k + t[0]) * 100)) % sp.length], x: t[0], y: t[1], z: t[2], rot: (k * 2.39996) % 6.283, h: t[4] }); });
    for (const it of items) if (it.type === 'tree') trees.push({ id: it.kind === 'median' ? (it.seed % 2 ? 'oak' : 'maple') : STREET_TREES[it.seed % STREET_TREES.length], x: it.x, y: it.y - 0.15, z: it.z, rot: it.h, h: (it.kind === 'median' ? 13 : 11.5) * (it.size || 1) });
    if (!trees.length) return;
    try {
      const f = await makeForest(trees, { quality: G.treeQuality, wind, shadows: G.shadows, cell: 128, vary: 0.6 });
      if (loaded.get(chunkKey(sq.i, sq.j)) !== sq || !sq.group) { f.dispose(); return; }
      sq.forest = f; sq.group.add(f.group);
      sq.treeList = trees;
    } catch (err) { console.warn('trees', err); }
  }

  // ---------------------------------------------------------------- streaming
  function drop(key) {
    const sq = loaded.get(key); if (!sq) return;
    loaded.delete(key);
    if (sq.group) { group.remove(sq.group); sq.group.traverse(o => { if (o.isMesh || o.isInstancedMesh) o.geometry?.dispose(); }); }
    sq.forest?.dispose?.();
  }
  function update(x, z) {
    focus = [x, z];
    const R = G.radius;
    for (const { i, j, key: k } of wanted(x, z, R, world.chunks, key => loaded.has(key))) {
      if (!workerReady || inFlight >= 2) break;
      const id = nextId++;
      loaded.set(k, { i, j, x0: sqX0(i), z0: sqX0(j), id, state: 'building' });
      pending.set(id, k); inFlight++;
      worker.postMessage({ type: 'build', i, j, quality, id });
    }
    // drop squares well past the radius
    for (const k of drops(x, z, R, loaded.keys())) drop(k);
    // finish one waiting square a frame (its meshes are made here, on the page's thread)
    if (queue.length && !finishing) { queue.sort((a, b) => dist2(a) - dist2(b)); finishing = true; finish(queue.shift()).catch(err => console.warn('square', err)).finally(() => { finishing = false; }); }
  }
  const dist2 = m => { const cx = sqX0(m.i) + CHUNK / 2 - focus[0], cz = sqX0(m.j) + CHUNK / 2 - focus[1]; return cx * cx + cz * cz; };

  // ---------------------------------------------------------------- questions
  const sqAt = (x, z) => { const [i, j] = chunkOf(x, z), sq = loaded.get(chunkKey(i, j)); return sq && sq.state === 'ready' ? sq : null; };
  function groundAt(x, z) { const sq = sqAt(x, z); return sq ? groundIn(sq.ground, x, z) : elevation(x, z); }
  function surfaceAt(x, z, nearY = null) { const sq = sqAt(x, z); if (!sq) return { y: elevation(x, z), on: 'ground', far: true }; return sq.surface.at(x, z, nearY); }
  function waterAt(x, z) {
    const sq = sqAt(x, z); if (!sq?.chunk?.water) return null;
    const a = Math.round((x - sq.x0) / WSTEP), b = Math.round((z - sq.z0) / WSTEP); if (a < 0 || b < 0 || a > WN || b > WN) return null;
    const v = sq.chunk.water[b * (WN + 1) + a]; return v ? v / 10 : null;
  }
  function solids(x, z, r) {
    const out = [];
    for (const sq of loaded.values()) {
      if (!sq.solids || x + r < sq.x0 - 60 || x - r > sq.x0 + CHUNK + 60 || z + r < sq.z0 - 60 || z - r > sq.z0 + CHUNK + 60) continue;
      for (const s of sq.solids) if (Math.abs(s.x - x) < r + s.d && Math.abs(s.z - z) < r + s.d) out.push(s);
    }
    return out;
  }
  function insideBuilding(x, z, pad = 0.25) {
    for (const s of solids(x, z, 2)) {
      // inside the footprint polygon, or within pad of an edge
      const ring = s.ring; let inside = false;
      for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) { const p = ring[a], q = ring[b]; if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) inside = !inside; }
      if (inside) return true;
      for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) { const p = ring[a], q = ring[b], dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / L2)); if (Math.hypot(p[0] + dx * t - x, p[1] + dz * t - z) < pad) return true; }
    }
    return false;
  }
  function nearestRoad(x, z, within = 120, filter = e => e.kind !== 'path') {
    let best = null;
    for (const sq of loaded.values()) {
      if (!sq.net) continue;
      const n = sq.net.nearest(x, z, best ? best.dist : within, filter);
      if (n && (!best || n.dist < best.dist)) { const e = sq.net.edge(n.edge); best = { ...n, name: e.name, kind: e.kind, sec: e.sec, sq }; }
    }
    return best;
  }
  function setNight(f) {
    night = f;
    for (const sq of loaded.values()) sq.props?.setNight(f);
    setFootprintNight(THREE, f);
  }
  function setGraphics(g) {
    Object.assign(G, g);
    for (const sq of loaded.values()) {
      if (sq.props) sq.props.group.visible = G.props;
      if (sq.buildingsMesh) { sq.buildingsMesh.visible = G.buildings; sq.buildingsMesh.castShadow = G.shadows; }
      if (sq.forest) sq.forest.group.visible = G.trees;
    }
  }
  function isReady(x, z, r = 300) {
    const [i0, j0] = chunkOf(x - r, z - r), [i1, j1] = chunkOf(x + r, z + r);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = chunkKey(i, j); if (!world.chunks[k]) continue;
      const sq = loaded.get(k); if (!sq || (sq.state !== 'ready' && sq.state !== 'empty' && sq.state !== 'failed')) return false;
    }
    return true;
  }
  function stats() {
    let ready = 0, building = 0, verts = 0;
    for (const sq of loaded.values()) { if (sq.state === 'ready') ready++; else if (sq.state === 'building') building++; }
    return { ready, building, queued: queue.length, loaded: loaded.size, radius: G.radius };
  }
  function loadedKeys() { return [...loaded.entries()].filter(([, s]) => s.state === 'ready').map(([k]) => k); }
  return { group, ready, update, groundAt, surfaceAt, waterAt, solids, insideBuilding, nearestRoad, setNight, setGraphics, isReady, stats, loaded, loadedKeys, elevation, landAt, sqAt, G };
}
export { GN, GSTEP };
