// Planet Kit — the near ground: Biome Kit planting (Tree Kit trees, painted rocks, props, leaf piles) in ~230 m chunks
// round the camera, and the same trees as cheap painted crowns further out, so the forest you see from 1 km is the
// forest you land in (PLAN.md §2.4 "Trees: instanced → simple crowns → ground colour").
//
//   const near = createNear({ THREE, scene, renderer, camera, gen, pool, tier, spacing, wind })
//   near.update(cam /* planet-centred, metres */, now)       every frame (it does real work only every few frames)
//   near.stats   { planned, near, mid, crowns, building }
//
// Rings (Medium; Low is smaller): full Biome Kit chunks whose middle is within 210 m of the camera, crowns out to
// 1,000 m (fading out over the last 20 %), nothing beyond (the biome colour of the ground carries the forest).
// Plans come from the workers (js/nearplan.js); a chunk is built on the main thread one at a time, its shaders
// prepared before it shows (lessons rule 29).
import { buildBiome, tickGrass } from '../../biomekit/js/kit.js';
import { planFauna, makeFlock, makeCritter, update as faunaUpdate } from '../../faunakit/js/kit.js';
import { warmShaders } from '../../shared/shader-warm.js';
import { SPECIES } from '../../treekit/js/species.js';
import { chunkKeyAt, chunkCentre, gridGround } from './nearplan.js';
import { createTreePool, seasonOfBiome } from './treepool.js';
import { createImpostors } from './impostors.js';
import { treeTint } from '../../treekit/js/kit.js';

const ONE_TREE_LOD = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('treelod') === '2');
const STANDINS = typeof location !== 'undefined' && new URLSearchParams(location.search).get('standins') === '1';
// (M7c) near: a chunk's real trees are built when its middle is this close to the camera or to where the camera will be in
// `ahead` s — far enough that its nearest trees are ~60 m (Low) / ~100 m (Medium) off when they swap in for their
// pictures (was 150 / 210: on a phone the swap happened right next to you, the owner's "trees glitch as I fly")
const RINGS = { low: { near: 230, fine: 0, mid: 600, crowns: 14000, density: 0.35, ahead: 3 }, medium: { near: 280, fine: 100, mid: 1000, crowns: 36000, density: 0.5, ahead: 3 }, high: { near: 400, fine: 200, mid: 1400, crowns: 60000, density: 0.85, ahead: 3 } };

/** Give every material under root a dithered fade-in (no transparency sorting): a chunk of real trees grows out of
 *  the crowns that stood for it over ~0.8 s instead of popping in. Chains any onBeforeCompile already there (the
 *  Tree Kit's wind) and keys the program, so each material is built once (warmShaders builds it before it shows). */
function addFade(root, fadeOf) {
  root.traverse(o => {
    if (!o.isMesh && !o.isInstancedMesh && !o.isPoints) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || m.userData.pkFade) continue;
      m.userData.pkFade = { value: 1 };
      const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
      m.onBeforeCompile = function (sh, r) {
        if (prev) prev.call(this, sh, r);
        sh.uniforms.uPkFade = m.userData.pkFade;
        sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uPkFade;\nvoid main() {\n  if (uPkFade < 0.999 && fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) > uPkFade) discard;');
      };
      m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|pkfade'; };
      m.needsUpdate = true;
    }
    const before = o.onBeforeRender;
    o.onBeforeRender = function (r, sc, c, g, mat, grp) {
      if (before) before.call(this, r, sc, c, g, mat, grp);
      if (mat?.userData?.pkFade) { const f = fadeOf(); if (mat.userData.pkFade.value !== f) { mat.userData.pkFade.value = f; mat.uniformsNeedUpdate = true; } }
    };
  });
}

// ?ringold=1: the M7 ring (150 / 210 m, no look-ahead) — for before / after measurements
if (typeof location !== 'undefined' && /[?&]ringold=1/.test(location.search)) { RINGS.low.near = 150; RINGS.medium.near = 210; RINGS.high.near = 360; RINGS.low.ahead = RINGS.medium.ahead = RINGS.high.ahead = 0; }

