// Realm Kit S3c — the living ground near the camera: the Fauna Kit's animals where the realm says they live (js/fauna.js).
//   herds (deer, sheep, reindeer, zebra…) on open ground, packs (wolves) and solitary animals (foxes, bears) — the fal.ai
//     models on the Fauna Kit's four-leg gait, moved together by the Crowd Kit (shared/crowd.js): they graze, move on,
//     keep off water, cliffs and towns, step round tree trunks, run from the walker and the vehicles, and walk in under
//     the trees when it rains
//   birds — flocks in the sky (the Fauna Kit's flocking: swarms, geese in a V, soaring hawks and gulls) that land in the
//     crowns now and then, crows / owls / parrots perched in the crowns and on roof ridges, ducks and geese swimming on
//     lakes and rivers, herons wading at the edge; they land in the rain, few fly in a storm, owls and bats only at night
//   small animals — rabbits, squirrels, lizards, frogs, butterflies, fish shoals… in the ground cover and the water
//
//   const life = await createWildlife({ THREE, scene, renderer, realm, quality, coarse, trees, towns, weather })
//   life.update(dt, camera, { walker, threats })   every frame, after the controls (walker: { x, y, z } when on foot;
//                                                  threats: [{ x, z }] — the vehicles)
//   life.setOn(bool) / life.on                     the Look tab's Wildlife switch (off: everything gone at once)
//   life.warm(camera)                              the animal shaders + one model built behind the loading screen
//   life.stats                                     { groups, animals, herds, flocks, critters, models, ms, worstMs, … }
//   life.live()                                    for tools: every live group { id, kind, type, x, z, count, state }
//
// Budget (counts per tier; phones = Low): only within ~150–260 m and while you are within a few hundred metres of the
// ground; a group comes in only out of sight (behind you, outside the view or far off) except when you arrive somewhere
// new; it leaves past 1.3 × that reach. One new group a frame; model clones one a frame; the planner time-sliced
// (≤ 1.5 ms a frame). Birds and small animals are one instanced draw per look (shared materials); each large animal is
// one skinned mesh sharing its kind's material; gaits far off or out of view are stepped less often or not at all.
import { createRealmFauna, createGroundCache, timeOf, weatherOf, MODEL_TINT, FAUNA_CELL, WILDLIFE_TIERS, chooseWildlife } from './fauna.js';
export { WILDLIFE_TIERS };
import { note } from './lagnote.js';

const SKY = new Set(['murmuration', 'v-formation', 'circle', 'soar', 'flit', 'drift']);
// how near the walker may come before a group runs (m), by temper; hostile and tame ones hardly care
const SCARE = { skittish: 24, defensive: 12, hostile: 6, tame: 7, harmless: 10 };
const RUN = { wolf: 5.5, shadow_hound: 5.5, mountain_lion: 5, bear: 4.2, boar: 4.4, camel: 4, deer: 6, fey_deer: 6, elk: 5.5, reindeer: 5.5, antelope: 7, zebra: 6.5, horse: 6.5, sheep: 3.5, goat: 4, ibex: 4.5, cow: 3, yak: 3.5, fox: 5.5, frost_fox: 5.5, lion: 6 };
const PACK = new Set(['wolf', 'shadow_hound', 'lion']);

