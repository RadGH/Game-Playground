// Realm Kit — the towns and bridges drawn (W3 / S3). The House Kit's own pieces near, stand-in blocks further out.
//
//   const towns = createTowns({ THREE, scene, realm, pool, quality, look, shadows });
//   await towns.ready                 the House Kit loaded and the far stand-ins built (shaders warmed by js/warm.js)
//   each frame: towns.update(camera)  starts / finishes the near builds, a few milliseconds a frame
//   towns.colliders(x, z, r)          the buildings' and bridges' collider boxes near a point (world: { x, z, w, d, yaw, y0, y1 })
//   towns.stats                       { near, building, mid, bridges, ms, worst }
//
// Bands (planetkit/js/towns.js did this on the planet; here the world is flat, so a town is its own frame turned by yaw):
//   NEAR  (camera within ~1.6 km; 1.1 km on Low) the real House Kit settlement: every house, street, fence and prop,
//         laid out in a worker (js/townbuild.js), fetched in batches from that one worker and put together a few
//         milliseconds a frame (the kit's sinks, then each geometry attribute in its own step) — never a long frame.
//   MID   (to ~14 km; 9 km on Low) one box + roof block per house in its wall and roof colours, all towns in two
//         instanced draws, hazed like the ground; a town's blocks hide when its real town is up.
//   Bridges: the House Kit bridge of each crossing (js/network.js picked the kind), built the same way within ~3.5 km.
import { AIR_GLSL } from './groundmat.js';
import { note } from './lagnote.js';

export const TOWN_LOD = {
  low: { near: 1100, far: 1500, mid: 9000, bridge: 2200, budget: 2 },
  medium: { near: 1600, far: 2100, mid: 14000, bridge: 3500, budget: 2.5 },
  high: { near: 1900, far: 2500, mid: 16000, bridge: 4000, budget: 3 },
};
const CHUNK = 48;                  // metres per near mesh (smaller: each attribute copy and upload stays short)
const GEO_STEPS = [['position', 'pos', 3, false], ['normal', 'nrm', 3, false], ['uv', 'uv', 2, false], ['tile', 'tile', 4, true], ['color', 'col', 4, true], ['hkCut', 'cut', 4, false]];

