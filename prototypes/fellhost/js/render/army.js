// Fellhost — the army renderer: every soldier of a battle drawn in one of three tiers, handed between them by distance
// with dithered cross-fades (no pops):
//   NEAR  full Tabard characters (pool per troop type, the nearest few dozen in view)
//   MID   instanced vertex-animation soldiers, one draw call per troop type (army-mid.js)
//   FAR   impostor cards baked from the same mid soldier (army-far.js)
//
//   const army = createArmyRenderer({ renderer, scene, camera, kinds, quality });
//   await army.prepare(progress)      bake + build + warm every shader BEFORE the battle shows
//   army.update(battle, alpha, dt)    each frame (alpha = how far between the last two sim steps)
//   army.stats()                      { near, mid, far, culled, draws, bakeMs, ... }
//
// kinds: [{ key, troop (troops.json row), faction, side, team: '#hex' }] — one per troop type + livery on the field.
// groundAt(x, z) (optional, 2026-12-17 for Crownmarch): the ground height soldiers stand on; Fellhost's field is flat (0).
// nearOnly(soldier) (optional, Crownmarch): only these may become full characters (a strategy view: the selection, heroes).
// R3 for Crownmarch (2026-12-17, all optional — Fellhost itself unchanged):
//   army.ensure(kinds)   add troop types after the battle started (a game with dozens of kinds bakes each when it first
//                        appears); a soldier whose type is not ready yet is simply not drawn for that moment
//   bakeStore            createBakeStore() (bake-store.js): bakes kept in IndexedDB between visits
//   lazyNear: true       a type's near-tier characters are built the first time one of its soldiers is wanted close up
//   standIn(key, soldier) → a ready type's key to draw a soldier as while its own type bakes (never an empty spot)
// pace (optional, 2026-12-22, Crownmarch lag report #326): an async function awaited between a bake's heavy steps (each
//   character's build steps, the bake per clip, the far cards) and between near-tier characters — a game passes "wait for
//   the next frame" so bakes made during play come in small slices, never one long frozen frame. Without it, as before.
import * as THREE from 'three';
import { bakeTroop } from './vat-bake.js';
import { createMidTier } from './army-mid.js';
import { bakeImpostors, bakeImpostorsPaced, createFarTier, lightUniforms, readLights } from './army-far.js';
import { createNearPool, NEAR_ACT, setNearTeam } from './army-near.js';
import { troopCharacter } from './troop-look.js';
import { warmShaders } from '../../../../shared/shader-warm.js';
import { STEP, ACT } from '../sim/battle.js';

const MID_CLIP = ['idle', 'walk', 'run', 'attack', 'hit', 'die', 'attack'];   // ACT index → baked clip
const FAR_CLIP = ['idle', 'walk', 'run', 'attack', 'idle', 'die', 'attack'];

/**
 * Tier distances and pool sizes per quality. Phones keep a smaller near pool and bring impostors in sooner.
 * #274 (2026-12-05): the baked (mid) soldiers reach further on computers (farR 55 → 80 m: 600 soldiers cost ~0.3 ms
 * more, README "Far soldiers"), the far cards are bigger there (cell 72 × 112), and phones hand over at 38 m.
 * #275: the dead lie on the field corpseLinger s, then sink into the ground over corpseSink s and are gone.
 */
export const QUALITY = {
  phone:   { nearR: 12, near: 10, farR: 38, band: 7, budget: 1500, fullR: 6, cellW: 56, cellH: 88, corpseLinger: 14, corpseSink: 4 },
  desktop: { nearR: 17, near: 30, farR: 80, band: 12, budget: 2200, fullR: 9, cellW: 72, cellH: 112, corpseLinger: 24, corpseSink: 4 },
};

// Bakes and near pools kept across battles (per renderer): only the first battle with a troop type pays for it.
const CACHE = new WeakMap();
function cacheFor(renderer) { let c = CACHE.get(renderer); if (!c) CACHE.set(renderer, c = { bakes: new Map(), pools: new Map() }); return c; }
/** The look a troop falls back to when its own (a monster body) cannot be built or baked. */
const FALLBACK_LOOK = { body: 'male', set: 'leather', weapon: 'sword_arming', faction: 'stonehollow' };

