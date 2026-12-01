// Net Kit page — the 3D fly view: the network's own ground (the 2 m grid, drawn with World Build's GRID SPLIT so the
// drawn surface IS the walked one), water, road ribbons at their graded heights, every crossing drawn by the House Kit
// (describeBridge → the kit's atlas), the towns and walls from the kit's planner, optional Biome Kit dressing.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { describeBridge } from '../../housekit/js/describe.js';
import { ROAD } from './roads.js';
import { NET } from './network.js';

export async function createView(el, { hk, quality = 'medium' }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = quality !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#a9c6dc');
  scene.fog = new THREE.Fog('#a9c6dc', 500, 1500);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 4000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.49; controls.minDistance = 6; controls.maxDistance = 1600;
  scene.add(new THREE.HemisphereLight('#dfeaf5', '#5a5040', 1.25));
  const sun = new THREE.DirectionalLight('#fff1dc', 2.1);
  sun.castShadow = renderer.shadowMap.enabled; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 500 });
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);
  const groups = {};
  for (const k of ['ground', 'water', 'roads', 'bridges', 'towns', 'walls', 'dressing']) { groups[k] = new THREE.Group(); groups[k].name = k; scene.add(groups[k]); }
  let net = null, fly = null, dressing = null, dressOn = false, layers = {};

  function resize() { const r = el.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(el);

  function clear(g) { for (const m of [...g.children]) { m.traverse?.(o => { o.geometry?.dispose?.(); }); g.remove(m); } }

  /** The ground: the fine grid, one vertex per grid point (or every 2nd on a phone), the diagonal as the walk uses it. */
  function groundMesh(step) {
    const g = net.T.fine, nx = Math.floor((g.nx - 1) / step) + 1, nz = Math.floor((g.nz - 1) / step) + 1;
    const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), W = net.water.data;
    let lo = Infinity, hi = -Infinity; for (const v of g.data) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const grass = new THREE.Color('#7f9d55'), dry = new THREE.Color('#a8a26a'), rock = new THREE.Color('#8f8b80'), sand = new THREE.Color('#c9b68a'), mud = new THREE.Color('#7a6a52'), c = new THREE.Color();
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const gi = i * step, gk = k * step, j = gk * g.nx + gi, h = g.data[j], o = (k * nx + i) * 3;
      pos[o] = g.minX + gi * g.cell; pos[o + 1] = h; pos[o + 2] = g.minZ + gk * g.cell;
      const sx = (g.data[gk * g.nx + Math.min(g.nx - 1, gi + 1)] - g.data[gk * g.nx + Math.max(0, gi - 1)]) / (2 * g.cell), sz = (g.data[Math.min(g.nz - 1, gk + 1) * g.nx + gi] - g.data[Math.max(0, gk - 1) * g.nx + gi]) / (2 * g.cell);
      const slope = Math.hypot(sx, sz), t = (h - lo) / (hi - lo || 1);
      c.copy(grass).lerp(dry, Math.min(1, t * 0.9)).lerp(rock, Math.min(1, Math.max(0, (slope - 0.35) * 2.5)));
      const w = W[j]; if (!Number.isNaN(w)) c.lerp(w > h ? mud : sand, 0.75);
      col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
    }
    const idx = [];
    for (let k = 0; k < nz - 1; k++) for (let i = 0; i < nx - 1; i++) {
      const a = k * nx + i, b = a + 1, d = a + nx, e = d + 1;
      idx.push(a, d, b, b, d, e);                      // GRID SPLIT: the diagonal from (i, k+1) to (i+1, k)
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    m.receiveShadow = true; m.name = 'ground';
    return m;
  }

  /** Water: the surface over every wet grid cell (the surface carried a cell onto the dry shore so its edge tucks under the bank). */
  function waterMesh(step) {
    const g = net.water, nx = Math.floor((g.nx - 1) / step) + 1, nz = Math.floor((g.nz - 1) / step) + 1, S = new Float32Array(nx * nz).fill(NaN);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) S[k * nx + i] = g.data[k * step * g.nx + i * step];
    const wet = Uint8Array.from(S, v => (Number.isNaN(v) ? 0 : 1));
    for (let pass = 0; pass < 2; pass++) { const S2 = S.slice(); for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const j = k * nx + i; if (!Number.isNaN(S[j])) continue; let m = -Infinity; for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, kk = k + dk; if (ii >= 0 && kk >= 0 && ii < nx && kk < nz && !Number.isNaN(S[kk * nx + ii])) m = Math.max(m, S[kk * nx + ii]); } if (m > -Infinity) S2[j] = m; } S.set(S2); }
    const pos = [], idx = [], map = new Int32Array(nx * nz).fill(-1);
    const vert = j => { if (map[j] < 0) { map[j] = pos.length / 3; pos.push(g.minX + (j % nx) * step * g.cell, S[j], g.minZ + Math.floor(j / nx) * step * g.cell); } return map[j]; };
    for (let k = 0; k < nz - 1; k++) for (let i = 0; i < nx - 1; i++) {
      const a = k * nx + i, b = a + 1, d = a + nx, e = d + 1;
      if (!(wet[a] || wet[b] || wet[d] || wet[e]) || [a, b, d, e].some(j => Number.isNaN(S[j]))) continue;
      idx.push(vert(a), vert(d), vert(b), vert(b), vert(d), vert(e));
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color: '#4c8fb4', specular: '#cfe6f5', shininess: 60, transparent: true, opacity: 0.84, depthWrite: false }));
    m.renderOrder = 2; m.name = 'water';
    return m;
  }

  /** Road ribbons at their graded height (+ the kit's lift), skirts down into the ground; none on decks or under a town's own streets. */
  function roadMesh() {
    const pos = [], col = [], idx = [], c = new THREE.Color();
    const streetAt = (x, z) => net.towns.some(t => t.desc.streets.some(s => segD(x, z, s.from, s.to) < 3));
    for (const rd of net.roads) {
      c.set(ROAD.tiers[rd.tier].surface[1]).multiplyScalar(0.92);
      const half = rd.width / 2, P = rd.pts, N = P.length;
      const deckEnd = i => (rd.deckSeg[i] || rd.deckSeg[i - 1]);
      let run = [];
      const flush = () => {
        if (run.length >= 2) {
          const base = pos.length / 3;
          run.forEach((i, q) => {
            const a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1, px = tz / tl, pz = -tx / tl;
            const y = rd.y[i] + (deckEnd(i) ? 0 : NET.lift);
            for (const [s, dy] of [[-1, -0.45], [-1, 0], [1, 0], [1, -0.45]]) { pos.push(P[i][0] + px * half * s * (dy ? 1.04 : 1), y + dy, P[i][1] + pz * half * s * (dy ? 1.04 : 1)); col.push(c.r * (dy ? 0.7 : 1), c.g * (dy ? 0.7 : 1), c.b * (dy ? 0.7 : 1)); }
            if (q) { const o = base + (q - 1) * 4, n = o + 4; idx.push(o + 1, n + 1, o + 2, o + 2, n + 1, n + 2, o, n, o + 1, o + 1, n, n + 1, o + 2, n + 2, o + 3, o + 3, n + 2, n + 3); }
          });
        }
        run = [];
      };
      for (let i = 0; i < N; i++) {
        if (i && rd.deckSeg[i - 1]) { flush(); }
        if (streetAt(P[i][0], P[i][1])) { flush(); continue; }
        run.push(i);
      }
      flush();
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    m.receiveShadow = true; m.name = 'roads';
    return m;
  }
  const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };

  /** House Kit parts → one mesh on the kit's material. */
  function kitMesh(fill, name) {
    const sink = hk.kit.sink(); fill(sink);
    if (!sink.n) return null;
    const m = new THREE.Mesh(sink.geometry(), hk.kit.material); m.name = name; m.castShadow = m.receiveShadow = true;
    return m;
  }

  function build(n) {
    net = n;
    for (const g of Object.values(groups)) clear(g);
    dressing = null;
    const step = quality === 'low' ? 2 : 1;
    groups.ground.add(groundMesh(step));
    groups.water.add(waterMesh(step));
    groups.roads.add(roadMesh());
    const bridges = kitMesh(sink => { for (const c of net.crossings) hk.kit.addParts(sink, describeBridge(c.spec, hk.styles).parts); }, 'bridges');
    if (bridges) groups.bridges.add(bridges);
    for (const t of net.towns) {
      const town = kitMesh(sink => { for (const h of t.houses) hk.kit.addParts(sink, h.parts, { at: h.house.at, facing: h.house.facing, y0: h.house.floorY }); hk.kit.addParts(sink, t.world); }, 'town ' + t.id);
      if (town) groups.towns.add(town);
      const wall = kitMesh(sink => { for (const h of t.wallHouses) hk.kit.addParts(sink, h.parts, { at: h.house.at, facing: h.house.facing, y0: h.house.floorY }); hk.kit.addParts(sink, t.wallParts); }, 'walls ' + t.id);
      if (wall) groups.walls.add(wall);
    }
    const [x0, z0, x1, z1] = net.T.bounds;
    scene.fog.near = (x1 - x0) * 0.6; scene.fog.far = (x1 - x0) * 1.8;
    overview();
    if (dressOn) dress();
    apply();
  }

  /** Biome Kit dressing: trees, shrubs and rocks by a simple climate, kept off roads, water, decks and towns. */
  async function dress() {
    if (!net || dressing === net) return;
    const mark = net;
    const B = await import('../../biomekit/js/kit.js');
    const g = net.T, [x0, z0, x1, z1] = g.bounds, cell = 4, nx = Math.ceil((x1 - x0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1;
    const mask = new Uint8Array(nx * nz);
    const markDisk = (x, z, r) => { for (let k = Math.max(0, Math.floor((z - r - z0) / cell)); k <= Math.min(nz - 1, Math.ceil((z + r - z0) / cell)); k++) for (let i = Math.max(0, Math.floor((x - r - x0) / cell)); i <= Math.min(nx - 1, Math.ceil((x + r - x0) / cell)); i++) if (Math.hypot(x0 + i * cell - x, z0 + k * cell - z) <= r) mask[k * nx + i] = 1; };
    for (const rd of net.roads) for (let i = 0; i < rd.pts.length; i += 1) markDisk(rd.pts[i][0], rd.pts[i][1], rd.width / 2 + 4);
    for (const c of net.crossings) { const s = c.spec; for (let t = 0; t <= 1; t += 0.1) markDisk(s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t, (c.bridgeWidth ?? s.width) / 2 + 5); }
    for (const p of net.places) markDisk(p.at[0], p.at[1], p.radius + 15);
    const W = net.water;
    const wetNear = (x, z) => { for (const [dx, dz] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) { const i = Math.round((x + dx - W.minX) / W.cell), k = Math.round((z + dz - W.minZ) / W.cell); if (i >= 0 && k >= 0 && i < W.nx && k < W.nz && !Number.isNaN(W.data[k * W.nx + i])) return true; } return false; };
    const avoid = (x, z) => { const i = Math.round((x - x0) / cell), k = Math.round((z - z0) / cell); return (i >= 0 && k >= 0 && i < nx && k < nz && mask[k * nx + i]) || wetNear(x, z); };
    let lo = Infinity, hi = -Infinity; for (const v of g.fine.data) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const biomeAt = (x, z) => {
      const h = (g.heightAt(x, z) - lo) / (hi - lo || 1), n = Math.sin(x * 0.011 + z * 0.007) + Math.sin(x * 0.005 - z * 0.013);
      if (net.rivers.some(r => r.box && x > r.box[0] - 30 && x < r.box[2] + 30 && z > r.box[1] - 30 && z < r.box[3] + 30) && wetNear(x, z + 12)) return 'riparian';
      if (h > 0.78) return 'hills';
      return n > 0.6 ? 'temperate_mixed' : n < -0.5 ? 'meadow' : 'temperate_deciduous';
    };
    const plan = B.planRegion({ biomeAt, bounds: [x0 + 10, z0 + 10, x1 - 10, z1 - 10], seed: net.seed, groundAt: g.heightAt, avoid, density: quality === 'low' ? 0.12 : 0.3, scan: 16 });
    if (mark !== net) return;
    const group = await B.buildBiome(plan, { quality: quality === 'low' ? 'low' : 'medium', groundAt: g.heightAt, ground: false, grass: false });
    if (mark !== net) return;
    clear(groups.dressing); groups.dressing.add(group); dressing = net;
    groups.dressing.userData.counts = plan.counts;
    apply();
  }

  function apply() {
    groups.water.visible = layers.rivers !== false;
    groups.roads.visible = groups.bridges.visible = layers.roads !== false;
    groups.towns.visible = layers.towns !== false;
    groups.walls.visible = layers.walls !== false;
    groups.dressing.visible = !!layers.dress;
  }

  function overview() {
    const [x0, z0, x1, z1] = net.T.bounds, size = x1 - x0;
    controls.target.set((x0 + x1) / 2, net.T.heightAt(0, 0), (z0 + z1) / 2);
    camera.position.set(controls.target.x - size * 0.15, size * 0.55, controls.target.z + size * 0.75);
    controls.update(); fly = null;
  }
  /** Fly to look at a crossing from the side, a little above the deck. */
  function flyTo(c, { instant = false, dist = null } = {}) {
    const s = c.spec, mx = (s.a[0] + s.b[0]) / 2, mz = (s.a[1] + s.b[1]) / 2, my = (s.ya + s.yb) / 2;
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz) || 1, px = dz / L, pz = -dx / L;
    const D = dist ?? Math.max(16, c.length * 1.15);
    const to = { t: new THREE.Vector3(mx, my - 0.5, mz), p: new THREE.Vector3(mx + px * D + dx / L * D * 0.35, my + D * 0.32, mz + pz * D + dz / L * D * 0.35) };
    if (instant) { controls.target.copy(to.t); camera.position.copy(to.p); controls.update(); fly = null; return; }
    fly = { t0: performance.now(), from: { t: controls.target.clone(), p: camera.position.clone() }, to };
  }

  let running = true;
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (fly) { const u = Math.min(1, (now - fly.t0) / 1100), e = u * u * (3 - 2 * u); controls.target.lerpVectors(fly.from.t, fly.to.t, e); camera.position.lerpVectors(fly.from.p, fly.to.p, e); if (u >= 1) fly = null; }
    controls.update();
    // the sun's shadow box follows what the camera looks at
    sun.target.position.copy(controls.target); sun.position.copy(controls.target).add(new THREE.Vector3(-80, 160, 60));
    renderer.render(scene, camera);
  }
  resize(); requestAnimationFrame(frame);

  return {
    renderer, scene, camera, controls,
    setNet: build,
    setLayers(l) { layers = { ...layers, ...l }; if (layers.dress && !dressOn) { dressOn = true; dress(); } apply(); },
    flyTo, overview, resize,
    /** look at a place from above and to the south */
    lookAt(p, D = p.radius * 2.6) { const y = net.T.heightAt(p.at[0], p.at[1]); controls.target.set(p.at[0], y, p.at[1]); camera.position.set(p.at[0] + D * 0.35, y + D * 0.75, p.at[1] + D * 0.85); controls.update(); fly = null; },
    dressingReady: () => dressing === net,
    stats: () => { let tris = 0; scene.traverse(o => { if (o.isMesh && o.visible && o.geometry?.index) tris += o.geometry.index.count / 3; else if (o.isMesh && o.geometry?.attributes?.position) tris += o.geometry.attributes.position.count / 3; }); return { triangles: Math.round(tris), calls: renderer.info.render.calls, dressing: groups.dressing.userData.counts || null }; },
  };
}