export function createTowns({ THREE, scene, realm, pool, quality = 'medium', look = null, shadows = false, nearAir = false }) {
  const Q = TOWN_LOD[quality] || TOWN_LOD.medium, hkQ = quality === 'low' ? 'low' : 'medium';
  const net = realm.net || { towns: [], bridges: [] };
  const group = new THREE.Group(); group.name = 'towns'; scene.add(group);
  const stats = { near: 0, building: null, mid: 0, bridges: 0, ms: 0, worst: 0, slices: 0 };
  const T = net.towns.map((t, i) => ({ t, i, near: null, job: null, mid: null, boxes: null, worker: i, tier: t.tier ?? null, sites: false, siteHouses: new Map(), stages: new Map(), siteBoxes: [] }));
  const B = net.bridges.map((b, i) => ({ b, i, mesh: null, job: null, boxes: null, at: [(b.spec.a[0] + b.spec.b[0]) / 2, (b.spec.a[1] + b.spec.b[1]) / 2] }));

  // ---------------- the House Kit (one material for every town and bridge)
  let hk = null;
  const hkReady = import('../../housekit/js/housekit.js').then(m => m.createHouseKit({ quality: hkQ })).then(k => {
    hk = k;
    // R6 (owner report realmkit 313: "Bridges and roads inside towns are also too dark and deep colors"): in a realm the
    // kit's atlas reads dark and deep next to the painted, sky-lit ground — its colours opened up a little (gamma 0.86 on
    // the painted colour) and a share of each colour kept in the shade (no near-black planks or cobbles)
    { const M = k.material, prev = M.onBeforeCompile, k0 = M.customProgramCacheKey?.bind(M);
      M.onBeforeCompile = (sh, r) => { prev?.call(M, sh, r); sh.fragmentShader = sh.fragmentShader
        .replace('diffuseColor *= sampledDiffuseColor;', 'diffuseColor *= sampledDiffuseColor;\n        diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(0.86));\n        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))), diffuseColor.rgb, 0.82);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.1;'); };
      M.customProgramCacheKey = () => (k0 ? k0() : '') + '|rk-lift'; M.needsUpdate = true; }
    // a stand-in triangle carries the kit's material from the start, so the warm-up builds its shaders behind the
    // loading screen (no stall when the first town comes into reach)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1e5, 0, 0.1, -1e5, 0, 0, -1e5, 0.1], 3));
    const m = new THREE.Mesh(g, k.material); m.frustumCulled = false; m.name = 'housekit warm'; m.castShadow = m.receiveShadow = shadows; group.add(m);   // (the same shadow settings as the towns: the same shader)
    return k;
  });

  // ---------------- the far stand-ins: blocks + roofs, every town in two instanced draws, hazed like the ground
  const midMat = new THREE.MeshLambertMaterial({ vertexColors: false, name: 'town blocks', fog: !nearAir });      // (nearAir: its own haze below is the only one)
  midMat.onBeforeCompile = sh => {
    if (look) for (const k of ['uSunDir', 'uSunCol', 'uSkyCol', 'uGroundCol', 'uHazeCol', 'uHazeSun', 'uHazeDensity', 'uHazeFall', 'uCamPos', 'uFog']) sh.uniforms[k] = look.uniforms[k];
    sh.vertexShader = 'varying vec3 vAirW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 aw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        aw = instanceMatrix * aw;
      #endif
        vAirW = (modelMatrix * aw).xyz; }`);
    if (look) sh.fragmentShader = 'varying vec3 vAirW;\n' + AIR_GLSL + sh.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = applyAir(gl_FragColor.rgb, vAirW);\n#include <tonemapping_fragment>');
  };
  midMat.customProgramCacheKey = () => 'realmkit-town-mid' + (look ? '-air' : '');
  const boxGeo = new THREE.BoxGeometry(1, 1, 1); boxGeo.translate(0, 0.5, 0);
  // a gable roof along local x: ridge at height 1, eaves at 0, ±0.5 across
  const roofGeo = (() => {
    const p = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0, -0.5, 0, 0.5, -0.5, 1, 0, 0.5, 1, 0, -0.5, 0, 0.5, 0.5, 1, 0, 0.5, 0, 0.5,
      -0.5, 0, -0.5, -0.5, 1, 0, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 1, 0];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
  })();
  let walls = null, roofs = null, allShapes = null, onShapes = null;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _y = new THREE.Vector3(0, 1, 0);
  async function buildMid() {
    if (walls) { group.remove(walls); group.remove(roofs); walls.dispose?.(); roofs.dispose?.(); walls = roofs = null; }
    const res = await Promise.all(T.map(s => pool.call({ op: 'townShapes', town: s.t.id, tier: s.tier }).then(r => r.shapes).catch(e => { console.warn('realmkit town shapes', e.message); return []; })));
    const n = res.reduce((a, r) => a + r.length, 0); if (!n) return;
    walls = new THREE.InstancedMesh(boxGeo, midMat, n); roofs = new THREE.InstancedMesh(roofGeo, midMat, n);
    walls.name = 'town blocks'; roofs.name = 'town roofs';
    let k = 0;
    res.forEach((shapes, ti) => {
      T[ti].mid = { from: k, to: k + shapes.length, shapes };
      for (const h of shapes) {
        _q.setFromAxisAngle(_y, h.yaw);
        _m.compose(_p.set(h.x, h.y0, h.z), _q, _s.set(h.w * 0.98, h.y1 - h.y0, h.d * 0.98)); walls.setMatrixAt(k, _m); walls.setColorAt(k, _c.set(h.wall));
        // the ridge along the house's longer side
        const along = h.w >= h.d, q2 = along ? _q : new THREE.Quaternion().setFromAxisAngle(_y, h.yaw + Math.PI / 2);
        _m.compose(_p.set(h.x, h.y1, h.z), q2, _s.set((along ? h.w : h.d) + 0.6, h.rise, (along ? h.d : h.w) + 0.8)); roofs.setMatrixAt(k, _m); roofs.setColorAt(k, _c.set(h.roof));
        k++;
      }
    });
    for (const m of [walls, roofs]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); m.castShadow = shadows; m.receiveShadow = shadows; group.add(m); }
    stats.mid = n; allShapes = res.flat(); onShapes?.(allShapes);
  }
  /** Hide (or show again) one town's blocks: its real town is up. */
  function showMid(s, on) {
    if (!s.mid || !walls) return;
    for (let k = s.mid.from; k < s.mid.to; k++) {
      const h = s.mid.shapes[k - s.mid.from];
      if (on) { _q.setFromAxisAngle(_y, h.yaw); _m.compose(_p.set(h.x, h.y0, h.z), _q, _s.set(h.w * 0.98, h.y1 - h.y0, h.d * 0.98)); walls.setMatrixAt(k, _m);
        const along = h.w >= h.d, q2 = along ? _q : new THREE.Quaternion().setFromAxisAngle(_y, h.yaw + Math.PI / 2); _m.compose(_p.set(h.x, h.y1, h.z), q2, _s.set((along ? h.w : h.d) + 0.6, h.rise, (along ? h.d : h.w) + 0.8)); roofs.setMatrixAt(k, _m); }
      else { _m.makeScale(0, 0, 0); walls.setMatrixAt(k, _m); roofs.setMatrixAt(k, _m); }
    }
    walls.instanceMatrix.needsUpdate = true; roofs.instanceMatrix.needsUpdate = true;
  }

  // ---------------- near: the House Kit pieces, put together a few ms a frame
  let job = null;            // the one build running
  async function fetchTown(s) {
    const w = s.worker;
    const plan = await pool.callAt(w, { op: 'townPlan', town: s.t.id, quality: hkQ, tier: s.tier, sites: s.sites });
    s.job.boxes = plan.boxes; s.job.sites = plan.sites || [];
    for (let k = 0; k < plan.batches; k++) {
      if (s.job?.cancel) return;
      const r = await pool.callAt(w, { op: 'townBatch', town: s.t.id, k, quality: hkQ, tier: s.tier, sites: s.sites });
      s.job.queue.push(...r.items);
    }
    s.job.fetched = true;
  }
  async function fetchBridge(s) {
    const r = await pool.call({ op: 'bridgeParts', i: s.i, quality: hkQ });
    s.job.boxes = r.boxes; s.job.queue.push({ world: r.world }); s.job.fetched = true;
  }
  function start(s, kind) {
    s.job = { kind, s, queue: [], fetched: false, sinks: new Map(), meshes: [], finishing: null, ms: 0, cancel: false, t0: performance.now() };
    job = s.job; stats.building = kind === 'town' ? s.t.id : 'bridge' + s.i;
    (kind === 'town' ? fetchTown(s) : fetchBridge(s)).catch(e => { console.warn('realmkit towns: build failed', e.message); if (s.job) s.job.failed = true; });
  }
  function step(budget) {
    const j = job; if (!j || !hk) return;
    const t0 = performance.now(), left = () => performance.now() - t0 < budget;
    if (j.failed || j.cancel) { const g = j.group; j.s.job = null; job = null; stats.building = null; if (g) disposeNear(j.s); return; }
    const sinkAt = (x, z) => { const k = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`; let sk = j.sinks.get(k); if (!sk) { sk = hk.kit.sink(); j.sinks.set(k, sk); } return sk; };
    while (j.queue.length && left()) {
      const it = j.queue[0]; it.k ??= 0;
      if (it.house) {
        const H = it.house, frame = { at: H.at, facing: H.facing, y0: H.floorY, cut: { tag: tagOf(j.s, H.tag), w: H.w, d: H.d, seed: 0.5 } }, sk = sinkAt(H.at[0], H.at[1]);
        if (H.site && !it.k) j.s.siteHouses.set(H.id, H);
        while (it.k < it.parts.length && left()) { hk.kit.addParts(sk, it.parts.slice(it.k, it.k + 8), frame); it.k += 8; }
        if (it.k >= it.parts.length) j.queue.shift();
      } else {
        while (it.k < it.world.length && left()) { const p = it.world[it.k++]; hk.kit.addParts(sinkAt(p.p?.[0] ?? 0, p.p?.[2] ?? 0), [p]); }
        if (it.k >= it.world.length) j.queue.shift();
      }
    }
    if (j.fetched && !j.queue.length) {
      j.finishing ||= [...j.sinks.values()].filter(sk => sk.n).map(sk => ({ sk, g: new THREE.BufferGeometry(), step: 0 }));
      while (j.finishing.length && left()) {
        const f = j.finishing[0], v = f.sk.n * 3;
        if (f.step < GEO_STEPS.length) { const [name, key, size, norm] = GEO_STEPS[f.step++]; if (f.sk[key]) f.g.setAttribute(name, new THREE.BufferAttribute(f.sk[key].slice(0, v * size), size, norm)); continue; }
        f.g.computeBoundingSphere(); f.g.computeBoundingBox();
        const mesh = new THREE.Mesh(f.g, hk.material); mesh.castShadow = mesh.receiveShadow = shadows; j.meshes.push(mesh); j.finishing.shift();
      }
      if (!j.finishing.length) { finish(j); return; }
    }
    const used = performance.now() - t0; j.ms += used; stats.ms = Math.round(j.ms); stats.worst = Math.max(stats.worst, used); stats.slices++;
  }
  // the finished chunks go into the picture one a frame (each is uploaded to the graphics card when first drawn: a
  // market town at once was a several-hundred-millisecond frame); the stand-ins hide when the last is in
  function finish(j) {
    const s = j.s;
    if (!j.group) {
      const g = j.group = new THREE.Group();
      if (j.kind === 'town') { g.name = 'town ' + s.t.id; g.position.set(s.t.x, 0, s.t.z); g.rotation.y = s.t.yaw; s.near = g; }
      else { g.name = 'bridge ' + s.i; s.mesh = g; }
      g.updateMatrixWorld(true); group.add(g);
      j.adding = [...j.meshes];
    }
    if (j.adding.length) { j.group.add(j.adding.shift()); j.group.updateMatrixWorld(true); if (j.adding.length) return; }
    if (j.kind === 'town') {
      s.boxes = (j.boxes || []).map(b => toWorldBox(s.t, b)); showMid(s, false);
      for (const id of s.siteHouses.keys()) applyStage(s, id, s.stages.get(id) ?? 0);
      note('town built ' + s.t.id + ' ' + Math.round(j.ms) + ' ms over ' + Math.round(performance.now() - j.t0) + ' ms');
    } else s.boxes = (j.boxes || []).map(b => ({ x: b.at[0], z: b.at[1], w: b.w, d: b.d, yaw: b.yaw || 0, y0: b.y0, y1: b.y1, under: !!b.under }));
    s.job = null; job = null; stats.building = null;
  }
  const toWorldBox = (t, b) => { const c = Math.cos(t.yaw), sn = Math.sin(t.yaw); return { x: t.x + b.at[0] * c + b.at[1] * sn, z: t.z - b.at[0] * sn + b.at[1] * c, w: b.w, d: b.d, yaw: (b.yaw || 0) + t.yaw, y0: b.y0, y1: b.y1, r: b.r, under: !!b.under }; };
  function disposeNear(s) {
    if (s.job) s.job.cancel = true;
    const o = s.near || s.mesh; if (!o) return;
    group.remove(o); o.traverse(m => m.geometry?.dispose());
    s.near = null; s.mesh = null; s.boxes = null;
    if (s.t) { for (const H of s.siteHouses.values()) hk && hk.setSite(hk.material, tagOf(s, H.tag), null); s.siteHouses.clear(); s.siteBoxes = []; showMid(s, true); }
  }
  // ---------------- H9: growing towns — a town's tier and its building sites' stages
  /** a house's cut tag, unique across towns (the one material's building-site table is shared) */
  const tagOf = (s, tag) => s.i * 1000 + tag;
  function applyStage(s, id, n) {
    const H = s.siteHouses.get(id); if (!H || !hk) return [];
    const st = hk.siteState(H, n, hk.styles);
    hk.setSite(hk.material, tagOf(s, H.tag), st.stage >= 5 ? null : st);
    s.siteBoxes = s.siteBoxes.filter(b => b.site !== id);
    const boxes = hk.siteBoxes(H, st.stage, hk.styles, hk.houseBoxes).map(b => ({ ...toWorldBox(s.t, b), site: id }));
    s.siteBoxes.push(...boxes);
    return boxes;
  }
  /** Plan town `id` at a tier (a growing preset: the Landing) — sites: true adds the next tier's buildings as building
   *  sites. Its near pieces and its far blocks are made again. */
  function setTier(id, tier, { sites = false } = {}) {
    const s = T.find(o => o.t.id === id); if (!s) throw new Error('realmkit: no town ' + id);
    s.tier = tier; s.sites = !!sites; s.stages.clear();
    disposeNear(s); if (job?.s === s) job.cancel = true;
    buildMid().catch(e => console.warn('realmkit town shapes', e.message));
  }
  /** Draw building site `siteId` of town `id` at stage n (0 lot … 5 finished; uniforms only) → its colliders (world). */
  function setStage(id, siteId, n) {
    const s = T.find(o => o.t.id === id); if (!s) throw new Error('realmkit: no town ' + id);
    s.stages.set(siteId, n);
    return applyStage(s, siteId, n);
  }

  let frame = 0;
  function update(camera) {
    frame++;
    const cx = camera.position.x, cz = camera.position.z, cy = camera.position.y;
    if (frame % 12 === 0) {
      // the nearest town without its real pieces, within reach, then the nearest bridge
      if (!job) {
        let best = null, bd = Infinity;
        for (const s of T) { if (s.near || s.job) continue; const d = Math.hypot(s.t.x - cx, s.t.z - cz, Math.max(0, cy - s.t.level - 300)); if (d < Q.near && d < bd) { bd = d; best = s; } }
        if (best) start(best, 'town');
        else {
          for (const s of B) { if (s.mesh || s.job) continue; const d = Math.hypot(s.at[0] - cx, s.at[1] - cz); if (d < Q.bridge && d < bd) { bd = d; best = s; } }
          if (best) start(best, 'bridge');
        }
      }
      for (const s of T) if (s.near && Math.hypot(s.t.x - cx, s.t.z - cz) > Q.far) disposeNear(s);
      for (const s of B) if (s.mesh && Math.hypot(s.at[0] - cx, s.at[1] - cz) > Q.bridge * 1.3) disposeNear(s);
      if (job && job.kind === 'town' && Math.hypot(job.s.t.x - cx, job.s.t.z - cz) > Q.far * 1.2) job.cancel = true;
      stats.near = T.filter(s => s.near).length; stats.bridges = B.filter(s => s.mesh).length;
      if (walls) { const vis = cy < Q.mid * 0.6 + 4000; walls.visible = roofs.visible = vis; }
    }
    step(Q.budget);
  }
  /** Collider boxes near a point (houses, walls, props, bridge parts). */
  function colliders(x, z, r = 3) {
    const out = [];
    for (const s of [...T, ...B]) {
      if (!s.boxes) continue;
      const cx = s.t ? s.t.x : s.at[0], cz = s.t ? s.t.z : s.at[1];
      if (Math.abs(cx - x) > 400 || Math.abs(cz - z) > 400) continue;
      for (const b of s.siteBoxes ? [...s.boxes, ...s.siteBoxes] : s.boxes) if (Math.abs(b.x - x) < r + Math.max(b.w, b.d) && Math.abs(b.z - z) < r + Math.max(b.w, b.d)) out.push(b);
    }
    return out;
  }
  const ready = Promise.all([hkReady, buildMid()]);
  return { group, update, colliders, stats, ready, setTier, setStage, /** C5 (Far Wilds): the House Kit the towns are drawn with (one material, one atlas): a game builds loose pieces on it */ kit: () => hk, /** a town's building sites: [{ lot, label, house, opens }] once its pieces are up */ sites: id => [...(T.find(o => o.t.id === id)?.siteHouses.keys() || [])], /** the stand-ins' house list (for the map), now or when built */ shapes(cb) { onShapes = cb; if (allShapes) cb(allShapes); }, get hk() { return hk; }, towns: T, bridges: B };
}
