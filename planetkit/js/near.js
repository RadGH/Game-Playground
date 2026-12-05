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
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { planFauna, makeFlock, makeCritter, update as faunaUpdate } from '../../faunakit/js/kit.js';
import { warmShaders } from '../../shared/shader-warm.js';
import { SPECIES } from '../../treekit/js/species.js';
import { chunkKeyAt, chunkCentre, gridGround } from './nearplan.js';
import { createTreePool } from './treepool.js';

const ONE_TREE_LOD = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('treelod') === '2');
const STANDINS = typeof location !== 'undefined' && new URLSearchParams(location.search).get('standins') === '1';
const RINGS = { low: { near: 150, fine: 0, mid: 600, crowns: 14000, density: 0.35 }, medium: { near: 210, fine: 100, mid: 1000, crowns: 36000, density: 0.5 }, high: { near: 360, fine: 200, mid: 1400, crowns: 60000, density: 0.85 } };

// crown colours by tree form (the leaf pictures are greens; a tint multiplies them)
const FORM_GREEN = { conifer: [0.05, 0.11, 0.05], spire: [0.05, 0.1, 0.045], round: [0.09, 0.17, 0.045], tall: [0.09, 0.16, 0.045], spread: [0.11, 0.17, 0.045], weeping: [0.12, 0.19, 0.06], palm: [0.12, 0.19, 0.06] };