export function createNear({ THREE, scene, renderer, camera, gen, pool, tier = 'medium', spacing = 0.9, wind = null, atmo = {} }) {
  const ring = RINGS[tier] || RINGS.medium;
  const quality = tier === 'low' ? 'low' : tier === 'high' ? 'high' : 'medium';
  const R = gen.R;
  const group = new THREE.Group(); group.name = 'near'; scene.add(group);
  // every chunk's trees in one shared set of draws (js/treepool.js)
  const pool2 = createTreePool({ THREE, wind, addFade });
  group.add(pool2.group);
  const plans = new Map();         // key → chunk data | 'pending'
  const built = new Map();         // key → { group, frame }
  let building = null, frameNo = 0, lastCam = null, crownsDirty = true, lastNow = null, lastStream = null;
  const vel = [0, 0, 0];
  const faunaCam = new THREE.Object3D();
  const stats = { planned: 0, near: 0, mid: 0, crowns: 0, building: 0, planMs: 0 };

  // ---- (M7) the LOD probe: which tier draws each planned tree this frame (tools/treelod.mjs). A tree is "double"
  // when two tiers draw it at once outside a crossfade; a "switch" is a change of the tier set drawing it.
  const probe = { on: false, frames: 0, secs: 0, treeFrames: 0, double: 0, cross: 0, switches: 0, gap: 0, visSwitches: 0, moves: 0, maxMove: 0, swapNear: Infinity, swaps: 0, last: new Map(), lastVis: new Map(), lastPos: new Map(), owned: new Set() };
  function probeStep(cam, dt) {
    probe.frames++; probe.secs += dt; probe.owned.clear();
    for (const [key, ch] of plans) {
      if (ch === 'pending') continue;
      const n = ch.plan.trees.length + ch.plan.deadwood.length; if (!n) continue;
      const s = tierState(key, ch, cam);
      const code = (s.real > 0 ? 1 : 0) | (s.stand > 0 ? 2 : 0);
      if (code) probe.owned.add(key);
      probe.treeFrames += n;
      if (code === 3) { if (s.real >= 1 && s.stand >= 1) probe.double += n; else probe.cross += n; }
      const was = probe.last.get(key);
      if (was !== undefined && was !== code) probe.switches += n;
      probe.last.set(key, code);
      // (M7c) drawn at all? a chunk the per-tree tiers own (settled) that neither draws is a hole in the forest; any change
      // of drawn / not drawn is a visible blink
      const o = own.get(key), now = lastNow ?? 0;
      const settledOwn = o && o.on && (o.t0 < 0 || now - o.t0 > FADE);
      // (a chunk handing over is drawn by the tier fading in AND the one fading out: only a settled owner that draws
      // nothing is a hole)
      const drawn = code ? 1 : !(o && o.on) ? 2 : settledOwn ? 0 : 3;   // 2: the far forest draws it, 3: handing over
      if (settledOwn && !code) probe.gap += n;
      const wv = probe.lastVis.get(key); if (wv !== undefined && (wv === 0) !== (drawn === 0)) probe.visSwitches += n;
      probe.lastVis.set(key, drawn);
      // trees never move: the first real tree of the chunk and its first impostor, frame to frame (planet-centred)
      const pr = pool2.firstWorld(built.get(key)?.group.userData.treeKey);
      const B = ch.impBlock, F = ch.frame;
      const pi = B && B.n && F ? [F.O[0] + B.off[0], F.O[1] + B.off[1], F.O[2] + B.off[2]] : null;
      for (const [tag, P] of [['r', pr], ['i', pi]]) {
        if (!P) continue;
        const k2 = key + tag, L = probe.lastPos.get(k2);
        if (L) { const dd = Math.hypot(P[0] - L[0], P[1] - L[1], P[2] - L[2]); if (dd > 0.05) { probe.moves++; probe.maxMove = Math.max(probe.maxMove, dd); } }
        probe.lastPos.set(k2, P);
      }
    }
  }
  function swapAt(key, cam) {
    if (!probe.on || !cam) return;
    const ch = plans.get(key); if (!ch || ch === 'pending') return;
    const F = ch.frame || (ch.frame = frameOf(ch));
    let best = Infinity;
    for (const t of ch.plan.trees) { const P = F.toWorld(t.x, t.y || 0, t.z); const d = Math.hypot(P[0] - cam[0], P[1] - cam[1], P[2] - cam[2]); if (d < best) best = d; }
    probe.swaps++; if (best < probe.swapNear) probe.swapNear = best;
  }
  function probeReport() {
    const trees = probe.treeFrames / Math.max(1, probe.frames);
    return { frames: probe.frames, secs: +probe.secs.toFixed(2), treesPerFrame: Math.round(trees), doublePerFrame: +(probe.double / Math.max(1, probe.frames)).toFixed(1), crossfadePerFrame: +(probe.cross / Math.max(1, probe.frames)).toFixed(1), gapTreesPerFrame: +(probe.gap / Math.max(1, probe.frames)).toFixed(1), blinksPerTreePerSec: +(probe.visSwitches / Math.max(1, trees) / Math.max(0.01, probe.secs)).toFixed(4), treeMoves: probe.moves, maxMoveM: +probe.maxMove.toFixed(3), chunkSwaps: probe.swaps, nearestSwapM: probe.swapNear === Infinity ? null : Math.round(probe.swapNear), switchesPerTreePerSec: +(probe.switches / Math.max(1, trees) / Math.max(0.01, probe.secs)).toFixed(4) };
  }
  const probeReset = () => { probe.frames = probe.secs = probe.treeFrames = probe.double = probe.cross = probe.switches = probe.gap = probe.visSwitches = probe.moves = probe.maxMove = probe.swaps = 0; probe.swapNear = Infinity; probe.last.clear(); probe.lastVis.clear(); probe.lastPos.clear(); };

  // ---- (M7) the far trees: impostors baked from the real Tree Kit trees (js/impostors.js), one per planned tree of every
  // chunk in the impostor ring that is not drawn for real. Ownership is per chunk: real (built), impostors, or the far
  // forest's clumps (js/forest.js) — never two at once except during a 0.8 s crossfade when a chunk changes hands.
  const imp = createImpostors({ THREE, renderer, tier, atmo });
  const CAP = ring.crowns;
  const igeo = imp.geometry(CAP);
  const crowns = new THREE.Mesh(igeo, imp.material); crowns.frustumCulled = false; crowns.name = 'tree impostors';
  group.add(crowns);
  const FADE = 0.8;
  let anchor = null;               // planet-centred point the impostor offsets are relative to
  const impState = new Map();      // chunk key → { on, t0 } (on: fading in / shown; off: fading out until t0 + FADE)
  const own = new Map();           // chunk key → { on, t0 } — the chunk's trees are drawn by real trees or impostors
  let ownVersion = 0; const ownChanged = new Set();
  let baking = false;

  function frameOf(ch) {
    // a chunk's frame from its stored axes (rebuilt here without the generator: origin + axes are all we need)
    const U = ch.dir, l = Math.hypot(U[0], U[2]) || 1;
    let E = [U[2] / l, 0, -U[0] / l];                               // (0,1,0) × up, normalised
    if (Math.hypot(U[0], U[2]) < 1e-9) E = [1, 0, 0];
    const S = [E[1] * U[2] - E[2] * U[1], E[2] * U[0] - E[0] * U[2], E[0] * U[1] - E[1] * U[0]];
    const O = ch.h0;
    return { O, E, U, S, toWorld: (x, y, z) => [O[0] + E[0] * x + U[0] * y + S[0] * z, O[1] + E[1] * x + U[1] * y + S[1] * z, O[2] + E[2] * x + U[2] * y + S[2] * z] };
  }
  const hash01 = (x, z) => { let h = Math.imul(Math.round(x * 16) | 0, 0x8da6b343) ^ Math.imul(Math.round(z * 16) | 0, 0xd8163841); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  // each chunk's impostors worked out ONCE (offsets from the chunk's own origin, scale / turn / kind / own number, tint);
  // null while one of its kinds is still being baked
  function impBlock(ch) {
    if (ch.impBlock) return ch.impBlock;
    const F = ch.frame || (ch.frame = frameOf(ch));
    const list = [...ch.plan.trees, ...ch.plan.deadwood], keys = [];
    let wait = false;
    for (const t of list) {
      const key = imp.kindOf({ ...t, season: t.season || seasonOfBiome(t.b) || ch.plan.season || 'summer' }, quality);
      keys.push(key);
      if (key && imp.request(key) === -1) wait = true;
    }
    if (wait) return null;
    const off = [], S = [], tint = [];
    for (let k = 0; k < list.length; k++) {
      const t = list[k], key = keys[k]; if (!key) continue;
      const info = imp.info(key); if (!info?.ready || info.index < 0) continue;
      const state0 = t.state || 'mature', h = t.h || (SPECIES[t.id]?.size?.height ?? 10) * imp.stateHeight(state0);
      const P = F.toWorld(t.x, (t.y || 0) - 0.15, t.z);
      off.push(P[0] - F.O[0], P[1] - F.O[1], P[2] - F.O[2]);
      S.push(h / info.unit, t.rot || 0, info.index, hash01(t.x + F.O[0] * 1e-3, t.z + F.O[2] * 1e-3));
      const c = treeTint(t.x, t.z, 1); tint.push(c[0], c[1], c[2]);
    }
    return (ch.impBlock = { n: off.length / 3, off: new Float32Array(off), S: new Float32Array(S), tint: new Float32Array(tint) });
  }
  function rebuildCrowns(cam) {
    anchor = cam.slice();
    let n = 0;
    const aOff = igeo.attributes.aOff, aS = igeo.attributes.aS, aT = igeo.attributes.aTint, aF = igeo.attributes.aFade;
    for (const [key, st] of impState) {
      const ch = plans.get(key); if (!ch || ch === 'pending') continue;
      const B = impBlock(ch); if (!B) continue;
      const m = Math.min(B.n, CAP - n); if (m <= 0) break;
      const F = ch.frame, ox = F.O[0] - anchor[0], oy = F.O[1] - anchor[1], oz = F.O[2] - anchor[2];
      for (let k = 0; k < m; k++) { const i = (n + k) * 3; aOff.array[i] = B.off[k * 3] + ox; aOff.array[i + 1] = B.off[k * 3 + 1] + oy; aOff.array[i + 2] = B.off[k * 3 + 2] + oz; }
      aS.array.set(m === B.n ? B.S : B.S.subarray(0, m * 4), n * 4); aT.array.set(m === B.n ? B.tint : B.tint.subarray(0, m * 3), n * 3);
      const dir = st.on ? (st.t0 < 0 ? 0 : 1) : -1;
      for (let k = 0; k < m; k++) { aF.array[(n + k) * 2] = st.t0; aF.array[(n + k) * 2 + 1] = dir; }
      n += m;
    }
    igeo.instanceCount = n;
    for (const a of [aOff, aS, aT, aF]) { a.needsUpdate = true; a.clearUpdateRanges?.(); }
    imp.material.uniforms.uAnchor.value.set(anchor[0], anchor[1], anchor[2]);
    stats.crowns = n;
    crownsDirty = false;
  }
  // which tier owns each planned chunk now (every frame: cheap, ~100 chunks); a change starts a crossfade at `now`
  function ownership(cam, now) {
    let reach = 0;
    for (const [key, ch] of plans) {
      if (ch === 'pending') continue;
      const b = built.get(key), real = !!b && !b.leaving;
      const w = centreOf(key), d = Math.hypot(w[0] - cam[0], w[1] - cam[1], w[2] - cam[2]);
      const st = impState.get(key);
      const inRange = active && (st?.on ? d < ring.mid * 1.12 : d < ring.mid);
      // the impostors stand for the chunk when it is in range, not drawn for real, and its kinds are baked
      const want = inRange && !real && !!impBlock(ch);
      if (want && !st?.on) { impState.set(key, { on: true, t0: st || b ? now : (firstFill ? -1 : now) }); crownsDirty = true; }
      else if (!want && st?.on) { impState.set(key, { on: false, t0: b ? (b.born ?? now) : now }); crownsDirty = true; }
      else if (!want && st && !st.on && now - st.t0 > FADE + 0.1) { impState.delete(key); crownsDirty = true; }
      const owned = want || real;
      if (owned && d + 120 > reach) reach = d + 120;
      const o = own.get(key);
      if (!o || o.on !== owned) { if (o || owned) { own.set(key, { on: owned, t0: o ? now : (firstFill ? -1 : now) }); ownChanged.add(key); ownVersion++; } }
    }
    for (const key of impState.keys()) if (!plans.has(key)) { impState.delete(key); crownsDirty = true; }
    for (const [key, o] of own) if (!plans.has(key) || plans.get(key) === 'pending') { if (o.on) { own.set(key, { on: false, t0: now }); ownChanged.add(key); ownVersion++; } else if (now - o.t0 > FADE + 0.1) own.delete(key); }
    firstFill = false;
    api.reach = reach;
  }
  let firstFill = true, active = false;

  async function buildChunk(key, ch, q = quality) {
    const groundAt = gridGround(ch);
    // ground cover on the full-detail chunks (K11: the Biome Kit's painted plants in near / mid / far layers; one tier
    // lighter than the chunk, since up to four chunks round the camera each grow their own part of it)
    const grass = q !== 'low';
    const main = ch.plan.biomes?.[0]?.id || null;
    const avoid = (x, z) => { const i = Math.round((x + ch.half) / ch.cell), j = Math.round((z + ch.half) / ch.cell); return i < 0 || j < 0 || i >= ch.n || j >= ch.n || ch.blocked?.[j * ch.n + i] === 1; };
    // the trees go to the shared pool; the Biome Kit builds the rest (rocks, props, leaf piles, grass)
    const g = await buildBiome({ ...ch.plan, id: main, trees: [], shrubs: [], deadwood: [] }, { quality: q, coverQuality: q === 'high' ? 'medium' : 'low', wind, groundAt, ground: false, grass, biomeAt: () => main, avoid });
    const holder = new THREE.Group(); holder.matrixAutoUpdate = false; holder.add(g);
    holder.userData.fade = 0; holder.userData.half = ch.half; holder.userData.groundAt = groundAt;
    const F0 = ch.frame || (ch.frame = frameOf(ch));
    // outer (light) chunks: with STANDINS their trees stay the painted crowns (the ground's rocks, props and grass still
    // come); only the chunks round the camera plant real Tree Kit trees — the pad's biggest single cost (M4 trial)
    const list = STANDINS && q === 'low' ? [] : [...ch.plan.trees, ...ch.plan.shrubs, ...ch.plan.deadwood];
    // (M6) on Medium every near tree uses the full-detail tree shapes, the light chunks too: one set of shapes instead of two
    // halves the shared tree draws (~90 → ~45; draws, not triangles, are what the pad is short of)
    const tq = ONE_TREE_LOD && quality === 'medium' ? 'medium' : q;
    // (a light chunk built again in full keeps the very same trees: they stay as they are, no fade)
    const same = built.get(key)?.group.userData.treeKey === key + '|' + tq;
    const trees = same ? [] : await pool2.add(key + '|' + tq, list, F0, tq, () => holder.userData.fade, ch.plan.season || 'summer');
    holder.userData.treeKey = key + '|' + tq; holder.userData.reused = same;
    const warmT = new THREE.Group(); for (const m of trees) warmT.add(m);
    // animals and birds of this patch of land (Fauna Kit: birds by the trees, small animals by rocks and water)
    try {
      const fa = planFauna(ch.plan, { seed: ch.plan.trees.length * 7919 + 17, time: 'day', groundAt, maxGroups: tier === 'low' ? 1 : 3 });
      for (const sp of fa.spawns) {
        if (sp.drawn === 'bird') holder.add(makeFlock({ kind: sp.kind, count: sp.count, area: { x: sp.x, z: sp.z, r: sp.radius }, perches: sp.perches, groundAt, water: sp.water ? { y: sp.y } : null, quality }).group);
        else if (sp.drawn === 'critter') holder.add(makeCritter(sp.kind, { count: sp.count, area: { x: sp.x, z: sp.z, r: sp.radius }, groundAt, water: { y: sp.y }, quality }).group);
      }
      stats.fauna = (stats.fauna || 0) + fa.spawns.length;
    } catch (e) { console.warn('planetkit fauna', e?.message || e); }
    holder.userData.F = ch.frame || (ch.frame = frameOf(ch));
    holder.userData.fade = 0;
    addFade(holder, () => holder.userData.fade);
    await warmShaders(renderer, holder, { camera, scene, into: ['screen'], shadows: false, timeout: 3000 });
    if (trees.length) await warmShaders(renderer, warmT, { camera, scene, into: ['screen'], shadows: false, timeout: 3000 });
    for (const m of trees) warmT.remove(m);
    if (!same) pool2.show(holder.userData.treeKey);
    return holder;
  }

  // (M6) a chunk's middle on the ground, worked out once per chunk (the generator's height was asked again for ~240 chunks
  // every 8th frame: 2–5 ms each time)
  const centres = new Map();
  function centreOf(key) {
    let w = centres.get(key);
    if (w) return w;
    const c = chunkCentre(key), gh = Math.max(0, gen.heightAt(c, 50));
    w = [c[0] * (R + gh), c[1] * (R + gh), c[2] * (R + gh)];
    if (centres.size > 4000) centres.clear();
    centres.set(key, w); return w;
  }
  // (probe) the old tiers: real trees (built chunk, its fade) and the crowns (mid chunks not yet solid, within the crowns' fade)
  function tierState(key, ch, cam) {
    const b = built.get(key), w = centreOf(key), d = Math.hypot(w[0] - cam[0], w[1] - cam[1], w[2] - cam[2]);
    void d;
    const st = impState.get(key), now = lastNow ?? 0;
    let stand = 0;
    if (st && crowns.visible) { const f = st.t0 < 0 ? 1 : Math.min(1, Math.max(0, (now - st.t0) / FADE)); stand = st.on ? f : 1 - f; }
    return { real: b ? b.group.userData.fade : 0, stand };
  }
  function wanted(cam) {
    // the chunks round the camera's spot on the ground: sample the tangent plane every 150 m
    const r = Math.hypot(...cam), up = cam.map(v => v / r);
    let E = [up[2], 0, -up[0]]; const el = Math.hypot(...E) || 1; E = E.map(v => v / el);
    const N = [up[1] * E[2] - up[2] * E[1], up[2] * E[0] - up[0] * E[2], up[0] * E[1] - up[1] * E[0]];
    const out = new Map(), reach = ring.mid + 170;
    for (let a = -reach; a <= reach; a += 150) for (let b = -reach; b <= reach; b += 150) {
      if (a * a + b * b > reach * reach) continue;
      const p = [up[0] * R + E[0] * a + N[0] * b, up[1] * R + E[1] * a + N[1] * b, up[2] * R + E[2] * a + N[2] * b];
      const l = Math.hypot(...p);
      const key = chunkKeyAt([p[0] / l, p[1] / l, p[2] / l]);
      if (out.has(key)) continue;
      const w = centreOf(key);
      out.set(key, Math.hypot(w[0] - cam[0], w[1] - cam[1], w[2] - cam[2]));
    }
    return out;
  }

  let lastCamNow = null;
  function update(cam, now) {
    frameNo++; lastCamNow = cam;
    const altSea = Math.hypot(...cam) - R;
    active = altSea < ring.mid * 1.2 + 600;
    imp.material.uniforms.uTime.value = now ?? 0;
    // (M7) the far trees' kinds are baked from the real trees between frames, a few at a time
    if (imp.pending() && !baking) { baking = true; imp.bake(tier === 'low' ? 6 : 10).then(() => { baking = false; crownsDirty = true; }, () => { baking = false; }); }
    ownership(cam, now ?? 0);
    if (crownsDirty && !active) rebuildCrowns(cam);
    group.visible = (active || impState.size > 0) && !api.hidden;
    // (M7b: the probe looks every frame, also while the ring is off — it used to keep the last owned set, so a camera that
    // climbed past the ring's reach counted the far forest as drawn over chunks nobody drew any more)
    if (!active) { if (anchor) crowns.position.set(anchor[0] - cam[0], anchor[1] - cam[1], anchor[2] - cam[2]); if (probe.on) probeStep(cam, Math.min(0.1, now - (lastNow ?? now))); lastNow = now; return; }
    // placing what is built (every frame)
    for (const [key, b] of built) {
      if (b.leaving) {
        // (M7) fading OUT over the impostors that took it back, then gone
        const f = Math.max(0, 1 - ((now ?? 0) - b.leaveT) / FADE); b.group.userData.fade = f;
        if (f <= 0) { b.group.children[0]?.userData?.dispose?.(); group.remove(b.group); pool2.remove(b.group.userData.treeKey); built.delete(key); crownsDirty = true; }
        continue;
      }
      // fading in over the impostors (they fade out over the same 0.8 s: js/impostors.js aFade)
      const f = Math.min(1, ((now ?? 0) - b.born) / FADE); b.group.userData.fade = f;
      if (f >= 1 && !b.done) { b.done = true; crownsDirty = true; }
      if (f >= 1 && !b.committed) { b.committed = true; pool2.commit(b.group.userData.treeKey); }
    }
    for (const b of built.values()) b.group.matrix.fromArray(b.F.matrixElements ? b.F.matrixElements(cam) : [b.F.E[0], b.F.E[1], b.F.E[2], 0, b.F.U[0], b.F.U[1], b.F.U[2], 0, b.F.S[0], b.F.S[1], b.F.S[2], 0, b.F.O[0] - cam[0], b.F.O[1] - cam[1], b.F.O[2] - cam[2], 1]);
    pool2.update(cam);
    if (anchor) crowns.position.set(anchor[0] - cam[0], anchor[1] - cam[1], anchor[2] - cam[2]);
    // the animals move (they look for the camera in the nearest chunk's own frame, to scatter from it)
    if (built.size && api.fauna !== false) {
      let best = null; for (const b of built.values()) { const d = Math.hypot(b.F.O[0] - cam[0], b.F.O[1] - cam[1], b.F.O[2] - cam[2]); if (!best || d < best.d) best = { d, b }; }
      const F = best.b.F, dd = [cam[0] - F.O[0], cam[1] - F.O[1], cam[2] - F.O[2]];
      faunaCam.position.set(dd[0] * F.E[0] + dd[1] * F.E[1] + dd[2] * F.E[2], dd[0] * F.U[0] + dd[1] * F.U[1] + dd[2] * F.U[2], dd[0] * F.S[0] + dd[1] * F.S[1] + dd[2] * F.S[2]);
      try { faunaUpdate(Math.min(0.1, now - (lastNow ?? now)), faunaCam); } catch { /* a creature without its model yet */ }
      // the ground cover grows round the camera: each chunk's is told where the camera is in its own frame, and a chunk
      // further than the cover reaches draws none (K11: plants out to 85 m on Medium, 115 m on High; wedges out of view skipped)
      for (const b of built.values()) {
        const fld = b.group.children[0]?.userData?.grass; if (!fld) continue;
        const G = b.F, gd = [cam[0] - G.O[0], cam[1] - G.O[1], cam[2] - G.O[2]];
        const lc = { x: gd[0] * G.E[0] + gd[1] * G.E[1] + gd[2] * G.E[2], y: gd[0] * G.U[0] + gd[1] * G.U[1] + gd[2] * G.U[2], z: gd[0] * G.S[0] + gd[1] * G.S[1] + gd[2] * G.S[2] };
        const reach = (fld.cover?.layers?.[2]?.radius ?? 70) + 5, half = b.group.userData.half ?? 120;
        const on = Math.max(Math.abs(lc.x), Math.abs(lc.z)) < half + reach && api.grassShown !== false;
        // (from more than 60 m over the ground the plants are too small to see: none drawn)
        const gAt = b.group.userData.groundAt, over = gAt ? lc.y - gAt(Math.max(-half, Math.min(half, lc.x)), Math.max(-half, Math.min(half, lc.z))) : lc.y;
        const near = on && over < 60;
        if (fld.mesh) fld.mesh.visible = near;
        if (near) fld.update(lc, fld.cover ? camera : undefined);
      }
      if (wind) tickGrass(wind, now);
    }
    if (crownsDirty) rebuildCrowns(cam);
    if (probe.on) probeStep(cam, Math.min(0.1, now - (lastNow ?? now)));
    lastNow = now;
    // choosing and streaming: every 8 frames, or after moving 30 m
    const moved = !lastCam || Math.hypot(cam[0] - lastCam[0], cam[1] - lastCam[1], cam[2] - lastCam[2]) > 30;
    if (!(moved || frameNo % 8 === 0)) return;
    // where the camera is heading: its velocity from the last few frames, eased (a turn does not throw the ring about)
    if (lastStream && now != null) { const dt = Math.max(1e-3, now - lastStream.t); if (dt > 0.05) { for (let k = 0; k < 3; k++) vel[k] += ((cam[k] - lastStream.p[k]) / dt - vel[k]) * Math.min(1, dt * 2); lastStream = { p: cam.slice(), t: now }; } } else lastStream = { p: cam.slice(), t: now ?? 0 };
    const ahead = [cam[0] + vel[0] * ring.ahead, cam[1] + vel[1] * ring.ahead, cam[2] + vel[2] * ring.ahead];
    if (moved) lastCam = cam.slice();
    const want = wanted(cam);
    // (M7c) a chunk's distance for building: to the camera now or to where it will be, whichever is nearer
    const dBuild = key => { const d = want.get(key); if (d === undefined) return Infinity; const w = centreOf(key); return Math.min(d, Math.hypot(w[0] - ahead[0], w[1] - ahead[1], w[2] - ahead[2])); };
    // plans: nearest first, leaving a worker free for the ground patches
    const order = [...want.entries()].filter(([, d]) => d < ring.mid).sort((a, b) => a[1] - b[1]);
    for (const [key] of order) {
      if (plans.has(key)) continue;
      if (pool.free() < 2) break;
      const job = pool.request({ type: 'dress', key, spacing, density: ring.density });
      if (!job) break;
      plans.set(key, 'pending');
      job.then(ch => { ch.mid = true; plans.set(key, ch); stats.planned++; stats.planMs += ch.ms; crownsDirty = true; }, err => { plans.delete(key); console.warn('planetkit near plan', err?.message || err); });
    }
    // near builds: one at a time, nearest first
    if (!building) {
      // full detail for the chunks right round the camera, the Biome Kit's light models for the rest of the ring; a light
      // chunk the camera comes close to is built again in full (fading in over the light one)
      const fine = d => d < ring.fine && quality !== 'low';
      const next = order.map(([key, d]) => [key, d, dBuild(key)]).sort((a, b) => a[2] - b[2]).find(([key, d, db]) => db < ring.near && plans.get(key) && plans.get(key) !== 'pending' && (!built.has(key) || (fine(d) && built.get(key).q === 'low')));
      if (next) {
        const [key, dist] = next, ch = plans.get(key), q = fine(dist) ? quality : 'low';
        building = key; stats.building = 1;
        buildChunk(key, ch, q).then(holder => {
          building = null; stats.building = 0;
          if (!lastCam) return;
          const old = built.get(key);
          if (holder.userData.reused && !old) { holder.children[0]?.userData?.dispose?.(); return; }   // dropped meanwhile: its trees went with it
          if (old) { old.group.children[0]?.userData?.dispose?.(); group.remove(old.group); if (old.group.userData.treeKey !== holder.userData.treeKey) pool2.remove(old.group.userData.treeKey); }
          group.add(holder);
          built.set(key, { group: holder, F: holder.userData.F, born: lastNow ?? 0, done: !!old, q });
          if (!old) swapAt(key, lastCamNow);
          crownsDirty = true;
        }, err => { building = null; stats.building = 0; console.warn('planetkit near build', err?.message || err); plans.delete(key); });
      }
    }
    // drop what is far behind (hysteresis), forget far plans
    for (const [key, b] of built) {
      const d = want.get(key);
      if (b.leaving) continue;
      if (d === undefined || dBuild(key) > ring.near * 1.3) {
        // (M7) not at once: it hands its trees back to the impostors and fades out over them
        b.leaving = true; b.leaveT = lastNow ?? 0; crownsDirty = true; swapAt(key, cam);
        if (b.committed) pool2.uncommit(b.group.userData.treeKey, () => b.group.userData.fade); else pool2.show(b.group.userData.treeKey);
      }
    }
    for (const [key, ch] of plans) {
      if (ch === 'pending') continue;
      const d = want.get(key);
      const mid = d !== undefined && d < ring.mid;
      if (mid !== ch.mid) { ch.mid = mid; crownsDirty = true; }
      if (d === undefined && plans.size > 400) plans.delete(key);
    }
    if (!anchor || Math.hypot(cam[0] - anchor[0], cam[1] - anchor[1], cam[2] - anchor[2]) > 2500) crownsDirty = true;
    stats.near = built.size; stats.mid = [...plans.values()].filter(c => c !== 'pending' && c.mid).length;
  }
  /** (M7) The scene's lights (js/shipview.js lights: the sun and the sky / ground fill): the impostors are lit by them,
   *  like the real trees. */
  function light(lights) { if (lights) imp.light(lights); }
  const settled = () => building === null && ![...plans.values()].includes('pending');
  const debug = cam => { const w = wanted(cam); return { want: w.size, nearest: Math.min(...w.values()), free: pool.free(), active: Math.hypot(...cam) - R }; };
  /** Things to walk round near a point (planet-centred): every planned chunk's Biome Kit colliders (tree trunks at
   *  their drawn size, rocks, props) as circles for js/walk.js — the same plan the trees are drawn from. */
  function colliders(p, r = 4) {
    const out = [], pl = Math.hypot(p[0], p[1], p[2]), h = pl - R;
    for (const ch of plans.values()) {
      if (ch === 'pending' || !ch.plan?.colliders) continue;
      const F = ch.frame || (ch.frame = frameOf(ch));
      const d = [p[0] - F.O[0], p[1] - F.O[1], p[2] - F.O[2]];
      const x = d[0] * F.E[0] + d[1] * F.E[1] + d[2] * F.E[2], z = d[0] * F.S[0] + d[1] * F.S[1] + d[2] * F.S[2];
      if (Math.abs(x) > ch.half + r + 4 || Math.abs(z) > ch.half + r + 4) continue;
      const y = d[0] * F.U[0] + d[1] * F.U[1] + d[2] * F.U[2];
      for (const c of ch.plan.colliders) {
        if (Math.abs(c.x - x) > r + c.r || Math.abs(c.z - z) > r + c.r) continue;
        out.push({ kind: 'circle', c: F.toWorld(c.x, y, c.z), r: c.r, top: h + (c.h ?? 2), of: c.kind });
      }
    }
    return out;
  }
  /** What the near ring draws, by mesh name (for trimming). */
  const draws = () => { const out = {}; group.traverseVisible(o => { if (o.isMesh || o.isPoints || o.isLine) { const k = (o.name || o.geometry?.type || '?') + (o.isInstancedMesh ? ' [inst ' + o.count + ']' : ''); out[k] = (out[k] || 0) + 1; } }); return out; };
  /** Measuring aid: hide parts of the ring ({ trees, crowns, grass, props }: false hides). */
  function showParts(o = {}) {
    if (o.trees != null) pool2.group.visible = o.trees;
    if (o.crowns != null) crowns.visible = o.crowns;
    if (o.grass != null) api.grassShown = o.grass;   // the ground cover's own culling asks this every frame
    for (const b of built.values()) b.group.children[0]?.traverse(c => {
      if (!c.isMesh && !c.isPoints) return;
      const isGrass = (/grass/.test(c.name || '') && !/tuft/.test(c.name || '')) || /^ground cover/.test(c.name || '');
      if (isGrass && o.grass != null) c.visible = o.grass; else if (!isGrass && o.props != null) c.visible = o.props;
    });
  }
  /** A one-tree copy of the impostor draw for warming its shader before the first view (an empty instanced draw compiles nothing). */
  function warmMesh() { const g = imp.geometry(1); g.instanceCount = 1; g.attributes.aOff.setXYZ(0, 0, -1e5, 0); g.attributes.aS.setXYZW(0, 1, 0, 0, 0.5); const m = new THREE.Mesh(g, imp.material); m.frustumCulled = false; return m; }
  /** (probe) why a chunk counts as drawn by the per-tree tiers: its tier state, ownership, build. */
  const ownDebug = () => [...probe.owned].slice(0, 12).map(key => { const ch = plans.get(key), b = built.get(key), w = centreOf(key), c = lastCam || [0, 0, 0]; return { key, d: Math.round(Math.hypot(w[0] - c[0], w[1] - c[1], w[2] - c[2])), tier: ch && ch !== 'pending' ? tierState(key, ch, c) : null, imp: impState.get(key) || null, own: own.get(key) || null, built: b ? { fade: b.group.userData.fade, leaving: !!b.leaving, q: b.q } : null, active, now: lastNow }; });
  const api = { ownDebug, warmMesh, imp, ownership: { map: own, changed: ownChanged, get version() { return ownVersion; } }, reach: 0, probe, probeReport, probeReset, update, light, stats, group, settled, crowns, debug, draws, colliders, showParts, trees: pool2.stats, hidden: false, fauna: true };
  if (typeof window !== 'undefined') window.planetNear = api;     // (measuring: tools and the console reach showParts / draws)
  return api;
}