export function createArmyRenderer({ renderer, scene, camera, kinds, quality = 'desktop', nearPerKind = null, groundAt = null, nearOnly = null, qualityOverride = null, bakeStore = null, lazyNear = false, standIn = null, pace = null }) {
  const breathe = pace ? async () => { try { await pace(); } catch { /* a pacing hiccup never breaks a bake */ } } : async () => {};
  // (qualityOverride: a game's own tier numbers on top of QUALITY — Crownmarch's strategy camera)
  const Q = { ...(QUALITY[quality] || QUALITY.desktop), ...(qualityOverride || {}) };
  const time = { value: 0 };
  const lights = lightUniforms();       // the far cards are lit by the battle's own sun and sky (#274)
  let lightsAt = -1;
  const byKey = new Map();
  const root = new THREE.Group(); root.name = 'army'; scene.add(root);
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere(new THREE.Vector3(), 1.6);
  let ry = new Float32Array(0), charred = new Uint8Array(0), seenN = 0;
  const stat = { near: 0, mid: 0, far: 0, culled: 0, blend: 0, bake: [], draws: 0, nearMs: 0, tierMs: 0, dead: 0, deadFlat: 0, sinking: 0, gone: 0 };
  let debugTint = false, onlySide = null, force = null;   // checks: one side only; force = 'mid' draws everyone baked (tools/check-tiers.mjs)
  const tierCol = [new THREE.Color('#3fd17a'), new THREE.Color('#ffd23a'), new THREE.Color('#ff5a7a')];

  /** Bake (or read back) and build one troop type: its mid and far tiers, its near pool (now, or later with lazyNear). */
  async function addKind(k, total, progress = () => {}, done = 0) {
    const budget = k.troop.mount ? Q.budget * 1.6 : Q.budget;
    const bakeKey = `${k.troop.id}|${k.faction}|${budget}|${Q.cellW}`;
    const cache = cacheFor(renderer);
    let baked = cache.bakes.get(bakeKey), fresh = false, stored = false;
    if (!baked && bakeStore) {
      const sk = storeKey(k.troop, k.faction, budget);
      baked = await bakeStore.get(sk);
      if (baked) { cache.bakes.set(bakeKey, baked); stored = true; }
    }
    if (!baked) {
      progress(`Baking ${k.troop.name}`, done / total);
      const bake = async troop => {
        const c = await troopCharacter(troop, { faction: k.faction, texSize: 512, pace, heldScale: Q.heldScale || 1 });
        await breathe();
        const vat = await bakeTroop(c, { clips: c.bakeClips, fps: 15, budget, pace: pace ? breathe : null });
        c.tabard?.dispose?.();
        await breathe();
        // (R12 phone pass: the far cards in slices too — their three passes, read-backs and mips were one 450-700 ms frame)
        const imp = pace ? await bakeImpostorsPaced(renderer, vat, { cellW: Q.cellW, cellH: Q.cellH }, breathe) : bakeImpostors(renderer, vat, { cellW: Q.cellW, cellH: Q.cellH });
        return { vat, imp, troop };
      };
      try { baked = await bake(k.troop); }
      catch (err) {
        // a monster body that will not build or bake: the band still fights, drawn as reavers (said in the console)
        console.warn('fellhost: ' + k.troop.id + ' could not be baked, drawn as a reaver', err);
        baked = await bake({ ...k.troop, look: { ...FALLBACK_LOOK }, monster: null });
      }
      cache.bakes.set(bakeKey, baked); fresh = true;
      // (not awaited: written while play goes on — R12: a frame later, its packing was part of the bake's frozen frame)
      if (bakeStore) { const sk = storeKey(k.troop, k.faction, budget); if (pace) breathe().then(() => bakeStore.put(sk, baked)); else bakeStore.put(sk, baked); }
    } else progress(`Ready: ${k.troop.name}`, done / total);
    const { vat, imp } = baked;
    const cap = k.capacity || 600;
    const mid = createMidTier(vat, cap, time), far = createFarTier(imp, cap, time, lights);
    root.add(mid.mesh); root.add(far.mesh);
    const nearN = nearPerKind ?? Math.max(2, Math.round(Q.near / Math.max(1, total)));
    const poolKey = `${k.troop.id}|${k.faction}`;
    let pool = cache.pools.get(poolKey);
    if (pool && pool.actors.length >= nearN && !cache.used.has(pool)) {
      for (const a of pool.actors) { a.soldier = -1; a.leaving = false; a.fade = 0; a.act = -1; a.actT = -1; a.c.group.visible = false; root.add(a.c.group); }
    } else if (lazyNear) {
      pool = { troop: baked.troop, actors: [], want: nearN, faction: k.faction, lazy: true };
      cache.pools.set(poolKey, pool);
    } else {
      try { pool = await createNearPool(baked.troop, { faction: k.faction, size: nearN, scene: root, pace }); }
      catch (err) { console.warn('fellhost: near pool for ' + k.troop.id + ' failed, mid tier only', err); pool = { troop: k.troop, actors: [] }; }
      cache.pools.set(poolKey, pool);
    }
    cache.used.add(pool);
    const v = { ...k, vat, imp, mid, far, pool, team: new THREE.Color(k.team), bakeKey, poolKey, seenAt: lastTime };
    byKey.set(k.key, v);
    stat.bake.push({ troop: k.troop.name, ...vat.stats, cached: !fresh, stored, impostor: `${imp.width}×${imp.height}` });
    return v;
  }
  const storeKey = (troop, faction, budget) => JSON.stringify([troop.id, troop.look || null, troop.mount || null, troop.monster || null, faction, budget, Q.cellW, Q.cellH, ...(Q.heldScale && Q.heldScale !== 1 ? [Q.heldScale] : [])]);
  /** A near pool built on first need (lazyNear): the characters come in the background; the mid tier shows meanwhile. */
  function growPool(pool) {
    if (!pool.lazy || pool.building || pool.actors.length >= pool.want) return;
    pool.building = true;
    pool.buildP = createNearPool(pool.troop, { faction: pool.faction, size: pool.want - pool.actors.length, scene: root, pace })
      // (2026-12-22, Crownmarch lag report #326: the characters' shaders are built — off to the side where the driver can —
      // before any of them is handed a soldier; before, each new kind's first close-up built 4-6 programs in one frame)
      .then(async p => { for (const a of p.actors) { await breathe(); try { await warmShaders(renderer, a.c.group, { camera, scene, into: ['screen'], hidden: true }); } catch { /* drawn anyway */ } } pool.actors.push(...p.actors); })
      .catch(err => { console.warn('fellhost: near pool for ' + pool.troop.id + ' failed, mid tier only', err); pool.want = 0; })
      .finally(() => { pool.building = false; });
  }
  // ---- (2026-12-22, Crownmarch R12 phone pass) the least-seen kinds past a cap (Q.maxKinds — Crownmarch: 12 on phones,
  // PLAN "Performance budget" 3) are let go: their mid / far meshes, their pictures on the graphics card, their near
  // characters. Never a kind drawn in the last 30 s or one asked to stay (kinds given at creation). A kind let go comes back
  // when asked again (ensure: read back from the bake store in a fraction of a second) and is drawn as a stand-in meanwhile.
  let lastTime = 0;
  const firstKeys = new Set(kinds.map(k => k.key));
  function evict() {
    const cap = Q.maxKinds; if (!cap || byKey.size <= cap) return;
    const cand = [...byKey.values()].filter(v => !firstKeys.has(v.key) && lastTime - (v.seenAt ?? -1e9) > 30).sort((a, b) => (a.seenAt ?? -1e9) - (b.seenAt ?? -1e9));
    const cache = cacheFor(renderer);
    while (byKey.size > cap && cand.length) {
      const v = cand.shift();
      root.remove(v.mid.mesh); root.remove(v.far.mesh); v.mid.dispose?.(); v.far.mesh.geometry?.dispose?.(); v.far.mesh.material?.dispose?.();
      for (const t of kindTextures(v)) t.dispose();
      for (const a of v.pool?.actors || []) { root.remove(a.c.group); a.c.tabard?.dispose?.(); }
      if (v.pool) { v.pool.actors = []; cache.used?.delete(v.pool); }
      cache.pools.delete(v.poolKey); cache.bakes.delete(v.bakeKey);
      byKey.delete(v.key); stat.evicted = (stat.evicted || 0) + 1;
    }
  }
  /** Every texture a kind's mid and far tiers draw with. */
  function kindTextures(v) {
    const out = new Set(), look = o => { if (o?.isTexture) out.add(o); };
    for (const m of [v.mid?.mesh?.material, v.far?.mesh?.material].flat().filter(Boolean)) {
      for (const k in m) look(m[k]);
      for (const u of Object.values(m.uniforms || {})) look(u?.value);
      for (const u of Object.values(m.userData?.vatUniforms || {})) look(u?.value);
    }
    return [...out];
  }
  async function warmKinds(list) {
    for (const v of list) {
      v.mid.begin(); v.mid.add(0, -50, 0, 0, v.vat.clips.idle, 0, v.team, 0, 1); v.mid.end();
      v.far.begin(); v.far.add(0, -50, 0, 0, v.imp.columns.idle, 0, v.team, 0, 1); v.far.end();
      for (const a of v.pool.actors) a.c.group.visible = true;
    }
    const w = await warmShaders(renderer, root, { camera, scene, into: ['screen'] });
    for (const v of list) { v.mid.begin(); v.mid.end(); v.far.begin(); v.far.end(); for (const a of v.pool.actors) a.c.group.visible = false; }
    return w;
  }

  async function prepare(progress = () => {}) {
    const cache = cacheFor(renderer); cache.used = new Set();
    let done = 0;
    for (const k of kinds) { await addKind(k, kinds.length, progress, done); done++; }
    readLights(scene, lights);
    progress('Warming shaders', 0.95);
    // every tier drawn once so each shader is built before the battle shows (lessons rule 29)
    const w = await warmKinds([...byKey.values()]);
    progress('Ready', 1);
    return { warm: w, bake: stat.bake };
  }
  /** Add troop types while the battle runs (each baked or read back once; one at a time, in the order asked). */
  const ensuring = new Map();
  let ensureChain = Promise.resolve();
  function ensure(list) {
    const fresh = list.filter(k => !byKey.has(k.key) && !ensuring.has(k.key));
    for (const k of fresh) {
      const p = ensureChain = ensureChain.then(async () => {
        const cache = cacheFor(renderer); cache.used ||= new Set();
        const v = await addKind(k, Math.max(1, byKey.size + 1));
        await new Promise(r => setTimeout(r, 0));
        // (R12, Crownmarch phone pass: its pictures — the animation and colour textures, the far cards' mip chains — sent to
        // the graphics card one a frame; drawn all at once in the warm-up they were one 400-650 ms frozen frame)
        if (pace && v) for (const t of kindTextures(v)) { try { renderer.initTexture(t); } catch { /* drawn anyway */ } await breathe(); }
        await warmKinds([v]);
        ensuring.delete(k.key);
        evict();
        return v;
      }).catch(err => { console.warn('fellhost: could not add ' + k.key, err); ensuring.delete(k.key); });
      ensuring.set(k.key, p);
    }
    return Promise.all(list.map(k => ensuring.get(k.key) || byKey.get(k.key)));
  }

  // (standIn(key, soldier) → another, ready type's key: what a soldier is drawn as while its own type still bakes — never nothing)
  function kindOf(battle, s) { const k = s.kind || (s.kind = keyFor(battle, s)); return byKey.get(k) || (standIn ? byKey.get(standIn(k, s)) : undefined); }
  function keyFor(battle, s) { return `${s.troop}|${battle.groups[s.g].livery || ''}`; }

  let nextAssign = 0, frameNo = 0;
  function update(battle, alpha = 1, dt = 1 / 60) {
    const S = battle.soldiers, n = S.length;
    if (ry.length < n) { const r2 = new Float32Array(n); r2.set(ry); for (let i = ry.length; i < n; i++) r2[i] = S[i].yaw; ry = r2; const c2 = new Uint8Array(n); c2.set(charred); charred = c2; }
    frameNo++; lastTime = battle.time;
    const now = battle.time - STEP * (1 - alpha);
    time.value = now;
    camera.updateMatrixWorld(); pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
    const cx = camera.position.x, cz = camera.position.z;
    stat.near = stat.mid = stat.far = stat.culled = stat.blend = stat.dead = stat.deadFlat = stat.sinking = stat.gone = 0;
    if (battle.time - lightsAt > 2 || lightsAt < 0) { lightsAt = battle.time; readLights(scene, lights); }

    // ---- near: hand the closest soldiers in view to the pooled characters (every 0.2 s, with hysteresis)
    nextAssign -= dt;
    if (nextAssign <= 0) {
      nextAssign = 0.2;
      for (const v of byKey.values()) {
        const held = new Set(v.pool.actors.filter(a => a.soldier >= 0 && !a.leaving).map(a => a.soldier));
        // let go of soldiers that walked away or out of view
        for (const a of v.pool.actors) {
          if (a.soldier < 0 || a.leaving) continue;
          const s = S[a.soldier]; const d = Math.hypot(s.x - cx, s.z - cz);
          sphere.center.set(s.x, (groundAt ? groundAt(s.x, s.z) : 0) + 1, s.z);
          if (d > Q.nearR * 1.2 || !frustum.intersectsSphere(sphere) || s.fled || (nearOnly && !nearOnly(s)) || kindOf(battle, s) !== v || (!s.alive && battle.time - s.deadAt > 8)) a.leaving = true;
        }
        const free = v.pool.actors.filter(a => a.soldier < 0);
        if (!free.length) {
          if (v.pool.lazy && !v.pool.building && v.pool.actors.length < v.pool.want) {
            for (let i = 0; i < n; i++) { const s = S[i]; if (s.alive && !s.fled && !s.hero && kindOf(battle, s) === v && (!nearOnly || nearOnly(s)) && Math.hypot(s.x - cx, s.z - cz) <= Q.nearR) { growPool(v.pool); break; } }
          }
          continue;
        }
        const cand = [];
        for (let i = 0; i < n; i++) {
          const s = S[i]; if (s.fled || held.has(i) || s.hero || kindOf(battle, s) !== v || (nearOnly && !nearOnly(s))) continue;
          if (!s.alive && battle.time - s.deadAt > 4) continue;
          const d = Math.hypot(s.x - cx, s.z - cz); if (d > Q.nearR) continue;
          sphere.center.set(s.x, (groundAt ? groundAt(s.x, s.z) : 0) + 1, s.z); if (!frustum.intersectsSphere(sphere)) continue;
          cand.push([d, i]);
        }
        cand.sort((p, q) => p[0] - q[0]);
        for (let k = 0; k < Math.min(free.length, cand.length); k++) {
          const a = free[k], s = S[cand[k][1]];
          a.soldier = s.i; a.leaving = false; a.fade = 0; a.act = -1; a.actT = -1; setNearTeam(a, v.team);
          a.c.group.visible = true;
        }
      }
    }
    // ---- near: drive the characters; their fade decides how much of the mid soldier still shows
    const tn = performance.now();
    const nearFade = new Map();
    for (const v of byKey.values()) for (const a of v.pool.actors) {
      if (a.soldier < 0) continue;
      const s = S[a.soldier];
      a.c.group.visible = !force && (onlySide == null || s.side === onlySide);
      if (force) continue;
      a.fade = Math.max(0, Math.min(1, a.fade + (a.leaving ? -dt : dt) / 0.35));
      if (a.leaving && a.fade <= 0) { a.soldier = -1; a.c.group.visible = false; continue; }
      const x = s.alive && !s.fixed ? s.px + (s.x - s.px) * alpha : s.x, z = s.alive && !s.fixed ? s.pz + (s.z - s.pz) * alpha : s.z;
      a.c.group.position.set(x, groundAt ? groundAt(x, z) : 0, z);
      a.c.group.rotation.y = ry[s.i];
      if (a.act !== s.act || a.actT !== s.actT) {
        const fresh = a.act < 0, name = NEAR_ACT[s.act] || 'idle';
        a.c.play(name, fresh ? 0 : 0.15);
        // catch up to where the clip already is, so near and mid show the SAME pose while they cross-fade (a freshly
        // handed-over character used to start its clip from the top: two different poses half-drawn each = a ghost)
        const loopPhase = s.act <= ACT.run ? (s.look / 65536) * 2.4 : 0, len = a.c.clipSecs?.[name] || 1;
        const lag = now - s.actT + loopPhase;
        if (fresh && lag > 0) a.c.update(s.act <= ACT.run ? lag % len : Math.min(lag, len));
        else if (lag > 0 && lag < 3) a.c.update(Math.min(lag, 0.5));
        a.act = s.act; a.actT = s.actT;
      }
      // the nearest animate every frame; the rest every other frame with the time saved up (each Tabard update
      // poses ~65 bones, cloth and hair: about 1 ms on a desktop processor, the near tier's real cost)
      a.acc = (a.acc || 0) + dt;
      const dn = Math.hypot(x - cx, z - cz);
      if (dn <= Q.fullR || ((frameNo + a.c.group.id) & 1) === 0) { a.c.update(a.acc); a.acc = 0; }
      nearFade.set(s.i, a.fade);
      stat.near++;
    }

    stat.nearMs = stat.nearMs * 0.9 + (performance.now() - tn) * 0.1;
    const tt = performance.now();
    // ---- mid + far
    for (const v of byKey.values()) { v.mid.begin(); v.far.begin(); }
    const nearR = Q.nearR, farR = Q.farR, band = Q.band;
    for (let i = 0; i < n; i++) {
      const s = S[i];
      if (s.fled || s.hero || (onlySide != null && s.side !== onlySide)) continue;
      const v = kindOf(battle, s); if (!v) continue;
      if ((s.x - cx) ** 2 + (s.z - cz) ** 2 < 450 * 450) v.seenAt = battle.time;      // (evict: a kind with soldiers within 450 m stays)
      const x = s.alive && !s.fixed ? s.px + (s.x - s.px) * alpha : s.x, z = s.alive && !s.fixed ? s.pz + (s.z - s.pz) * alpha : s.z;
      // #275: the dead lie a while, then sink into the ground and are gone
      let y = groundAt ? groundAt(x, z) : 0, sinkK = 0;
      if (!s.alive) {
        const age = battle.time - s.deadAt;
        if (age > Q.corpseLinger + Q.corpseSink) { stat.gone++; continue; }
        if (age > Q.corpseLinger) { sinkK = (age - Q.corpseLinger) / Q.corpseSink; y += -0.6 * sinkK; stat.sinking++; }
        stat.dead++;
      }
      sphere.center.set(x, y + 1, z);
      if (!frustum.intersectsSphere(sphere)) { stat.culled++; continue; }
      // facing: turned smoothly toward the sim's facing
      let dy = s.yaw - ry[i]; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); ry[i] += dy * Math.min(1, dt * 12);
      if (s.burn > 0 && !s.alive) charred[i] = 1;
      const char = s.burn > 0 && s.alive ? 1 + Math.min(1, s.burn / 2) : charred[i] ? 1 : 0;
      const team = debugTint ? null : v.team;
      const d = Math.hypot(x - cx, z - cz);
      const nf = nearFade.get(i) ?? 0;
      const tFar = force ? 0 : Math.min(1, Math.max(0, (d - farR) / band));
      const midFade = (1 - nf) * (1 - tFar) * (1 - sinkK);
      const loopPhase = (s.act <= ACT.run) ? (s.look / 65536) * 2.4 : 0;
      if (midFade > 0.001) {
        const row = v.vat.clips[MID_CLIP[s.act]] || v.vat.clips.idle;
        v.mid.add(x, y, z, ry[i], row, s.actT - loopPhase, debugTint ? (nf > 0 ? tierCol[0] : tierCol[1]) : team, char, midFade);
        if (nf <= 0) stat.mid++;
      }
      if (tFar > 0.001 && sinkK < 0.999) {
        // a dead far soldier lies FLAT on the ground (the top-down picture), not an upright card of a lying body (#275)
        const flat = !s.alive && v.imp.columns.dead;
        if (flat) stat.deadFlat++;
        v.far.add(x, y, z, ry[i], flat ? v.imp.columns.dead : v.imp.columns[FAR_CLIP[s.act]] || v.imp.columns.idle, s.actT - loopPhase, debugTint ? tierCol[2] : team, Math.min(1, char), tFar * (1 - sinkK));
        if (tFar >= 0.999) stat.far++; else stat.blend++;
      }
    }
    for (const v of byKey.values()) { v.mid.end(); v.far.end(); }
    stat.tierMs = stat.tierMs * 0.9 + (performance.now() - tt) * 0.1;
    stat.draws = renderer.info.render.calls;
  }

  return {
    prepare, update, root, time, ensure,
    /** (2026-12-22, Crownmarch R12: "every unit has its icon") a baked kind's picture — its far card standing, seen from the
     *  front — as an image URL for a card or a button; null until the kind is baked. Made once per kind. */
    portrait(key) {
      const v = byKey.get(key); if (!v) return null;
      if (v.pic !== undefined) return v.pic;
      try {
        const imp = v.imp, d = imp.colour.texture.image.data, W = imp.width, cw = imp.cellW, ch = imp.cellH, col = imp.columns.idle.start;
        const c = document.createElement('canvas'); c.width = cw; c.height = ch;
        const g = c.getContext('2d'), im = g.createImageData(cw, ch);
        for (let r = 0; r < ch; r++) { const src = ((imp.height - 1 - r) * W + col * cw) * 4; im.data.set(d.subarray(src, src + cw * 4), r * cw * 4); }
        g.putImageData(im, 0, 0); v.pic = c.toDataURL('image/png');
      } catch { v.pic = null; }
      return v.pic;
    },
    /** (2026-12-22, Crownmarch #326) build n of a lazy type's near characters now — behind a loading screen, so the first
     *  Tabard build of a visit (its one-time data, face and hair set-up) is not paid in play. Resolves when built. */
    warmNear(key, n = 1) {
      const v = byKey.get(key), pool = v?.pool; if (!pool?.lazy || pool.building || pool.actors.length >= n) return Promise.resolve();
      pool.building = true;
      return createNearPool(pool.troop, { faction: pool.faction, size: n - pool.actors.length, scene: root, pace })
        .then(async p => { for (const a of p.actors) { try { await warmShaders(renderer, a.c.group, { camera, scene, into: ['screen'], hidden: true }); } catch { /* drawn anyway */ } } pool.actors.push(...p.actors); })
        .catch(err => console.warn('fellhost: near characters for ' + key + ' failed', err)).finally(() => { pool.building = false; });
    },
    /** Is this troop type (key) drawn yet? */
    has: key => byKey.has(key),
    /** A soldier slot taken by someone new (Crownmarch R10: the long dead give up their slots): forget how the last one in it
     *  looked (burnt black) and faced. */
    forget(i) { if (i < charred.length) charred[i] = 0; if (i < ry.length) ry[i] = 0; },
    pending: () => ensuring.size,
    setDebugTint(on) { debugTint = !!on; },
    setOnlySide(side) { onlySide = side; },
    setForce(f) { force = f; },
    stats: () => ({ ...stat, kinds: byKey.size, quality: Q }),
    /** checks (tools/check-lod.mjs): the dead as drawn — lying flat far away, sinking, gone */
    corpseCheck: () => ({ dead: stat.dead, flat: stat.deadFlat, sinking: stat.sinking, gone: stat.gone }),
    lights,
    get quality() { return Q; },
    kinds: byKey,
  };
}