function crownMaterial(THREE) {
  return new THREE.ShaderMaterial({
    uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunLight: { value: 4.4 }, uAmb: { value: 1.1 }, uFade: { value: new THREE.Vector2(800, 1000) } },
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 tint;
      varying vec3 vTint, vN; varying float vDist, vH;
      void main() {
        vTint = tint;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vH = position.y;
        vDist = length(w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uSun; uniform float uSunLight, uAmb; uniform vec2 uFade;
      varying vec3 vTint, vN; varying float vDist, vH;
      void main() {
        #include <logdepthbuf_fragment>
        // fade out over the last part of the ring, dithered (no sorting): the ground colour takes over
        float f = 1.0 - smoothstep(uFade.x, uFade.y, vDist);
        float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        if (n > f) discard;
        vec3 N = normalize(vN);
        float l = max(dot(N, uSun) * 0.6 + 0.4, 0.0);
        vec3 col = vTint * (uSunLight * l + uAmb) * (0.75 + 0.25 * vH);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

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

export function createNear({ THREE, scene, renderer, camera, gen, pool, tier = 'medium', spacing = 0.9, wind = null }) {
  const ring = RINGS[tier] || RINGS.medium;
  const quality = tier === 'low' ? 'low' : tier === 'high' ? 'high' : 'medium';
  const R = gen.R;
  const group = new THREE.Group(); group.name = 'near'; scene.add(group);
  // every chunk's trees in one shared set of draws (js/treepool.js)
  const pool2 = createTreePool({ THREE, wind, addFade });
  group.add(pool2.group);
  const plans = new Map();         // key → chunk data | 'pending'
  const built = new Map();         // key → { group, frame }
  let building = null, frameNo = 0, lastCam = null, crownsDirty = true, lastNow = null;
  const faunaCam = new THREE.Object3D();
  const stats = { planned: 0, near: 0, mid: 0, crowns: 0, building: 0, planMs: 0 };

  // ---- crowns: one instanced crown + one trunk for every tree of every mid-ring chunk
  // a crown is three lumps, not a ball (painted-tree silhouettes, not lollipops)
  // (60 triangles a crown: there are tens of thousands of them in a rainforest)
  const lump = (r, x, y, z) => {
    const g = new THREE.IcosahedronGeometry(r, 0);
    // round normals (a soft ball of leaves, not a faceted gem)
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
    g.translate(x, y, z); return g;
  };
  const crownGeo = mergeGeometries([lump(0.82, 0, 0.1, 0), lump(0.6, 0.42, -0.18, 0.22), lump(0.58, -0.36, -0.22, -0.3)]);
  const trunkGeo = new THREE.CylinderGeometry(0.5, 0.7, 1, 6, 1, true); trunkGeo.translate(0, 0.5, 0);
  const cmat = crownMaterial(THREE), tmat = crownMaterial(THREE);
  const crowns = new THREE.InstancedMesh(crownGeo, cmat, ring.crowns), trunks = new THREE.InstancedMesh(trunkGeo, tmat, ring.crowns);
  for (const m of [crowns, trunks]) { m.count = 0; m.frustumCulled = false; m.matrixAutoUpdate = true; group.add(m); }
  crowns.geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(ring.crowns * 3), 3));
  trunks.geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(ring.crowns * 3), 3));
  let anchor = null;               // planet-centred point the crown matrices are relative to
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3();

  function frameOf(ch) {
    // a chunk's frame from its stored axes (rebuilt here without the generator: origin + axes are all we need)
    const U = ch.dir, l = Math.hypot(U[0], U[2]) || 1;
    let E = [U[2] / l, 0, -U[0] / l];                               // (0,1,0) × up, normalised
    if (Math.hypot(U[0], U[2]) < 1e-9) E = [1, 0, 0];
    const S = [E[1] * U[2] - E[2] * U[1], E[2] * U[0] - E[0] * U[2], E[0] * U[1] - E[1] * U[0]];
    const O = ch.h0;
    return { O, E, U, S, toWorld: (x, y, z) => [O[0] + E[0] * x + U[0] * y + S[0] * z, O[1] + E[1] * x + U[1] * y + S[1] * z, O[2] + E[2] * x + U[2] * y + S[2] * z] };
  }

  // (M6) each chunk's crowns and trunks are worked out ONCE (matrices relative to the chunk's own origin, tints) and the
  // shared draws are put together by copying those blocks: rebuilding 18,000 crowns from the plans every time a chunk
  // arrived or faded in was a 20–50 ms stall while walking or flying low (the "running into a town" spikes)
  function crownBlock(ch) {
    if (ch.crownBlock) return ch.crownBlock;
    const F = ch.frame || (ch.frame = frameOf(ch));
    Q.setFromUnitVectors(UP, D.set(F.U[0], F.U[1], F.U[2]));
    const list = [...ch.plan.trees, ...ch.plan.deadwood], dead0 = ch.plan.trees.length, n = list.length;
    const cm = new Float32Array(n * 16), tm = new Float32Array(n * 16), ct = new Float32Array(n * 3), tt = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const t = list[k];
      const sp = SPECIES[t.id] || {};
        const h = t.h || 10, form = sp.form || 'round';
        const cr = Math.max(1.5, (sp.crown?.radius || 4) * h / (sp.size?.height || 12));
        const conifer = form === 'conifer' || form === 'spire';
        const start = sp.trunk?.crownStart ?? 0.4;
        const P = F.toWorld(t.x, t.y, t.z);
        const rel = [P[0] - F.O[0], P[1] - F.O[1], P[2] - F.O[2]];
        // trunk: from the ground to the crown's middle
        const top = conifer ? h * 0.35 : h * (start + 0.12);
        const tr = Math.max(0.25, (sp.trunk?.radius || 0.5) * h / (sp.size?.height || 12));
        M4.compose(V.set(rel[0], rel[1], rel[2]), Q, S3.set(tr, top, tr)); M4.toArray(tm, k * 16);
        const bt = sp.bark?.tint || [1, 1, 1];
        tt[k * 3] = 0.1 * bt[0]; tt[k * 3 + 1] = 0.075 * bt[1]; tt[k * 3 + 2] = 0.055 * bt[2];
        // crown: a squashed ball (a tall cone-ish ball for conifers) round the crown's middle
        const cy = conifer ? h * 0.55 : h * (start + (1 - start) * 0.52);
        const ry = conifer ? h * 0.45 : (h * (1 - start) * 0.55);
        const off = [F.U[0] * cy, F.U[1] * cy, F.U[2] * cy];
        M4.compose(V.set(rel[0] + off[0], rel[1] + off[1], rel[2] + off[2]), Q, S3.set(conifer ? cr * 0.6 : cr, ry, conifer ? cr * 0.6 : cr)); M4.toArray(cm, k * 16);
        const g = FORM_GREEN[form] || FORM_GREEN.round, lt = sp.leaves?.tint || [1, 1, 1];
        const dead = t.state === 'dead' || t.state === 'snag' || k >= dead0;
        if (dead) { ct[k * 3] = 0.16; ct[k * 3 + 1] = 0.13; ct[k * 3 + 2] = 0.1; } else { ct[k * 3] = g[0] * lt[0]; ct[k * 3 + 1] = g[1] * lt[1]; ct[k * 3 + 2] = g[2] * lt[2]; }
    }
    return (ch.crownBlock = { n, cm, tm, ct, tt });
  }
  function rebuildCrowns(cam) {
    anchor = cam.slice();
    let n = 0;
    const tC = crowns.geometry.attributes.tint.array, tT = trunks.geometry.attributes.tint.array, mC = crowns.instanceMatrix.array, mT = trunks.instanceMatrix.array;
    for (const [key, ch] of plans) {
      // (a light chunk keeps its crowns when the outer trees are stand-ins: STANDINS)
      if (ch === 'pending' || (built.get(key)?.done && !(STANDINS && built.get(key).q === 'low')) || !ch.mid) continue;
      const B = crownBlock(ch), F = ch.frame, m = Math.min(B.n, ring.crowns - n);
      if (m <= 0) break;
      mC.set(m === B.n ? B.cm : B.cm.subarray(0, m * 16), n * 16); mT.set(m === B.n ? B.tm : B.tm.subarray(0, m * 16), n * 16);
      tC.set(m === B.n ? B.ct : B.ct.subarray(0, m * 3), n * 3); tT.set(m === B.n ? B.tt : B.tt.subarray(0, m * 3), n * 3);
      // the block is relative to the chunk's origin: move it to the anchor (translation only)
      const ox = F.O[0] - anchor[0], oy = F.O[1] - anchor[1], oz = F.O[2] - anchor[2];
      for (let k = n; k < n + m; k++) { const o = k * 16 + 12; mC[o] += ox; mC[o + 1] += oy; mC[o + 2] += oz; mT[o] += ox; mT[o + 1] += oy; mT[o + 2] += oz; }
      n += m;
    }
    crowns.count = trunks.count = n;
    for (const m of [crowns, trunks]) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.tint.needsUpdate = true; }
    stats.crowns = n;
    crownsDirty = false;
  }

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

  function update(cam, now) {
    frameNo++;
    const altSea = Math.hypot(...cam) - R;
    const active = altSea < ring.mid * 1.2 + 600;
    group.visible = active && !api.hidden;
    if (!active) return;
    // placing what is built (every frame)
    for (const b of built.values()) {
      // fading in; once solid, its crowns go (the crowns stood in for it until then)
      const f = Math.min(1, ((now ?? 0) - b.born) / 0.8); b.group.userData.fade = f;
      if (f >= 1 && !b.done) { b.done = true; crownsDirty = true; }
      if (f >= 1 && !b.committed) { b.committed = true; pool2.commit(b.group.userData.treeKey); }
    }
    for (const b of built.values()) b.group.matrix.fromArray(b.F.matrixElements ? b.F.matrixElements(cam) : [b.F.E[0], b.F.E[1], b.F.E[2], 0, b.F.U[0], b.F.U[1], b.F.U[2], 0, b.F.S[0], b.F.S[1], b.F.S[2], 0, b.F.O[0] - cam[0], b.F.O[1] - cam[1], b.F.O[2] - cam[2], 1]);
    pool2.update(cam);
    if (anchor) { crowns.position.set(anchor[0] - cam[0], anchor[1] - cam[1], anchor[2] - cam[2]); trunks.position.copy(crowns.position); }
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
    lastNow = now;
    const sunU = cmat.uniforms.uSun.value; void sunU;
    // choosing and streaming: every 8 frames, or after moving 30 m
    const moved = !lastCam || Math.hypot(cam[0] - lastCam[0], cam[1] - lastCam[1], cam[2] - lastCam[2]) > 30;
    if (!(moved || frameNo % 8 === 0)) return;
    if (moved) lastCam = cam.slice();
    const want = wanted(cam);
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
      const next = order.find(([key, d]) => d < ring.near && plans.get(key) && plans.get(key) !== 'pending' && (!built.has(key) || (fine(d) && built.get(key).q === 'low')));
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
          crownsDirty = true;
        }, err => { building = null; stats.building = 0; console.warn('planetkit near build', err?.message || err); plans.delete(key); });
      }
    }
    // drop what is far behind (hysteresis), forget far plans
    for (const [key, b] of built) {
      const d = want.get(key);
      if (d === undefined || d > ring.near * 1.3) { b.group.children[0]?.userData?.dispose?.(); group.remove(b.group); pool2.remove(b.group.userData.treeKey); built.delete(key); crownsDirty = true; }
    }
    for (const [key, ch] of plans) {
      if (ch === 'pending') continue;
      const d = want.get(key);
      const mid = d !== undefined && d < ring.mid;
      if (mid !== ch.mid) { ch.mid = mid; crownsDirty = true; }
      if (d === undefined && plans.size > 400) plans.delete(key);
    }
    if (crownsDirty || !anchor || Math.hypot(cam[0] - anchor[0], cam[1] - anchor[1], cam[2] - anchor[2]) > 2500) rebuildCrowns(cam);
    stats.near = built.size; stats.mid = [...plans.values()].filter(c => c !== 'pending' && c.mid).length;
  }
  /** Sun direction for the crowns' own shading. */
  function light(sunDir, sunLight = 4.4, amb = 1.1) { for (const m of [cmat, tmat]) { m.uniforms.uSun.value.copy(sunDir); m.uniforms.uSunLight.value = sunLight * 0.7; m.uniforms.uAmb.value = amb * 0.75;   // (a bit darker: the real trees' leaves are shaded inside)
 m.uniforms.uFade.value.set(ring.mid * 0.8, ring.mid); } }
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
    if (o.crowns != null) crowns.visible = trunks.visible = o.crowns;
    if (o.grass != null) api.grassShown = o.grass;   // the ground cover's own culling asks this every frame
    for (const b of built.values()) b.group.children[0]?.traverse(c => {
      if (!c.isMesh && !c.isPoints) return;
      const isGrass = (/grass/.test(c.name || '') && !/tuft/.test(c.name || '')) || /^ground cover/.test(c.name || '');
      if (isGrass && o.grass != null) c.visible = o.grass; else if (!isGrass && o.props != null) c.visible = o.props;
    });
  }
  const api = { update, light, stats, group, settled, crowns, debug, draws, colliders, showParts, trees: pool2.stats, hidden: false, fauna: true };
  if (typeof window !== 'undefined') window.planetNear = api;     // (measuring: tools and the console reach showParts / draws)
  return api;
}