export async function createWildlife({ THREE, scene, renderer, realm, quality = 'medium', coarse = false, trees = null, towns = null, weather = null, on = true }) {
  const tierName = coarse ? 'low' : (WILDLIFE_TIERS[quality] ? quality : 'medium'), T = WILDLIFE_TIERS[tierName];
  const fq = tierName === 'high' ? 'medium' : 'low';             // the animals' own detail (Low ≈ half the triangles)
  const [{ makeFlock, makeCritter, makeBird, makeCritterOne, bodiesFor, hasBody, handBody, prepareKinds }, { createFlock }, { loadAnimal }, { createCrowd }, { perchesFromTrees, FAUNA, drawnBy }, { warmShaders }] = await Promise.all([
    import('../../faunakit/js/draw.js'), import('../../faunakit/js/flocking.js'), import('../../faunakit/js/models.js'),
    import('../../shared/crowd.js'), import('../../faunakit/js/plan.js'), import('../../shared/shader-warm.js')]);
  const fauna = realm.fauna || createRealmFauna(realm);
  if (!realm.fauna) { realm.fauna = fauna; realm.faunaAt = fauna.faunaAt; }
  const ground = createGroundCache(realm);
  const group = new THREE.Group(); group.name = 'wildlife'; scene.add(group);
  const live = new Map();                       // spawn id → entry
  const pool = new Map();                       // model id → [animal, …] (kept for the next herd of that kind)
  const stats = { tier: tierName, groups: 0, animals: 0, herds: 0, large: 0, flocks: 0, critters: 0, models: 0, ms: 0, worstMs: 0, planMs: 0, wanted: 0, cellsPending: 0, spawned: 0, despawned: 0, sheltering: 0, fleeing: 0, loading: 0, spawnLog: [], worstSpawnMs: 0, bodies: 0, slow: [] };
  let wxAsk = 0, waterAsk = 0, waterHere = null, arriveUntil = -1, enabled = on, clock = 0, sincePlan = 1e9, lastCentre = null, firstFill = true, frameN = 0;
  const threat = { x: 0, y: 0, z: 0 };          // what the small animals and birds run from (the walker, or the camera)
  const crowdThreats = [];
  const steps = new Float32Array(240);   // the last 240 steps (ms): stepMedian()
  const frustum = new THREE.Frustum(), projM = new THREE.Matrix4(), sph = new THREE.Sphere();

  // ------------------------------------------------------------ the crowd: every large animal near you, one crowd
  const blockCache = new Map();
  const blocked = (x, z) => {
    const k = Math.floor(x / 2) * 65536 + Math.floor(z / 2);
    let v = blockCache.get(k);
    if (v === undefined) { if (blockCache.size > 60000) blockCache.clear(); v = fauna.blockedAt(Math.floor(x / 2) * 2 + 1, Math.floor(z / 2) * 2 + 1); blockCache.set(k, v); }
    return v;
  };
  const crowd = createCrowd({ seed: realm.seed ?? 1, blocked, threats: crowdThreats });
  let obstaclesAt = -1e9;
  function rebuildObstacles() {
    const list = [];
    if (trees) for (const e of live.values()) if (e.type === 'herd') for (const [x, z, r] of trees.colliders(e.home[0], e.home[1], e.reach + 30)) list.push({ x, z, r });
    crowd.setObstacles(list); obstaclesAt = clock;
  }

  // ------------------------------------------------------------ helpers
  const perchesNear = (x, z, r) => {
    if (!trees) return [];
    // S7: on top of the leaves, where the Tree Kit measures each crown's crests (trees.perchesNear) — the old rule (98.5 %
    // of the height by the trunk) sat birds INSIDE the big crowns (the tufts reach 5–15 % above a tree's height)
    if (trees.perchesNear) return trees.perchesNear(x, z, r, { per: 2, max: 40 });
    const near = trees.near(x, z, r).filter(t => !t.soft && t.h > 5).slice(0, 40);
    let k = Math.round(x * 7 + z * 13) >>> 0; const rnd = () => ((k = (Math.imul(k, 1664525) + 1013904223) >>> 0) / 4294967296);
    return near.map(t => { const a = rnd() * 6.283, d = rnd() * Math.min(1.2, t.h * 0.05); return { x: t.x + Math.cos(a) * d, y: (t.y ?? ground(t.x, t.z)) + t.h * 0.985, z: t.z + Math.sin(a) * d }; });
  };
  const roofsNear = (x, z, r) => {
    const out = [];
    for (const h of roofList) { if (Math.abs(h.x - x) > r || Math.abs(h.z - z) > r) continue; const L = Math.max(h.w, h.d) * 0.42, c = Math.cos(h.yaw), s = Math.sin(h.yaw), along = h.w >= h.d; for (const t of [-1, -0.3, 0.4, 1]) { const lx = along ? t * L : 0, lz = along ? 0 : t * L; out.push({ x: h.x + lx * c + lz * s, y: h.y1 + h.rise, z: h.z - lx * s + lz * c }); } if (out.length > 40) break; }
    return out;
  };
  let roofList = [];
  towns?.shapes?.(list => { roofList = list.filter(h => h.rise > 0.5); });
  const inView = (x, y, z, r) => { sph.center.set(x, y, z); sph.radius = r; return frustum.intersectsSphere(sph); };
  let wx = 'fair', time = 'day';

  // ------------------------------------------------------------ spawning one group
  const waiting = [];                            // resolvers: one model clone a frame
  const nextFrame = () => new Promise(r => waiting.push(r));
  async function getAnimal(model, now = false) {
    const spare = pool.get(model);
    if (spare?.length) return spare.pop();
    if (!now) await nextFrame();
    const tl = performance.now();
    const a = await loadAnimal(model, { groundAt: ground, quality: fq });
    { const ms = performance.now() - tl; stats.spawnLog.push(model + ' clone ' + ms.toFixed(1)); stats.worstCloneMs = Math.max(stats.worstCloneMs || 0, ms); }
    stats.models++;
    a.group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } }); a.shadowOn = false;
    const box = new THREE.Box3().setFromObject(a.group), len = box.max.z - box.min.z, wid = box.max.x - box.min.x;
    a.r = Math.max(0.25, Math.max(wid * 0.5, len * 0.36)); a.h = box.max.y - box.min.y; a.model = model;
    return a;
  }
  function release(a) {
    a.group.removeFromParent();
    const l = pool.get(a.model) || []; if (l.length < 6) { l.push(a); pool.set(a.model, l); }
  }
  async function spawnHerd(s, e) {
    const n = Math.min(s.count, T.perHerd);
    e.members = []; e.home = [s.x, s.z]; e.reach = Math.max(14, s.r * 2);
    stats.loading++;
    try {
      for (let i = 0; i < n; i++) {
        const a = await getAnimal(s.model);
        if (e.dead) { release(a); return; }
        if (MODEL_TINT[s.kind] && !a.tinted) { a.group.traverse(o => { if (o.isMesh && o.material?.color) { o.material = o.material.clone(); o.material.color.set(MODEL_TINT[s.kind]); } }); a.tinted = true; }
        // a free spot round the group's place
        let x = s.x, z = s.z;
        for (let k = 0; k < 30; k++) { const ang = k * 2.39996 + i, d = (i ? 1.5 : 0) + Math.sqrt(k + i) * a.r * 1.7; x = s.x + Math.cos(ang) * d; z = s.z + Math.sin(ang) * d; if (crowd.isFree(x, z, a.r * 1.1) && !crowd.agents.some(o => Math.hypot(o.x - x, o.z - z) < o.r + a.r + 0.2)) break; }
        a.agent = crowd.add({ x, z, r: a.r, speed: RUN[s.kind] || 4.5, accel: 6, mass: a.r * a.r * 4, kind: s.kind });
        a.group.position.set(x, ground(x, z), z); a.group.rotation.y = a.agent.heading;
        group.add(a.group); e.members.push(a);
      }
    } finally { stats.loading--; }
    if (e.dead || !e.members.length) return;
    const agents = e.members.map(a => a.agent), scare = SCARE[s.temper] ?? 12;
    if (s.move === 'solo' || agents.length === 1) { for (const a of agents) a.wander({ home: e.home, radius: e.reach * 0.7, pause: 6 }); e.solo = true; }
    else e.herd = (PACK.has(s.kind) ? crowd.pack : crowd.herd)(agents, { home: e.home, radius: e.reach, spread: Math.max(2.2, agents[0].r * 3.2), pace: PACK.has(s.kind) ? 0.42 : 0.3, scare });
    e.scare = scare; e.ready = true;
    rebuildObstacles();
  }
  function spawn(s) {
    const e = { id: s.id, s, kind: s.kind, type: s.drawn === 'model' ? 'herd' : s.drawn === 'bird' ? 'flock' : 'critter', x: s.x, z: s.z, y: s.y, dead: false, acc: 0 };
    live.set(s.id, e); stats.spawned++;
    if (e.type === 'herd') { spawnHerd(s, e).catch(err => { console.warn('realmkit wildlife', s.kind, err?.message || err); e.dead = true; }); return e; }
    const seed = s.seed % 100000;
    e.style = e.type === 'critter' ? null : s.water !== null && s.hab !== 'sky' ? 'water' : SKY.has(s.move) && s.kind !== 'owl' ? 'sky' : 'perch';
    // the bodies it needs, built in the worker first (the first group of a kind was a 5–35 ms build here)
    const need = bodiesFor(e.type === 'flock' ? 'bird' : 'critter', s.kind, { seed, looks: e.style === 'sky' ? 1 : 2, quality: fq }).filter(n => !hasBody(n.key));
    if (need.length) {
      e.waiting = true; stats.bodies += need.length;
      Promise.all(need.map(buildBody)).then(() => { e.waiting = false; if (e.dead) return; const t = performance.now(); build(e, seed); const ms = performance.now() - t; stats.spawnLog.push(s.kind + ' (body in) ' + ms.toFixed(1)); stats.worstSpawnMs = Math.max(stats.worstSpawnMs, ms); }, err => { console.warn('realmkit wildlife body', s.kind, err?.message || err); despawn(e); });
    } else build(e, seed);
    return e;
  }
  function build(e, seed) {
    const s = e.s;
    e.seed = seed;
    // a flock that sits in the crowns waits (up to 5 s) for the trees round it: arriving somewhere new, they load a moment
    // after the animals are planned, and a flock made before them had nothing to perch on
    const perching = e.type === 'flock' && s.water === null && s.hab !== 'sky' && (!SKY.has(s.move) || ['songbird', 'crow', 'parrot'].includes(s.kind)) && s.hab === 'trees';
    if (perching && trees && (e.tries = (e.tries || 0) + 1) <= 10 && trees.near(s.x, s.z, 40).filter(t => !t.soft && t.h > 5).length < 3) { e.retryAt = clock + 0.5; return; }
    e.retryAt = null;
    if (e.type === 'flock') {
      const count = Math.max(1, Math.min(s.count, T.birds));
      if (s.water !== null && s.hab !== 'sky') {
        // on the water (ducks, geese, swans) or wading at its edge (herons)
        // (swimmers: the Fauna Kit's 'roam' idle — each bird on its own, mostly staying on its water, now and then one arc
        // up and back down; its 'swim' style takes the whole group up every few seconds. Herons wade.)
        const swim = s.kind !== 'heron', pond = { x: s.x, z: s.z, r: s.r, y: s.water + 0.02 };
        e.obj = makeFlock({ kind: s.kind, count, area: { x: s.x, z: s.z, r: s.r }, groundAt: ground, water: { y: pond.y }, seed, quality: fq, looks: 2, ...(swim ? { style: 'roam', swims: true, waters: [pond] } : {}) });
      } else if (SKY.has(s.move) && s.kind !== 'owl') {
        const perches = s.kind === 'songbird' || s.kind === 'crow' || s.kind === 'parrot' ? perchesNear(s.x, s.z, 50) : [];
        e.obj = createFlock({ kind: s.kind, count, bounds: { x: s.x, z: s.z, r: Math.max(45, s.r) }, heightAt: ground, perches, cycle: perches.length > 6, quality: fq, seed, fleeCamera: 9, autoUpdate: false });
        e.perches = perches.length;
      } else {
        // perched in the crowns, on roof ridges (crows, owls, parrots)
        const perches = perchesNear(s.x, s.z, 40).concat(roofsNear(s.x, s.z, 60));
        e.obj = makeFlock({ kind: s.kind, count, area: { x: s.x, z: s.z, r: Math.max(12, s.r) }, perches, groundAt: ground, seed, quality: fq, looks: 2 });
        e.perches = perches.length;
      }
    } else {
      e.obj = makeCritter(s.kind, { count: Math.min(s.count, 24), area: { x: s.x, z: s.z, r: s.r }, groundAt: ground, water: { y: (s.water ?? s.y) + 0.02 }, seed, quality: fq, looks: 2 });
    }
    e.obj.group.traverse(o => { if (o.isMesh) o.castShadow = s.drawn === 'model'; });
    group.add(e.obj.group);
    e.count = e.obj.sim?.birds?.length ?? e.obj.sim?.all?.length ?? s.count;
  }
  // ------------------------------------------------------------ the body worker
  let worker = null, jobN = 0;
  const jobs = new Map(), building = new Map();
  function startWorker() {
    worker ||= (() => { const w = new Worker(new URL('./fauna-worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => { const j = jobs.get(data.id); jobs.delete(data.id); if (!j) return; if (data.error) j.no(new Error(data.error)); else j.ok(data.mesh); }; return w; })();
  }
  function buildBody(n) {
    if (building.has(n.key)) return building.get(n.key);
    startWorker();
    const p = new Promise((ok, no) => { const id = ++jobN; jobs.set(id, { ok, no }); worker.postMessage({ id, need: { type: n.type, spec: n.spec, quality: n.quality } }); })
      .then(mesh => { handBody(n, mesh); building.delete(n.key); });
    building.set(n.key, p);
    return p;
  }
  function despawn(e) {
    e.dead = true; live.delete(e.id); stats.despawned++;
    if (e.type === 'herd') {
      for (const a of e.members || []) { crowd.remove(a.agent); a.agent = null; release(a); }
      if (e.herd) { const i = crowd.groups.indexOf(e.herd); if (i >= 0) crowd.groups.splice(i, 1); }
      if (e.ready) rebuildObstacles();
    } else e.obj?.dispose();
  }

  // ------------------------------------------------------------ the plan: which groups should be live now
  let planList = null, planKey = '', cellQ = [], cellRes = new Map();
  function centreOf(camera, walker) { return walker ? { x: walker.x, z: walker.z } : { x: camera.position.x, z: camera.position.z }; }
  /** Time-sliced: the cells round the centre (sampled once each, ≤ 1.5 ms a frame), then the wanted list. */
  function plan(c, budget = 1.5) {
    const t0 = performance.now(), key = time + ':' + wx;
    if (key !== planKey) { cellRes = new Map(); planKey = key; }
    if (!cellQ.length && !planList) {
      const C = FAUNA_CELL, R = T.R;
      for (let j = Math.floor((c.z - R) / C); j <= Math.floor((c.z + R) / C); j++) for (let i = Math.floor((c.x - R) / C); i <= Math.floor((c.x + R) / C); i++) {
        const cx = Math.max(i * C, Math.min(c.x, (i + 1) * C)), cz = Math.max(j * C, Math.min(c.z, (j + 1) * C));
        if (Math.hypot(cx - c.x, cz - c.z) <= R) cellQ.push([i, j]);
      }
      cellQ.sort((a, b) => Math.hypot((a[0] + 0.5) * C - c.x, (a[1] + 0.5) * C - c.z) - Math.hypot((b[0] + 0.5) * C - c.x, (b[1] + 0.5) * C - c.z));
      cellQ.all = cellQ.slice();
    }
    while (cellQ.length && performance.now() - t0 < budget) {
      const [i, j] = cellQ.shift(), k = i + ':' + j;
      if (!cellRes.has(k)) cellRes.set(k, fauna.cellSpawns(i, j, { time, weather: wx }));
    }
    stats.cellsPending = cellQ.length;
    stats.planMs = performance.now() - t0;
    if (cellQ.length) return null;
    const all = [];
    for (const [i, j] of cellQ.all || []) for (const s of cellRes.get(i + ':' + j) || []) all.push(s);
    if (cellRes.size > 400) cellRes = new Map();
    return all;
  }
  let wanted = new Set();

  // ------------------------------------------------------------ weather: shelter under the trees, birds down in the rain
  function shelterFor(e) {
    if (!trees) return null;
    // (the members' own middle: a herd's centre reads 0, 0 until the crowd has stepped once)
    let cx = 0, cz = 0; for (const a of e.members) { cx += a.agent.x / e.members.length; cz += a.agent.z / e.members.length; }
    const near = trees.near(cx, cz, 90).filter(t => !t.soft && t.h > 8);
    let best = null, bs = -1;
    for (const t of near.slice(0, 80)) { let n = 0; for (const u of near) if (Math.hypot(u.x - t.x, u.z - t.z) < 10) n++; const sc = n - Math.hypot(t.x - cx, t.z - cz) / 30; if (sc > bs) { bs = sc; best = t; } }
    if (!best) return null;
    // beside the trunk, not in it
    for (let k = 0; k < 8; k++) { const a = k * 0.785, x = best.x + Math.cos(a) * (best.r + 2.5), z = best.z + Math.sin(a) * (best.r + 2.5); if (crowd.isFree(x, z, 0.8)) return [x, z]; }
    return null;
  }
  function weatherStep() {
    const wet = wx === 'rain' || wx === 'storm';
    stats.sheltering = 0;
    for (const e of live.values()) {
      if (e.type === 'herd' && e.ready && e.herd) {
        if (e.shelter === 'none' && clock - e.shelterAt > 5) e.shelter = null;     // (none in reach: look again soon — it may have wandered, or the trees round it were still loading)
        if (wet && !e.shelter && e.herd.state !== 'flee') { e.shelterAt = clock; const at = shelterFor(e); if (at) { e.shelter = at; e.pace0 = e.herd.pace; e.herd.pace = Math.max(e.herd.pace, 0.55); e.herd.home = at; e.herd.radius = 6; e.herd.moveTo(at[0], at[1]); rebuildObstacles(); } else e.shelter = 'none'; }
        else if (!wet && e.shelter) { if (e.shelter !== 'none') { e.herd.home = e.home; e.herd.radius = e.reach; e.herd.pace = e.pace0 ?? e.herd.pace; e.herd.moveTo(e.home[0], e.home[1]); } e.shelter = null; }
        if (e.shelter && e.shelter !== 'none') stats.sheltering++;
      }
      if (e.type === 'flock' && e.style === 'sky' && e.perches > 6) {
        if (wet && !e.landed) { e.obj.land(); e.landed = true; } else if (!wet && e.landed) { e.obj.takeOff(); e.landed = false; }
      }
    }
  }

  // ------------------------------------------------------------ every frame
  function update(dt, camera, { walker = null, threats = [] } = {}) {
    const t0 = performance.now(); frameN++;
    clock += dt; sincePlan += dt;
    while (waiting.length) waiting.shift()();
    const c = centreOf(camera, walker);
    // height over the ground — or over the water (a deep lake's bed is far below its ducks); the water asked 4× a second
    if ((waterAsk -= dt) <= 0) { waterAsk = 0.25; waterHere = realm.waterAt(camera.position.x, camera.position.z); }
    const above = camera.position.y - Math.max(ground(camera.position.x, camera.position.z), waterHere ?? -1e9);
    const active = enabled && above < T.up;
    if (weather) { time = timeOf(weather.hours ?? 12); const w = weatherOf(weather.here); if (w !== wx || (wxAsk -= dt) <= 0) { wx = w; wxAsk = 1; weatherStep(); } }   // (every second too: herds that arrive in the rain shelter as well)
    projM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(projM);
    // what the animals run from: you (on foot, or the camera flying low) and the vehicles
    // (flying, the camera is a threat only when it skims the ground: a god view above the trees does not scatter them)
    if (walker) { threat.x = walker.x; threat.y = walker.y; threat.z = walker.z; } else if (above < 8) { threat.x = camera.position.x; threat.y = camera.position.y; threat.z = camera.position.z; } else { threat.x = threat.z = -1e7; threat.y = 0; }
    crowdThreats.length = 0;
    if (walker || above < 8) crowdThreats.push({ x: threat.x, z: threat.z });
    for (const v of threats) crowdThreats.push({ x: v.x, z: v.z });
    if (!active) { if (live.size) { for (const e of [...live.values()]) despawn(e); } planList = null; cellQ = []; firstFill = true; }
    else {
      // a big jump (a teleport, a fast flight): the old plan is no use
      const moved = lastCentre ? Math.hypot(c.x - lastCentre.x, c.z - lastCentre.z) : 1e9;
      if (moved > T.R * 0.8) { firstFill = true; planList = null; cellQ = []; }
      if (sincePlan > 0.6 || firstFill || cellQ.length) {
        if (!cellQ.length) { planList = null; lastCentre = { x: c.x, z: c.z }; }
        const all = plan(lastCentre || c, firstFill ? 3 : 1.2);
        if (all) {
          sincePlan = 0; planList = all;
          const pick = chooseWildlife(all, c, T);
          wanted = new Set(pick.map(s => s.id)); stats.wanted = pick.length;
          // leave: not wanted (or too far) and out of sight
          for (const e of [...live.values()]) {
            const d = Math.hypot(e.x - c.x, e.z - c.z);
            if (d > T.R * 1.3 || (!wanted.has(e.id) && (firstFill || d > T.R * 0.7 || !inView(e.x, e.y + 2, e.z, e.s.r)))) despawn(e);
          }
          // come in: one a frame, out of sight — except for the first two seconds somewhere new (a teleport, the loading
          // screen), when they come in at once, as many a frame as fit in ~4 ms
          if (firstFill) arriveUntil = clock + 2;
          const arriving = clock < arriveUntil, tb = performance.now();
          let made = 0;
          for (const s of pick) {
            if (live.has(s.id)) continue;
            if (arriving ? made > 0 && performance.now() - tb > 4 : made >= 1) break;
            const d = Math.hypot(s.x - c.x, s.z - c.z);
            if (!arriving && d < T.R * 0.7 && inView(s.x, s.y + 2, s.z, Math.min(30, s.r))) continue;
            const ts = performance.now(); spawn(s); made++;
            const ms = performance.now() - ts; stats.spawnLog.push(s.kind + ' ' + ms.toFixed(1)); if (stats.spawnLog.length > 40) stats.spawnLog.shift();
            stats.worstSpawnMs = Math.max(stats.worstSpawnMs, ms);
          }
          if (pick.some(s => !live.has(s.id))) sincePlan = arriving ? 1e9 : 0.45;      // more to bring in: look again soon
          firstFill = false;
        }
      }
    }
    // move them
    if (clock - obstaclesAt > 6 && live.size) rebuildObstacles();
    const tc = performance.now();
    crowd.update(dt);
    const th = performance.now(); let tSims = 0;
    let animals = 0, herds = 0, large = 0, flocks = 0, critters = 0, fleeing = 0;
    for (const e of live.values()) {
      if (e.type === 'herd') {
        if (!e.members) continue;
        herds++;
        if (e.herd?.state === 'flee') fleeing++;
        // a lone animal: runs from you, then settles where it got to
        if (e.solo && e.ready) for (const a of e.members) {
          const ag = a.agent; let near = null;
          for (const t of crowdThreats) if (Math.hypot(t.x - ag.x, t.z - ag.z) < e.scare) near = t;
          if (near && ag.mode !== 'flee') ag.flee(near.x, near.z, { range: e.scare * 2.2, then: 'idle' });
          if (ag.mode === 'flee') fleeing++;
          if (ag.mode === 'idle') ag.wander({ home: [ag.x, ag.z], radius: e.reach * 0.7, pause: 6 });
        }
        for (const a of e.members) {
          const ag = a.agent; if (!ag) continue;
          const x = ag.rx, z = ag.rz, y = ground(x, z), d = Math.hypot(x - c.x, z - c.z);
          a.group.position.set(x, y, z); a.group.rotation.y = ag.heading;
          const vis = inView(x, y + a.h * 0.5, z, Math.max(a.h, a.r * 2));
          a.group.visible = vis;
          a.acc = (a.acc || 0) + dt;
          // the gait (~0.1 ms an update: it refreshes the model's bones a few times): every frame within 12 m, every 2nd to
          // 30 m, every 3rd to 70 m, every 5th beyond — staggered, so a herd never steps all at once; not at all out of view
          const every = d > 70 ? 5 : d > 30 ? 3 : d > 12 ? 2 : 1;
          // its sun shadow only near (each shadow is the skinned body drawn again: ~0.13 ms an animal on this PC)
          const sh = d < T.shadowR; if (sh !== a.shadowOn) { a.shadowOn = sh; a.group.traverse(o => { if (o.isMesh) o.castShadow = sh; }); }
          if (vis && (frameN + (ag.id % every)) % every === 0) { a.update(a.acc, { speed: Math.hypot(ag.vx, ag.vz) }); a.acc = 0; }
          large++; animals++;
          e.x = x; e.z = z; e.y = y;
        }
      } else if (!e.obj && e.retryAt != null && clock >= e.retryAt && !e.dead) { build(e, e.seed);
      } else if (e.obj) {
        const ts = performance.now();
        const d = Math.hypot(e.x - c.x, e.z - c.z) - e.s.r * (e.type === 'flock' ? 0.7 : 0.5);
        // small animals (a few cm to half a metre) can't be seen past ~70 m: not drawn, not moved there
        const far = e.type === 'critter' && d > 70 && e.s.kind !== 'sky_ray';
        e.obj.group.visible = !far;
        const vis = !far && inView(e.x, e.y + 4, e.z, e.s.r + 10);
        e.acc += dt;
        // (on screen: every frame near — birds within 40 m, small animals within 20 m — else every 2nd; off screen every 6th)
        const every = !vis ? 6 : d > (e.type === 'flock' ? 40 : 20) ? 2 : 1;
        if (!far && (frameN + (e.s.seed % every)) % every === 0) { e.obj.update(Math.min(e.acc, 0.25), { position: threat }); e.acc = 0; }
        if (far) e.acc = 0;
        tSims += performance.now() - ts;
        if (e.type === 'flock') flocks++; else critters++;
        animals += e.count || 0;
      }
    }
    const tEnd = performance.now(), k = 0.05; stats.msCrowd = (stats.msCrowd || 0) * (1 - k) + (th - tc) * k; stats.msSims = (stats.msSims || 0) * (1 - k) + tSims * k; stats.msHerds = (stats.msHerds || 0) * (1 - k) + (tEnd - th - tSims) * k; stats.msPlan = (stats.msPlan || 0) * (1 - k) + (tc - t0) * k;
    Object.assign(stats, { groups: live.size, animals, herds, large, flocks, critters, fleeing, on: enabled, active, time, weather: wx });
    const ms = performance.now() - t0; stats.ms = stats.ms * 0.9 + ms * 0.1; steps[frameN % 240] = ms; stats.worstMs = Math.max(stats.worstMs, ms);
    if (ms > 8) { note('wildlife ' + Math.round(ms) + ' ms'); stats.slow.push(Math.round(ms) + ' ms (plan ' + stats.planMs.toFixed(1) + ')'); if (stats.slow.length > 20) stats.slow.shift(); }
  }

  // ------------------------------------------------------------ shaders built behind the loading screen
  async function warm(camera) {
    const t0 = performance.now();
    // every wild bird / small-animal kind's true-size fit and painted material, now (not when its first group arrives)
    const wild = Object.keys(FAUNA.kinds).filter(id => !FAUNA.kinds[id].habitat.every(h => h === 'farm' || h === 'ground' && FAUNA.kinds[id].habitat.includes('farm')));
    prepareKinds({ birds: wild.filter(id => drawnBy(id) === 'bird'), critters: wild.filter(id => drawnBy(id) === 'critter') });
    const prepMs = Math.round(performance.now() - t0);
    startWorker();                                 // (made now: making it was ~10 ms when the first bird arrived)
    const g = new THREE.Group(); g.name = 'wildlife warm';
    const f = camera.getWorldDirection(new THREE.Vector3()), p = camera.position.clone().addScaledVector(f, 12);
    const b = makeBird('songbird', { quality: fq }); b.pose({ at: [p.x, p.y, p.z] }); g.add(b.object);
    const k = makeCritterOne('rabbit', { quality: fq }); k.pose({ at: [p.x + 1, p.y, p.z] }); g.add(k.object);
    // (butterflies, moths and bats are drawn double-sided: a second form of the same shader — its first butterfly was a ~200 ms stop)
    const bf = makeCritterOne('butterfly', { quality: fq }); bf.pose({ at: [p.x - 1, p.y, p.z] }); g.add(bf.object);
    // the fal.ai animals come in two shader forms: single-sided (deer, elk, badger, pig…) and double-sided (wolf, fox, boar,
    // sheep, cow… 26 kinds) — one of each, with its shadow form too (animals near you cast one). Without the second, the
    // first wolf or sheep built its shader in a ~200 ms stop mid-flight.
    const warmed = [];
    for (const id of ['fa_stag', 'fa_wolf']) {
      try { const a = await getAnimal(id, true); a.group.position.copy(p).addScaledVector(f, warmed.length * 3); a.group.traverse(o => { if (o.isMesh) o.castShadow = true; }); a.shadowOn = true; g.add(a.group); warmed.push(a); }
      catch (err) { console.warn('realmkit wildlife warm', id, err?.message || err); }
    }
    scene.add(g);
    const r = await warmShaders(renderer, g, { camera, scene, into: ['screen'], timeout: 10000 });
    scene.remove(g);
    for (const a of warmed) release(a);
    // (the bird and the rabbit are kept, not disposed: their programs stay built)
    return { ...r, prepMs, ms: Math.round(performance.now() - t0) };
  }

  /** A bird of the group sitting up in a crown or on a roof (tools frame it). */
  function perchedOf(e) { const b = (e.obj?.birds || []).find(b => b.mode === 'perch' && b.p[1] > ground(b.p[0], b.p[2]) + 1.5); return b ? b.p.map(v => Math.round(v * 10) / 10) : null; }
  /** Where a group's animals are now (the middle of them). */
  function meanOf(e) {
    const list = e.type === 'herd' ? (e.members || []).map(a => [a.group.position.x, a.group.position.y, a.group.position.z]) : (e.obj?.birds || e.obj?.sim?.all || []).map(b => b.p);
    if (!list.length) return null;
    const m = [0, 0, 0]; for (const p of list) { m[0] += p[0] / list.length; m[1] += p[1] / list.length; m[2] += p[2] / list.length; }
    return m.map(v => Math.round(v * 10) / 10);
  }
  return {
    group, stats, fauna, crowd, update, warm,
    /** The median and worst of the last 240 wildlife steps (ms). */
    stepMedian() { const a = Array.from(steps).sort((x, y) => x - y); return { median: +a[120].toFixed(3), p90: +a[216].toFixed(3), worst: +a[239].toFixed(2) }; },
    get on() { return enabled; },
    setOn(v) { enabled = !!v; if (!enabled) for (const e of [...live.values()]) despawn(e); group.visible = enabled; firstFill = true; },
    /** For tools: every live group. */
    live: () => [...live.values()].map(e => ({ id: e.id, kind: e.kind, type: e.type, style: e.style || null, x: Math.round(e.x), y: Math.round(e.y * 10) / 10, z: Math.round(e.z), count: e.type === 'herd' ? (e.members?.length || 0) : e.count, state: e.herd?.state || (e.solo ? e.members?.[0]?.agent?.mode : null) || null, shelter: e.shelter || null, water: e.s.water, hab: e.s.hab, biome: e.s.biome,
      members: e.type === 'herd' ? (e.members || []).map(a => ({ x: a.agent?.x, z: a.agent?.z, r: a.r })) : null, at: meanOf(e), aloft: e.obj?.birds ? e.obj.birds.filter(b => b.mode === 'fly').length : null, perch: perchedOf(e), flying: (e.obj?.birds || []).find(b => b.mode === 'fly')?.p.map(v => Math.round(v * 10) / 10) || null, swimming: (e.obj?.birds || []).filter(b => b.mode === 'swim').length })),
    /** Where this herd would shelter from rain now (tools). */
    shelterOf(id) { const e = live.get(id); return e?.members ? shelterFor(e) : null; },
    /** Scare every group near (x, z) (tools). */
    scare(x, z, r = 40) { for (const e of live.values()) if (e.herd && Math.hypot(e.herd.cx - x, e.herd.cz - z) < r) e.herd.flee(x, z, 40); },
  };
}
