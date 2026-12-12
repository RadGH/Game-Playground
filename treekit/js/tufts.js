// Tree Kit — fluffy leaf tufts (moved here from Oathwild's js/client/render/tufts.js 2026-11-26; Oathwild imports this
// file by path). The stylized-tree technique used across games and the three.js community (owner 2026-11-24:
// "Trees look bad compared to Thousandvale … look at reddit and github for some procedurally generated trees and foliage
// instead of reinventing the wheel"). Sources this follows:
//   • Michael Dougall, "Creating fluffy trees with Three.js" (douges.dev/blog/threejs-trees-1), after Pontus Karlsson's
//     Unity method: foliage is many small quads; the vertex shader pushes each quad's corners out IN VIEW SPACE, so every
//     tuft turns to face the camera and the crown reads as a solid, soft ball from every side and distance.
//   • leoawen/fluffytree-threejs (MIT) and the three.js forum "Fluffy Tree - Anime Style": split the canopy into
//     clusters / tufts and light each one as a ball.
// Our own parts: the clumps come from build.js's plan (the trunk, limbs and colliders do not change), normals point
// out of each clump (a clump lights like one ball), the tuft pictures are painted (js/leafpaint.js from
// data/leaves.json — each species family its own leaf: oak lobes, birch teeth, maple stars, needles of pine / spruce /
// fir / cedar, flowers, fruit), and each tuft's size is in the tree's own units and grows with the instance's scale, so
// a 40 m giant has big leaves, not a few huge flat cards (lessons rule 74).
//
// Round 3 (2026-11-30): the atlas holds only the kinds a page uses. A tuft stores WHICH cell it shows (aCell = column,
// row) and its corner inside the cell (uv 0..1); the shader turns that into the atlas position with uTuftGrid, so the
// atlas can grow when a new kind is asked for without touching any built tree. Leaves rustle by turning a little in
// place (a small spin per tuft) instead of sliding about — the whole crown moves with its branch, it does not wobble.
//
//   buildTufts(plan, { lod, shade, kind, atlas, per, size, leafiness }) → BufferGeometry | null
//       position = the tuft's centre; aCorner, aSize, aRot, aCell, aWind. A clump may name its own `kind` / `look`
//       (`single: true` = one tuft exactly r big: a conifer's spire); plan.fruit adds fruit you see in 3D.
//   tuftAtlas() → { texture, grid, slot(kind, look) → { col, row }, cell(kind, i) → {u0,v0,u1,v1}, kinds(), use(mat) }
//   configureTufts({ cell })   cell size in pixels before the first atlas (default 256; 128 on a phone saves memory)
//   configureTufts({ worker: true })   new kinds are painted in a worker (js/tuft-worker.js; Realm Kit #319): slot()
//                              still answers at once, the cells fill in a few frames later; atlas.pending counts the
//                              kinds still being painted (wait for 0 before baking a picture of a tree)
//   tuftMaterials(atlas, { cheap, wind }) → { color, depth }   (the depth one casts tuft-shaped shadows)
import * as THREE from 'three';
import { LEAVES } from './species.js';
import { paintKind } from './leafpaint.js';
import { gradedTexture } from './graded.js';             // T1: no black, lifted, colour padded into the transparent edges

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
function rngOf(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- the picture
// 8 columns = two kinds side by side, four looks each; rows are added as kinds are asked for (doubling the canvas)
const COLS = 8, LOOKS = 4;
let CELL = 256;
/** Every tuft kind a species may name in leaves.picture (data/leaves.json "tufts"). */
export const TUFT_KINDS = Object.freeze(Object.keys(LEAVES.tufts));
/** Pick the cell size before the first tree (phones: 128 halves the picture's memory four times over). */
export function configureTufts({ cell, worker } = {}) { if (!atlasCache && cell) CELL = clamp(Math.round(cell), 64, 512); if (worker != null) PAINT_IN_WORKER = !!worker; }
let PAINT_IN_WORKER = false, painter = null;
/** The worker painter (one worker, jobs in order); null where workers or OffscreenCanvas are missing. */
function workerPainter() {
  if (painter !== null) return painter || null;
  try {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') throw new Error('no worker canvas');
    const w = new Worker(new URL('./tuft-worker.js', import.meta.url), { type: 'module' });
    const jobs = new Map(); let next = 1;
    w.onmessage = e => { const j = jobs.get(e.data.id); if (!j) return; jobs.delete(e.data.id); if (e.data.error) j.no(new Error(e.data.error)); else j.ok(e.data.px); };
    w.onerror = e => { for (const j of jobs.values()) j.no(new Error(e.message || 'tuft worker')); jobs.clear(); painter = false; };
    painter = (spec, cell, looks, pad) => new Promise((ok, no) => { const id = next++; jobs.set(id, { ok, no }); w.postMessage({ id, spec, cell, looks, pad }); });
  } catch { painter = false; }
  return painter || null;
}
let atlasCache = null;
export function tuftAtlas() {
  if (atlasCache) return atlasCache;
  let rows = 2;
  let cv = document.createElement('canvas'); cv.width = COLS * CELL; cv.height = rows * CELL; cv.getContext('2d', { willReadFrequently: true });
  const slots = new Map(), users = new Set();
  const grid = { value: new THREE.Vector3(COLS, rows, 3 / CELL) };   // columns, rows, padding (in cells)
  // the painting stays on the canvas; the texture is its graded copy (js/graded.js; T1 2026-12-10)
  const GT = gradedTexture(cv, 'leaf', { pad: 8, cell: CELL });
  const A = { grid, canvas: cv, texture: GT.texture, pending: 0, get cellSize() { return CELL; } };
  function grow() {
    const nc = document.createElement('canvas'); nc.width = cv.width; nc.height = cv.height * 2; nc.getContext('2d', { willReadFrequently: true });
    nc.getContext('2d').drawImage(cv, 0, 0);
    cv = nc; rows *= 2; A.canvas = cv; grid.value.y = rows;
    const old = A.texture; A.texture = GT.resize(cv);
    for (const m of users) { if (m.map === old) m.map = A.texture; if (m.emissiveMap === old) m.emissiveMap = A.texture; }
    old.dispose();
  }
  A.slot = (kind, look = 0) => {
    if (!LEAVES.tufts[kind]) kind = 'leaf';
    let i = slots.get(kind);
    if (i == null) {
      i = slots.size;
      if (Math.floor(i / 2) >= rows) grow();
      slots.set(kind, i);
      const row = Math.floor(i / 2), c0 = (i % 2) * LOOKS, rect = [c0 * CELL, row * CELL, LOOKS * CELL, CELL];
      const paintHere = () => { const g = cv.getContext('2d'); for (let k = 0; k < LOOKS; k++) paintKind(g, (c0 + k) * CELL, row * CELL, CELL, LEAVES.tufts[kind], k); GT.update(rect); };
      const P = PAINT_IN_WORKER ? workerPainter() : null;
      if (P) {
        A.pending++;
        P(LEAVES.tufts[kind], CELL, LOOKS, 8).then(px => GT.put(rect, px)).catch(() => paintHere()).finally(() => { A.pending--; });
      } else paintHere();
    }
    return { col: (i % 2) * LOOKS + (((look % LOOKS) + LOOKS) % LOOKS), row: Math.floor(i / 2) };
  };
  /** The uv rectangle of a cell as the atlas is NOW (older callers; a tuft geometry stores the cell, not this) */
  A.cell = (kind, i) => {
    const s = A.slot(kind, i), pad = grid.value.z;
    return { u0: (s.col + pad) / COLS, u1: (s.col + 1 - pad) / COLS, v0: 1 - (s.row + 1 - pad) / rows, v1: 1 - (s.row + pad) / rows };
  };
  A.kinds = () => [...slots.keys()];
  /** a material showing this atlas: it gets the new picture when the atlas grows */
  A.use = m => { users.add(m); return m; };
  atlasCache = A;
  return A;
}

// ---------------------------------------------------------------- the geometry
/** Tufts per clump by detail level: near trees get more, but even the far set is a full, round crown. */
// (Medium 15 → 12 and Low 7 → 5, with tufts 6 % / 12 % bigger, on 2026-11-28 when crowns got their spreading skirts —
// so Medium and Low cost about what they did; High, the desktop level, got the extra leaves)
const PER_CLUMP = [26, 12, 5];
const GROW = [1, 1.06, 1.12];
/** How much a tuft's light normal follows the whole canopy (0 = only its own clump, round 4: 0.5). */
export const CANOPY_BEND = 0.5;

/** The spire look for a needle kind (data/leaves.json spire looks: generic, spruce, fir, cedar). */
const SPIRE_LOOK = { needle: 0, pine: 0, spruce: 1, fir: 2, cedar: 3, juniper: 3 };

/**
 * A conifer's skirts as tuft clumps: a ring round each skirt's rim (drooping a little) and a puff on the top one, so a
 * pine or spruce reads as soft stacked tiers of needles rather than flat paper cones.
 * Round 3: a fir / spruce ends in a POINT — puffs that shrink and overlap all the way up the leader, then a painted
 * spire on the tip (owner 2026-11-30: "there is a gap near the top that needs to be filled", and "flat tip").
 */
export function tierClumps(plan, lod = 0) {
  const out = [], ring = [12, 9, 6][clamp(lod, 0, 2)], CR = plan.canopy?.R || plan.S?.crownR || 4;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const v = plan.S?.vary ?? 0.3, rr = rngOf(plan.seed * 389 + 31);
  const tint = () => { const warm = rr() * 2 - 1, lit = rr() * 2 - 1; return [(1 + 0.16 * v * lit) * (1 + 0.25 * v * warm), (1 + 0.16 * v * lit), (1 + 0.16 * v * lit) * (1 - 0.25 * v * warm)]; };
  // S7: the tiers ride on the trunk where it leans (a wind-bent krummholz; a hair for the upright conifers)
  const C = plan.trunk?.ctrl;
  const off = y => {
    if (!C) return [0, 0];
    if (y <= C[0].y) return [C[0].x, C[0].z];
    for (let k = 1; k < C.length; k++) if (y <= C[k].y) { const t = (y - C[k - 1].y) / Math.max(1e-6, C[k].y - C[k - 1].y); return [C[k - 1].x + (C[k].x - C[k - 1].x) * t, C[k - 1].z + (C[k].z - C[k - 1].z) * t]; }
    return [C[C.length - 1].x, C[C.length - 1].z];
  };
  const ride = from => { for (let i = from; i < out.length; i++) { const [ox, oz] = off(out[i].c.y); out[i].c.x += ox; out[i].c.z += oz; } };
  if (plan.form === 'crown') {
    // a pine: soft cloud PADS round the top of the trunk (a few big irregular puffs per tier, a dome on top)
    const pr = rngOf(plan.seed * 613 + 17);
    plan.tiers.forEach((tr, i) => {
      const last = i === plan.tiers.length - 1, m = last ? 3 : Math.max(3, Math.round([5, 4, 3][clamp(lod, 0, 2)] * clamp(tr.R / CR + 0.25, 0.6, 1.2)));
      for (let k = 0; k < m; k++) {
        const a = tr.a + (k + 0.5 * pr()) / m * TAU, d = tr.R * lerp(0.42, 0.68, pr());
        out.push({ c: V3(Math.cos(a) * d, tr.y + tr.H * lerp(0.1, 0.32, pr()), Math.sin(a) * d), r: Math.max(tr.R * lerp(0.4, 0.5, pr()), CR * 0.2), ph: tr.ph, flat: 0.5, tk: tint() });
      }
      out.push({ c: V3(0, tr.y + tr.H * (last ? 0.48 : 0.38), 0), r: Math.max(tr.R * 0.5, CR * 0.24), ph: tr.ph, flat: last ? 0.75 : 0.5, tk: tint() });
    });
    ride(0);
    return out;
  }
  plan.tiers.forEach((tr, i) => {
    const m = Math.max(5, Math.round(ring * clamp(tr.R / 3, 0.6, 1.3))), inner = Math.max(3, Math.round(m / 2));
    const rimR = Math.max(tr.R * 0.3, CR * 0.2), midR = Math.max(tr.R * 0.34, CR * 0.22), coreR = Math.max(tr.R * 0.42, CR * 0.26);
    for (let k = 0; k < m; k++) {
      const a = tr.a + (k + 0.5 * (i % 2)) / m * TAU;
      out.push({ c: V3(Math.cos(a) * tr.R * 0.8, tr.y + tr.H * 0.04, Math.sin(a) * tr.R * 0.8), r: rimR, ph: tr.ph, flat: 0.55, tk: tint() });
    }
    for (let k = 0; k < inner; k++) {
      const a = tr.a + (k + 0.25) / inner * TAU;
      out.push({ c: V3(Math.cos(a) * tr.R * 0.4, tr.y + tr.H * 0.3, Math.sin(a) * tr.R * 0.4), r: midR, ph: tr.ph, flat: 0.6, tk: tint() });
    }
    out.push({ c: V3(0, tr.y + tr.H * 0.5, 0), r: coreR, ph: tr.ph, flat: 0.8, tk: tint() });
  });
  ride(0);
  // the point: from the top tier's middle to the tree's tip, overlapping puffs that shrink (no bare leader shows),
  // then a painted spire on the very top
  const last = plan.tiers[plan.tiers.length - 1];
  if (last) {
    const tip = plan.tip || V3(0, last.y + last.H * 1.3, 0);
    const y0 = last.y + last.H * 0.5, r0 = Math.max(last.R * 0.42, CR * 0.26), gap = tip.y - y0;
    const spireH = Math.max(CR * 0.42, gap * 0.5), puffTop = tip.y - spireH * 0.6;
    let y = y0, r = r0;
    for (let k = 0; k < 12 && y < puffTop; k++) {
      const f = clamp((y - y0) / Math.max(0.01, puffTop - y0), 0, 1);
      r = lerp(r0, CR * 0.15, f);
      y += r * 0.6;
      const o0 = off(y0), p = V3(o0[0] + (tip.x - o0[0]) * f, y, o0[1] + (tip.z - o0[1]) * f);
      out.push({ c: p, r, ph: last.ph, flat: 0.95, tk: tint() });
    }
    out.push({ c: V3(tip.x, tip.y - spireH * 0.45, tip.z), r: spireH * 0.6, ph: last.ph, single: true, kind: 'spire', look: SPIRE_LOOK[plan.S?.tuftKind] ?? 0, tk: tint() });
  }
  return out;
}

/**
 * The tufts for every leaf clump in a story-tree plan. A tuft is one quad whose 4 corners share its centre; the shader
 * spreads them by aCorner × aSize (in the tree's own units) facing the camera.
 * `shade(p, clump)` colours (the canopy light: darker inside and underneath), `kind` the tuft picture (data/leaves.json),
 * `leafiness` 0..1 keeps that share of the tufts (autumn thins a crown, winter leaves a few dead leaves or none).
 */
export function buildTufts(plan, { lod = 0, shade, kind = 'leaf', atlas, per = 1, size: sizeK = 1, leafiness = 1 } = {}) {
  if (!plan.clumps?.length && !plan.fruit?.length) return null;
  const rng = rngOf(plan.seed * 131 + 7 || 7), keep = rngOf(plan.seed * 977 + 3 || 5);
  const pos = [], nor = [], uv = [], col = [], wind = [], corner = [], size = [], rot = [], cellA = [], idx = [];
  const n = PER_CLUMP[clamp(lod, 0, 2)] * per;
  let maxSize = 0, top = 0, reach = 0;
  const cv = plan.canopy, bend = cv ? CANOPY_BEND : 0, canopyOut = p => (cv ? new THREE.Vector3((p.x - cv.c.x) / Math.max(0.5, cv.R), (p.y - cv.c.y) / Math.max(0.5, cv.H), (p.z - cv.c.z) / Math.max(0.5, cv.R)).normalize() : new THREE.Vector3());
  const slotOf = (k, look) => (atlas.slot ? atlas.slot(k, look) : { col: look % 4, row: Math.max(0, TUFT_KINDS.indexOf(k)) });   // a stand-in atlas (node tests): one row per kind
  const push = (p, nn, s, c, k, look, r0, w, ph) => {
    const sl = slotOf(k, look);
    maxSize = Math.max(maxSize, s); top = Math.max(top, p.y + s * 0.8); reach = Math.max(reach, Math.hypot(p.x, p.z) + s * 0.8);
    const base = pos.length / 3;
    for (const [cx, cy, u, v] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
      pos.push(p.x, p.y, p.z); nor.push(nn.x, nn.y, nn.z); uv.push(u, v); col.push(c[0], c[1], c[2]);
      wind.push(w, ph); corner.push(cx, cy); size.push(s); rot.push(r0); cellA.push(sl.col, sl.row);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  (plan.clumps || []).forEach((cl, ci) => {
    const k0 = cl.kind || kind;
    if (cl.single) {
      // one tuft exactly r big (a conifer's spire): upright, no spin
      const c = shade(cl.c, cl);
      push(cl.c, new THREE.Vector3(0, 1, 0), cl.r, c, k0, cl.look ?? 0, 0, 0.85, cl.ph ?? 0);
      return;
    }
    // a forked crown's small side masses: fewer tufts in the middle distance, none far away (the main masses carry the outline)
    if (cl.side && lod >= 2) return;
    const count = cl.few ?? Math.max(per < 1 ? 4 : lod >= 2 ? 5 : 6, Math.round(n * clamp(0.7 + cl.r / 6, 0.75, 1.25) * (cl.side && lod >= 1 ? 0.35 : 1)));
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count, y = 1 - 2 * t, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.39996 + ci * 1.3;
      const shell = k % 5 === 0 ? lerp(0.15, 0.4, rng()) : lerp(0.55, 0.82, rng());
      const d = new THREE.Vector3(Math.cos(a) * rr, y * (cl.flat ?? 0.86), Math.sin(a) * rr);
      const p = cl.c.clone().addScaledVector(d, cl.r * shell);
      // round 4: the normal leans out of the whole CANOPY as well as out of its clump, so the crown lights as one soft
      // volume (bright on the sunny side and top, darker underneath) instead of a pile of separately lit balls
      const nn = d.clone().multiplyScalar(1 - bend).addScaledVector(canopyOut(p), bend).add(new THREE.Vector3(0, 0.3, 0)).normalize();
      const s = cl.r * lerp(0.5, 0.66, rng()) * (cl.flat ? 1.15 : 1) * (shell < 0.5 ? 1.15 : 1) * sizeK * GROW[clamp(lod, 0, 2)];
      const c0 = shade(p, cl), deep = shell < 0.5 ? 0.8 : 1;   // round 4: 0.74 → 0.8 (deep tufts were near black once shadowed)
      const c = deep === 1 ? c0 : c0.map(x => x * deep);
      const look = cl.look ?? Math.floor(rng() * 4);
      const r0 = (LEAVES.tufts[k0]?.painter === 'needle') ? (rng() - 0.5) * 0.5 : rng() * TAU, w = clamp(0.45 + 0.5 * (p.clone().sub(cl.c).length() / cl.r), 0.45, 0.95), ph = cl.ph ?? rng();
      if (leafiness < 1 && keep() > leafiness) continue;   // autumn / winter: this tuft has fallen
      push(p, nn, s, c, k0, look, r0, w, ph);
    }
  });
  // fruit you can see in 3D: a small camera-facing picture of an apple / pear / orange hanging in the crown
  // (far away the painted fruit in the leaf picture is enough: half the 3D fruit in the middle distance, none far)
  for (const f of (plan.fruit || []).filter((_, i) => lod === 0 || (lod === 1 && i % 2 === 0))) push(f.p, f.n, f.r, [1, 1, 1], f.kind, f.look, 0, 0.75, f.ph);
  if (!idx.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aWind', new THREE.Float32BufferAttribute(wind, 2));
  geo.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  geo.setAttribute('aRot', new THREE.Float32BufferAttribute(rot, 1));
  geo.setAttribute('aCell', new THREE.Float32BufferAttribute(cellA, 2));
  geo.setIndex(idx);
  // the corners reach past the centres: grow the bounds so a tree at the screen's edge is not culled early
  geo.computeBoundingSphere(); geo.boundingSphere.radius += maxSize * 1.5;
  geo.computeBoundingBox(); geo.boundingBox.expandByScalar(maxSize * 1.5);
  geo.userData.top = top; geo.userData.reach = reach;
  return geo;
}

// ---------------------------------------------------------------- the shader
// project_vertex replaced: the tuft's centre goes through the instance + view as usual, then its corner is pushed out
// in view space (so it faces the camera), scaled by the instance's own scale. In the wind each tuft turns a little
// about its own middle (leaves rustling) — by its weight (aWind.x), the species' flutter (aSway.w) and the push at the
// tree's foot; a tuft's own phase (aWind.y) keeps neighbours out of step, but nothing slides, so a crown never wobbles.
const PROJECT = `
  vec4 mvPosition = vec4( transformed, 1.0 );
  float tuftScale = length( modelMatrix[0].xyz );
  mat4 tuftM = modelMatrix;
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
    tuftScale *= length( instanceMatrix[0].xyz );
    tuftM = modelMatrix * instanceMatrix;
  #endif
  mvPosition = modelViewMatrix * mvPosition;
  float tuftR = aRot;
  #ifdef TK_WIND
    {
      float tuftPush = owWindPush(tuftM[3].xz);
      float tuftT = uWindWave.z;
      tuftR += (sin(tuftT * (3.1 + aSway.w * 2.2) + aWind.y * 41.0) * 0.7 + sin(tuftT * 5.3 + aWind.y * 17.0) * 0.3)
             * aWind.x * aSway.w * (0.04 + tuftPush * 0.22);
    }
  #endif
  float tuftC = cos( tuftR ), tuftS = sin( tuftR );
  vec2 tuftCorner = vec2( tuftC * aCorner.x - tuftS * aCorner.y, tuftS * aCorner.x + tuftC * aCorner.y );
  mvPosition.xy += tuftCorner * aSize * tuftScale;
  gl_Position = projectionMatrix * mvPosition;`;
// the atlas cell: uv is the corner inside the cell, aCell which cell; uTuftGrid = (columns, rows, padding in cells)
const CELL_UV = `
  #ifdef USE_MAP
    vMapUv = vec2( ( aCell.x + uTuftGrid.z + uv.x * ( 1.0 - 2.0 * uTuftGrid.z ) ) / uTuftGrid.x,
                   1.0 - ( aCell.y + 1.0 - uTuftGrid.z - uv.y * ( 1.0 - 2.0 * uTuftGrid.z ) ) / uTuftGrid.y );
  #endif`;

// backlit leaves: looking toward the sun through a crown, the leaves glow with the sun's colour
const TRANSLUCENT = `
  #if NUM_DIR_LIGHTS > 0
  {
    float tBack = max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.0);
    outgoingLight += directionalLights[0].color * diffuseColor.rgb * pow(tBack, 6.0) * 0.42;
  }
  #endif
  #include <opaque_fragment>`;
// leaves right in front of the camera dissolve (owner 2026-11-26: low conifer skirts "block view of enemies")
export const NEAR_FADE_M = 7;
const NEAR_FADE = `
  if (vTuftDepth < ${NEAR_FADE_M.toFixed(1)}) {
    float tuftK = clamp((vTuftDepth - ${(NEAR_FADE_M / 3).toFixed(2)}) / ${(NEAR_FADE_M * 2 / 3).toFixed(2)}, 0.0, 1.0);
    float tuftN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (tuftN > tuftK) discard;
  }`;
// ---------------------------------------------------------------- shadows on the crown (round 4, 2026-11-30)
// Owner: "the shadows are a bit too strong … too many shadows even at the tops of the trees … the shadows seem to be
// flat images". Why: three.js looks a tuft's shadow up ONCE, at its centre (the corners are pushed out in view space
// AFTER the world position is taken), so a whole tuft is either lit or dark — a flat dark picture. And in the shadow
// pass the same tuft is drawn as a card facing the SUN through that very centre, so it (and every tuft of the outer
// layer around it) sits right on top of its own lookup point: tufts on the sunny top shadowed themselves, in blotches.
// Now the lookup point moves TOWARD THE SUN by about a tuft's size (TUFT_SUN_REACH × aSize): a tuft is in shadow only
// when leaves clearly further out stand between it and the sun — the sunny side of every clump is lit, its far side
// and the inside of the crown are not, like a soft ball. The sun's direction comes from the shadow matrix itself
// (its depth row), so it works for any sun without a new uniform.
/** How far toward the sun (× the tuft's own size) a tuft looks for its shadow. 0 = the old behaviour. */
export const TUFT_SUN_REACH = 1.1;
/** A leaf in shadow keeps this share of the sun (soft foliage self-shadow: dimmer, never black). Ground shadows are untouched. */
export const LEAF_SHADOW = 0.55;
/** Sunlight scattered through the crown (× the sun's light, more on the sunny side): leaves in shade keep their green. */
export const LEAF_FILL = 0.22;
const FILL = k => `
#if defined( RE_IndirectDiffuse ) && NUM_DIR_LIGHTS > 0
  irradiance += directionalLights[ 0 ].color * ${k.toFixed(3)} * ( 0.55 + 0.45 * dot( geometryNormal, directionalLights[ 0 ].direction ) );
#endif`;
const SUN_LOOKUP = `
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  {
    mat4 tkS = directionalShadowMatrix[ 0 ];
    vec3 tkAway = vec3( tkS[0][2], tkS[1][2], tkS[2][2] );   // the way the shadow depth grows = away from the sun
    worldPosition.xyz -= normalize( tkAway + vec3( 0.0, 1e-6, 0.0 ) ) * aSize * tuftScale * ${TUFT_SUN_REACH.toFixed(2)};
  }
  #endif`;
/**
 * The lights chunk with the sun's shadow on a leaf softened to LEAF_SHADOW (the shadow light term 1 → 1 - k·shadow),
 * plus LEAF_FILL: some of the sun's light reaching every leaf (scattered through the crown), so shade is green, not black.
 * Pure string work on three.js's own chunk, so tests can check it without a browser.
 */
export function softLeafLights(chunk = THREE.ShaderChunk.lights_fragment_begin, k = LEAF_SHADOW, fill = LEAF_FILL) {
  const a = 'directionalLightShadow.shadowIntensity,';
  if (!chunk.includes(a)) return chunk;   // a three.js whose chunk changed: keep its own (full) shadows
  return chunk.split(a).join(`directionalLightShadow.shadowIntensity * ${k.toFixed(3)},`) + FILL(fill);
}
/** Make a leaf material (tufts, leaf cards) take soft shadows on itself. Adds to onBeforeCompile; the key grows. */
export function softLeafShadow(material, k = LEAF_SHADOW) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, r) => {
    if (prev) prev(shader, r);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', softLeafLights(undefined, k));
  };
  const k0 = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => (k0 ? k0() : '') + '|tk-soft' + k;
  return material;
}

function tuftShader(material, key, atlas) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, r) => {
    if (prev) prev(shader, r);
    shader.uniforms.uTuftGrid = atlas.grid;
    const see = !material.isMeshDepthMaterial;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCorner; attribute float aSize; attribute float aRot; attribute vec2 aCell; uniform vec3 uTuftGrid;' + (see ? '\nvarying float vTuftDepth;' : ''))
      .replace('#include <uv_vertex>', '#include <uv_vertex>' + CELL_UV)
      .replace('#include <project_vertex>', PROJECT + (see ? '\n  vTuftDepth = -mvPosition.z;' : ''))
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>' + (see ? SUN_LOOKUP : ''));
    if (see) shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTuftDepth;')
      .replace('#include <alphatest_fragment>', NEAR_FADE + '\n#include <alphatest_fragment>')
      .replace('#include <opaque_fragment>', TRANSLUCENT);
  };
  const k0 = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => key + (k0 ? k0() : '');
  return material;
}

/** The tufts' colour material and the depth material that makes their shadows. `wind(material)` adds the sway. */
export function tuftMaterials(atlas, { cheap = false, wind = m => m } = {}) {
  const common = { map: atlas.texture, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true };
  const color = cheap
    ? new THREE.MeshLambertMaterial({ ...common, emissive: '#1a2610', emissiveMap: atlas.texture, emissiveIntensity: 0.45 })
    : new THREE.MeshStandardMaterial({ ...common, roughness: 0.9, emissive: '#1a2610', emissiveMap: atlas.texture, emissiveIntensity: 0.5 });
  wind(color, 0.45);
  tuftShader(color, cheap ? 'ow-tuft-lambert' : 'ow-tuft-std', atlas);
  softLeafShadow(color);
  color.userData.kind = 'leaf';                  // material kind tag (pixel-art pass ink)
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas.texture, alphaTest: 0.42, side: THREE.DoubleSide });
  wind(depth, 0.45);
  tuftShader(depth, 'ow-tuft-depth', atlas);
  atlas.use?.(color); atlas.use?.(depth);
  return { color, depth };
}
