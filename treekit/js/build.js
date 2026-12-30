// Tree Kit — the tree builder (moved here from Oathwild's js/client/render/story-trees.js on 2026-11-26 so there is ONE
// copy: Oathwild imports this file by path, like housekit and proctown). History: Thousandvale's storybook big-leaf
// trees (2026-10-20, owner: "big interesting leaves", "more cartoony and mythical rather than realistic"), copied into
// Oathwild 2026-11-24 with fluffy leaf tufts (js/tufts.js), built from PARTS in data/species.json (2026-11-26), and in
// round 3 (2026-11-30, owner, with a picture of a painted fantasy forest: "this is how trees should look … Fantasy") given forked trunks,
// pointed conifers, palms with a crown shaft, tree ferns with a shaggy trunk, bushes, bamboo, fruit you see in 3D,
// states (sapling … ancient, bare, dead, stump, fallen, log) and seasons.
//
// HOW A TREE IS BUILT: every tree is first PLANNED from its seed — trunk path, roots, limbs, and round leaf CLUMPS
// (centre + radius) — and the plan is the same at every detail level. Each level only decides how many pieces draw it:
//   level 0  a fluted, twisting trunk with a root flare; thick limbs into each clump; each clump a ball of big tufts
//   level 1  the same clumps with fewer tufts, six-sided trunk
//   level 2  the same clumps, fewest tufts, a five-sided trunk
// so the silhouette, the colours and the size of a leaf are the same at 10 m and at 400 m (lessons rule 74).
//
// WHY A TREE IS ~1-2 THOUSAND TRIANGLES, NOT 17 THOUSAND: a tree is a tube (8 sides × ~12 rings ≈ 200 triangles), a
// few limbs (5 sides × 4 rings ≈ 40 each) and leaf tufts — each tuft is ONE square (2 triangles) that the graphics card
// turns to face the camera, so a clump of 26 tufts is 52 triangles. The page's corner counter is the whole scene: the
// tree, the same tree again for its shadow, the 1.8 m person (~15,700) and the ground.
//
// Output: { bark, foliage, tufts } BufferGeometries with position, normal, uv, color, aWind (local sway weight, phase)
// and aSway (the tree's height, how far its top bends in a gale, sway speed, leaf flutter — read by js/wind.js), Y up,
// origin on the ground. Foliage cards (fronds, willow curtains, accents) sample the card atlas (js/cards.js) when the
// caller passes tufts, else highdef-3d's leaf atlas (the old path).
//
//   buildStoryTree(id, { seed, lod, tufts, cards, species, state, season })
//       -> { bark, foliage, tufts, height, scaleHeight, radius, trunkRadius, plan, tris, barkPicture, foliageAtlas }
//       `species` (optional) draws that parts object instead of SPECIES[id] (the page's live edits)
//       `state` js/states.js STATES (default 'mature'), `season` 'spring' | 'summer' | 'autumn' | 'winter'
//       scaleHeight: the height to scale by so a stump / log / sapling stays in proportion with its grown tree
//   storyPlan(id, seed, species?, state?)   the level-free plan (pure; tests read it)
//   trunkRadiusAt(plan, y)          the drawn trunk's mean radius at height y (own units) — the collider measure
//   hasStoryTree(id)
import * as THREE from 'three';
import { buildTree, cellRect, makeRng } from '../../highdef-3d/js/kit/trees.js';
import { SPECIES, DATA, rowOf, forget } from './species.js';
import { buildTufts, tierClumps } from './tufts.js';
import { cardAtlas, CARD_CELLS_ONLY } from './cards.js';
import { stateSpecies, seasonLeaves, DEADWOOD } from './states.js';

const STORY_LOD = DATA.detail;

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (rng, a, b) => a + (b - a) * rng();
/** The opaque middle of the round-leaf picture (atlas row 2, col 3): a puff samples a small patch of it so it is solid. */
const CORE_CELL = cellRect(3, 2);
/** The kit's bark picture is a dark pine bark; storybook trunks are lighter and warmer (on top of each row's `bark`). */
const BARK_GAIN = 1.4;
/** Roughly each bark picture's own colour — a stump's cut face is painted in vertex colour over it. */
const BARK_BASE = { pine: [0.24, 0.17, 0.12], oak: [0.27, 0.23, 0.19], birch: [0.72, 0.7, 0.66], dead: [0.38, 0.36, 0.33] };
let coreCell = CORE_CELL;
const coreUV = (u, v) => [lerp(coreCell.u0, coreCell.u1, 0.5 + u * 0.16), lerp(coreCell.v0, coreCell.v1, 0.55 + v * 0.16)];

export const hasStoryTree = name => Object.prototype.hasOwnProperty.call(SPECIES, name);

/** `?trees=kit` in the page address draws the old kit trees instead (before/after comparisons; tests/D/trees.spec.js). */
const KIT_TREES = typeof location !== 'undefined' && /[?&]trees=kit\b/.test(location.search || '');

/** The storybook tree when there is one, else the kit tree — the one call every Thousandvale tree goes through. */
export function buildSceneryTree(name, opts = {}) {
  if (KIT_TREES && !name.startsWith('story_')) return buildTree(name, opts);
  return hasStoryTree(name) ? buildStoryTree(name, opts) : buildTree(name, opts);
}

// ---------------------------------------------------------------------------------------------------------------------
// The buffer (the kit's five attributes, in its order)
// ---------------------------------------------------------------------------------------------------------------------
class Buf {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.col = []; this.wind = []; this.idx = []; this.maxR2 = 0; this.maxY = 0; }
  v(p, n, u, v, c, w, ph) {
    const i = this.pos.length / 3;
    this.pos.push(p.x, p.y, p.z); this.nrm.push(n.x, n.y, n.z); this.uv.push(u, v); this.col.push(c[0], c[1], c[2]);
    this.wind.push(clamp(w, 0, 1), ((ph % 1) + 1) % 1);
    const r2 = p.x * p.x + p.z * p.z; if (r2 > this.maxR2) this.maxR2 = r2; if (p.y > this.maxY) this.maxY = p.y;
    return i;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  get tris() { return this.idx.length / 3; }
  geometry(sway) {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aWind', new THREE.Float32BufferAttribute(this.wind, 2));
    if (sway) addSway(g, sway);
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/** The whole tree's wind numbers on every vertex (js/wind.js reads them): height, gale bend, sway speed, flutter. */
export function addSway(g, sway) {
  const n = g.getAttribute('position').count, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set(sway, i * 4);
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(a, 4));
  return g;
}
/** How far a tree's top travels in a full gale, as a share of its height: whippy (stiffness 0) 14 %, stiff (1) 2.5 %. */
export const galeBend = stiffness => lerp(0.14, 0.025, clamp(stiffness, 0, 1));

// ---------------------------------------------------------------------------------------------------------------------
// The plan (level-free)
// ---------------------------------------------------------------------------------------------------------------------
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** A smooth path through control points (Catmull-Rom), `n` points. */
function pathThrough(ctrl, n) {
  const c = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
  return c.getPoints(n - 1);
}
/** Unit vector at azimuth a. */
const az = a => V(Math.cos(a), 0, Math.sin(a));

/** A trunk path from just under the ground to `top`, with a lean and an S-bend; radius rB -> rT with a root flare. */
function trunkPlan(rng, S, top, o = {}) {
  const leanA = rng() * TAU, lean = (S.lean ?? o.lean ?? 0.05) * top, bendA = rng() * TAU, bend = (S.bend ?? o.bend ?? 0.035) * top;
  const ctrl = [];
  for (let k = 0; k <= 4; k++) {
    const t = k / 4;
    const p = az(leanA).multiplyScalar(lean * t * t).add(az(bendA).multiplyScalar(bend * Math.sin(t * Math.PI)));
    p.y = lerp(-0.4, top, t);
    ctrl.push(p);
  }
  return { ctrl, rB: S.rB, rT: S.rT, flare: S.flare, twist: S.twist, ridge: S.ridge, phase: rng() };
}

/** Radius of a trunk at fraction t of its length. */
function trunkR(T, t) {
  const base = lerp(T.rB, T.rT, Math.pow(t, 0.75));
  const f = t < 0.16 ? T.flare * Math.pow(1 - t / 0.16, 2) : 0;
  return base * (1 + f);
}

/** Clumps for a round crown: one on top, `n` round it, all inside an ellipsoid of crownR x crownR*squash. */
function roundClumps(rng, S, cy, R) {
  const out = [];
  const sq = S.squash;
  out.push({ c: V(rand(rng, -0.1, 0.1) * R, cy + R * sq * 0.42, rand(rng, -0.1, 0.1) * R), r: R * 0.6 * S.clumpK });
  const a0 = rng() * TAU;
  for (let k = 0; k < S.clumps; k++) {
    const a = a0 + (k / S.clumps) * TAU + rand(rng, -0.3, 0.3);
    const d = R * rand(rng, 0.5, 0.62), y = cy + R * sq * rand(rng, -0.22, 0.2);
    out.push({ c: az(a).multiplyScalar(d).setY(y), r: R * rand(rng, 0.44, 0.54) * S.clumpK });
  }
  return out;
}

/**
 * A FORKED crown (round 3, branches.forks): the trunk splits at the crown into `forks` thick main limbs that rise and
 * spread; each carries a big clump at its end and one or two smaller ones beside it, with thinner side limbs into those.
 * The crown is the sum of its limbs' masses — lumpy, wide, with dark gaps and the limbs showing under it, like a
 * painted fantasy oak — instead of one ball on a stick. Own random numbers: forks 0 changes nothing else.
 */
function forkedCrown(plan, S, R, cy, seed) {
  const rr = makeRng(seed * 211 + 5), n = S.forks, T = plan.trunk;
  const out = [], limbs = [];
  out.push({ c: V(rand(rr, -0.12, 0.12) * R, cy + R * S.squash * 0.45, rand(rr, -0.12, 0.12) * R), r: R * 0.42 * S.clumpK });
  const a0 = rr() * TAU;
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * TAU + rand(rr, -0.35, 0.35);
    // each fork leaves from the trunk's SIDE (not its axis), as thick as the trunk can share out, and rises at least
    // ~30° (owner 2026-11-30: a baobab's limbs looked stuck on top; a sapling's forks bent out near-flat)
    const t0 = rand(rr, 0.9, 1), from = trunkPointAt(T, t0).add(az(a).multiplyScalar(trunkR(T, t0) * 0.45));
    const reach = R * rand(rr, 0.6, 0.8) * (n <= 2 ? 0.8 : 1), y = Math.max(cy + R * S.squash * rand(rr, -0.25, 0.2), from.y + reach * 0.55);
    const end = az(a).multiplyScalar(reach).setY(y);
    const mid = from.clone().lerp(end, 0.45).add(V(0, (end.y - from.y) * (0.2 + S.branchRise) + R * 0.05, 0));
    const r0 = trunkR(T, t0) * clamp(1.6 / Math.sqrt(n), 0.62, 0.85), r1 = r0 * 0.42;
    limbs.push({ pts: [from, mid, end], r0, r1, fork: true });
    out.push({ c: end.clone().add(V(0, R * 0.08, 0)), r: R * rand(rr, 0.36, 0.44) * S.clumpK, limb: limbs.length - 1 });
    // one or two side masses off each main limb: a short thin limb from the limb's middle, outward and up
    const sides = rr() < 0.55 ? 2 : 1;
    for (let j = 0; j < sides; j++) {
      const b = a + (j ? 1 : -1) * rand(rr, 0.45, 0.85), at = mid.clone().lerp(end, rand(rr, 0.35, 0.6));
      const out2 = R * rand(rr, 0.28, 0.4), c = at.clone().add(az(b).multiplyScalar(out2)).add(V(0, Math.max(R * S.squash * rand(rr, -0.05, 0.22), out2 * 0.5), 0));
      limbs.push({ pts: [at, at.clone().lerp(c, 0.5).add(V(0, R * 0.06, 0)), c], r0: r1 * 0.9, r1: r1 * 0.35 });
      out.push({ c, r: R * rand(rr, 0.26, 0.33) * S.clumpK, limb: limbs.length - 1, side: true });
    }
  }
  return { clumps: out, limbs };
}

/**
 * A spreading crown's lower skirt (crown.spread 0..1): a ring of smaller clumps lower and further out than the main ring,
 * so an oak is a broad dome with drooping edges, not a ball on a stick — and the limbs that reach them show under the
 * crown. Own random numbers (spread 0 changes nothing else).
 */
function skirtClumps(rng, S, cy, R) {
  const sp = S.spread || 0, out = [];
  if (sp <= 0) return out;
  const n = Math.max(3, Math.round(S.clumps * (0.5 + 0.4 * sp))), a0 = rng() * TAU;
  for (let k = 0; k < n; k++) {
    const a = a0 + ((k + 0.5) / n) * TAU + rand(rng, -0.35, 0.35);
    const d = R * lerp(0.55, 0.92, sp) * rand(rng, 0.88, 1.08), y = cy - R * S.squash * lerp(0.18, 0.5, sp) * rand(rng, 0.8, 1.15);
    out.push({ c: az(a).multiplyScalar(d).setY(y), r: R * rand(rng, 0.34, 0.44) * S.clumpK, skirt: true });
  }
  return out;
}

/** Each clump's own shade of the leaf colour (leaves.vary 0..1): lighter / darker, warmer / cooler — a crown is never one flat green. */
function clumpTints(plan, seed) {
  const v = plan.S.vary ?? 0.3, rr = makeRng(seed * 389 + 29);
  for (const cl of plan.clumps) {
    const warm = rr() * 2 - 1, lit = rr() * 2 - 1;
    cl.tk = [(1 + 0.16 * v * lit) * (1 + 0.32 * v * warm), (1 + 0.16 * v * lit) * (1 - 0.08 * v * warm), (1 + 0.16 * v * lit) * (1 - 0.3 * v * warm)];
  }
}

/** The species parts a plan reads: the state reshapes them (js/states.js), cached per (parts, state). */
const STATE_CACHE = new WeakMap();
function partsFor(sp, state) {
  if (!state || state === 'mature' || DEADWOOD.includes(state) || state === 'bare') return sp;
  let m = STATE_CACHE.get(sp); if (!m) STATE_CACHE.set(sp, (m = new Map()));
  if (!m.has(state)) m.set(state, stateSpecies(sp, state));
  return m.get(state);
}

/** The plan of one tree: everything every detail level draws, from the seed alone. */
export function storyPlan(name, seed = 1, species = null, state = 'mature') {
  const sp0 = species || SPECIES[name];
  if (!sp0) throw new Error(`treekit: no tree "${name}"`);
  const sp = partsFor(sp0, state);
  const S = rowOf(sp);
  const rng = makeRng(seed);
  const h = S.h * rand(rng, 0.94, 1.06);
  const plan = { name, seed, form: S.form, h, S, sp, state, limbs: [], clumps: [], tiers: [], fronds: [], strands: [], accents: [], stubs: [], roots: [], fruit: [], culms: [], trunkStubs: [] };
  if (S.form === 'round' || S.form === 'weep') {
    const trunkTop = h * S.trunkH, R = S.crownR;
    // a forked crown sits higher above the split, so the limbs show between the leaf masses (the fantasy-oak look)
    const cy = trunkTop + R * S.squash * (S.forks ? 1.05 : 0.75);
    plan.trunk = trunkPlan(rng, S, trunkTop + R * (S.forks ? 0.02 : 0.15), { lean: 0.04, bend: 0.05 });
    if (S.forks > 0) {
      // the forked crown has its own random numbers; the old ball crown's draws are still taken so roots etc. match
      roundClumps(rng, S, cy, R);
      const f = forkedCrown(plan, S, R, cy, seed);
      plan.clumps = f.clumps; plan.limbs.push(...f.limbs); plan.forked = true;
    } else plan.clumps = roundClumps(rng, S, cy, R);
    plan.skirt = skirtClumps(makeRng(seed * 53 + 11), S, cy, R);
    plan.canopy = { c: V(0, cy, 0), R, H: R * S.squash };
    if (S.form === 'weep') {
      const a0 = rng() * TAU;
      for (let k = 0; k < S.strands; k++) {
        const a = a0 + (k / S.strands) * TAU + rand(rng, -0.12, 0.12), d = R * rand(rng, 0.72, 1.02);
        plan.strands.push({ top: az(a).multiplyScalar(d).setY(cy + R * S.squash * rand(rng, -0.1, 0.25)), len: rand(rng, 0.45, 0.72) * cy * (S.strandK ?? 1), w: R * 0.34, a, ph: rng() });
      }
    }
  } else if (S.form === 'bush') {
    // a bush: several stems from the ground fanning out into a low dome of overlapping clumps (no trunk to speak of)
    // the dome is as tall as the bush (size.height) times crown.squash, as wide as crown.radius
    const R = S.crownR, sq = (S.squash ?? 0.75) * (h / (R * 1.1)), n = S.stems ?? 4, rr = makeRng(seed * 31 + 7);
    plan.trunk = trunkPlan(rng, S, R * sq * 0.5, { lean: 0.02, bend: 0.02 });
    plan.clumps.push({ c: V(0, R * sq * 0.95, 0), r: R * 0.55 * S.clumpK });
    const m = Math.max(3, S.clumps), a0 = rr() * TAU;
    for (let k = 0; k < m; k++) {
      const a = a0 + (k / m) * TAU + rand(rr, -0.3, 0.3), low = k % 2 === 1;
      const c = az(a).multiplyScalar(R * (low ? rand(rr, 0.62, 0.78) : rand(rr, 0.35, 0.5))).setY(R * sq * (low ? rand(rr, 0.3, 0.45) : rand(rr, 0.62, 0.8)));
      plan.clumps.push({ c, r: R * (low ? rand(rr, 0.34, 0.42) : rand(rr, 0.42, 0.5)) * S.clumpK });
    }
    for (let k = 0; k < n; k++) {
      const cl = plan.clumps[1 + (k % m)], a = Math.atan2(cl.c.z, cl.c.x);
      const from = az(a).multiplyScalar(S.rB * 0.6).setY(-0.05);
      plan.limbs.push({ pts: [from, from.clone().lerp(cl.c, 0.5).add(V(0, R * 0.12, 0)), cl.c.clone().lerp(V(0, cl.c.y, 0), 0.25)], r0: S.rB, r1: S.rB * 0.35 });
    }
    plan.canopy = { c: V(0, R * sq * 0.6, 0), R, H: R * sq * 0.6 };
    plan.noTrunk = true;
  } else if (S.form === 'bamboo') {
    // a clump of canes: segmented green culms leaning out a little, leaves in the upper half of each
    const n = S.culms ?? 9, rr = makeRng(seed * 59 + 3), R = S.crownR;
    for (let k = 0; k < n; k++) {
      const a = rr() * TAU, d = Math.sqrt(rr()) * S.rB * 5, base = az(a).multiplyScalar(d).setY(-0.2);
      const hh = h * rand(rr, 0.7, 1.05), lean = az(a + rand(rr, -0.4, 0.4)).multiplyScalar(hh * rand(rr, 0.12, 0.28));
      const ctrl = [base, base.clone().add(lean.clone().multiplyScalar(0.15)).setY(hh * 0.35), base.clone().add(lean.clone().multiplyScalar(0.55)).setY(hh * 0.72), base.clone().add(lean).setY(hh)];
      plan.culms.push({ ctrl, r: S.rB * rand(rr, 0.75, 1.1) });
      const top = ctrl[3];
      for (let j = 0; j < 4; j++) {
        const t = lerp(0.42, 1, j / 3), p = new THREE.CatmullRomCurve3(ctrl).getPoint(t);
        plan.clumps.push({ c: p.clone().add(az(rr() * TAU).multiplyScalar(R * 0.2)), r: R * rand(rr, 0.14, 0.22) * S.clumpK, flat: 0.7 });
      }
      void top;
    }
    plan.trunk = trunkPlan(rng, S, h, { lean: 0.02, bend: 0.02 }); plan.noTrunk = true;   // not drawn; a stump or log of bamboo is one cane
    plan.canopy = { c: V(0, h * 0.75, 0), R: R * 1.5, H: h * 0.3 };
  } else if (S.form === 'tall') {
    const trunkTop = h * 0.9, R = S.crownR, y0 = h * S.trunkH, y1 = h - R * 0.55;
    plan.trunk = trunkPlan(rng, S, trunkTop, { lean: 0.03, bend: 0.03 });
    const n = S.clumps;
    for (let k = 0; k < n; k++) {
      const t = n === 1 ? 0.5 : k / (n - 1), w = Math.sin(lerp(0.35, 0.92, t) * Math.PI);
      const a = rng() * TAU, d = R * 0.32 * w * (k === n - 1 ? 0.2 : 1);
      plan.clumps.push({ c: az(a).multiplyScalar(d).setY(lerp(y0 + R * 0.5, y1, t)), r: R * lerp(0.5, 0.82, w) * (k === n - 1 ? 0.8 : 1) * S.clumpK });
    }
    for (let k = 0; k < 2; k++) { const a = rng() * TAU; plan.clumps.push({ c: az(a).multiplyScalar(R * 0.62).setY(lerp(y0, y1, 0.3 + 0.25 * k)), r: R * 0.48 * S.clumpK }); }
    plan.canopy = { c: V(0, (y0 + h) / 2, 0), R, H: (h - y0) / 2 };
  } else if (S.form === 'tiers' || S.form === 'crown') {
    // a pine's trunk ends inside its top pad; a fir / spruce runs right up to its point (round 3: the point is the
    // tree's height, and the tufts climb all the way up it — tufts.js tierClumps)
    const topT = (S.tiers - 1) / S.tiers;
    const trunkTop = S.form === 'crown' ? lerp(h * S.trunkH, h * 0.86, topT) + S.crownR * lerp(1, 0.55, topT) * 0.62 * 0.5 : h * 0.93;
    plan.trunk = trunkPlan(rng, S, trunkTop, { lean: 0.015, bend: 0.012 });
    const n = S.tiers, yb = S.form === 'crown' ? h * S.trunkH : h * S.trunkH + 0.6;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const y = lerp(yb, h * (S.form === 'crown' ? 0.86 : 0.8), Math.pow(t, S.form === 'crown' ? 1 : 0.92));
      const R = S.form === 'crown' ? S.crownR * lerp(1, 0.55, t) * rand(rng, 0.92, 1.05) : S.crownR * Math.pow(1 - t * 0.86, 0.95) * rand(rng, 0.94, 1.04);
      const tierH = S.form === 'crown' ? R * 0.62 : (h - yb) / n * 1.55;
      plan.tiers.push({ y, R, H: tierH, a: rng() * TAU, ph: rng() });
    }
    plan.canopy = { c: V(0, (yb + h) / 2, 0), R: S.crownR, H: (h - yb) / 2 };
    if (S.form === 'tiers') plan.tip = trunkPointAt(plan.trunk, 1).add(V(0, h * 0.06, 0));   // the trunk ends inside the spire
  } else if (S.form === 'snag') {
    plan.trunk = trunkPlan(rng, S, h, { lean: 0.07, bend: 0.06 });
    for (let k = 0; k < S.limbs; k++) {
      const t = lerp(S.tall ? 0.35 : 0.45, 0.9, (k + rng() * 0.5) / S.limbs), a = rng() * TAU;
      plan.stubs.push({ t, a, len: h * rand(rng, 0.18, 0.3) * (S.tall ? 0.8 : 1), rise: rand(rng, 0.2, 0.9), kink: rand(rng, -0.6, 0.6) });
    }
  } else if (S.form === 'palm' || S.form === 'fern') {
    plan.trunk = trunkPlan(rng, S, h, { lean: S.form === 'palm' ? 0.16 : 0.06, bend: S.form === 'palm' ? 0.06 : 0.02 });
    plan.trunk.segmented = S.form === 'palm';
    const top = trunkPointAt(plan.trunk, 1);
    const a0 = rng() * TAU, fern = S.form === 'fern';
    for (let k = 0; k < S.fronds; k++) {
      const a = a0 + (k / S.fronds) * TAU + rand(rng, -0.2, 0.2);
      // a tree fern's crown is a shuttlecock: alternate fronds rise steeply then arch (round 3, owner: "tree fern look terrible")
      const upper = fern && k % 2 === 0;
      plan.fronds.push({ base: top.clone(), a, len: S.frondLen * rand(rng, 0.85, 1.12) * (upper ? 0.92 : 1), lift: upper ? rand(rng, 0.85, 1.25) : rand(rng, 0.25, 0.6), droop: upper ? rand(rng, 0.45, 0.7) : rand(rng, 0.55, 0.9), ph: rng(), col: k % 4, look: S.frondLook });
    }
    // young fronds standing up in the middle (a palm's spear, a fern's fiddleheads) — the crown is not a flat lid
    const rs = makeRng(seed * 97 + 41);
    for (let k = 0; k < (S.spears ?? (fern ? 3 : 2)); k++) {
      const a = rs() * TAU;
      plan.fronds.push({ base: top.clone(), a, len: S.frondLen * rand(rs, 0.4, 0.6), lift: rand(rs, 2.2, 3.4), droop: 0.05, ph: rs(), col: 0, look: S.frondLook, spear: true });
    }
    // old fronds hanging dead down the trunk (a fan palm's skirt)
    for (let k = 0; k < (S.deadFronds ?? 0); k++) {
      const a = rs() * TAU;
      plan.fronds.push({ base: top.clone().add(V(0, -S.frondLen * 0.1, 0)), a, len: S.frondLen * rand(rs, 0.5, 0.65), lift: rand(rs, -5, -3.2), droop: 0.02, ph: rs(), col: 0, look: 3, dead: true });
    }
    // a tree fern's shaggy trunk: the stubs of old fronds all the way up, pointing out and down
    if (S.stubs) {
      const rt = makeRng(seed * 131 + 17);
      for (let k = 0; k < S.stubs; k++) {
        const t = lerp(0.5, 0.98, Math.sqrt((k + rt() * 0.6) / S.stubs));   // thickest near the crown, like old frond bases
        plan.trunkStubs.push({ t, a: k * 2.39996 + rt() * 0.5, len: S.rB * rand(rt, 0.5, 0.95), down: rand(rt, 0.6, 1.3) });
      }
    }
    plan.canopy = { c: top.clone(), R: S.frondLen, H: S.frondLen * 0.5 };
  }
  // limbs: from the trunk's top half into each clump (round / weep); tall trees get short ones from the trunk
  if (plan.clumps.length && plan.trunk && !plan.forked && S.form !== 'bush') {
    const L = S.form === 'tall' ? plan.clumps.length - 1 : Math.min(S.limbs, plan.clumps.length - 1);
    const order = plan.clumps.slice(1).map((c, i) => [c, i]).sort((x, y) => y[0].r - x[0].r).slice(0, L);
    for (const [cl] of order) {
      const t0 = S.form === 'tall' ? clamp((cl.c.y - plan.trunk.ctrl[0].y) / (plan.trunk.ctrl[4].y - plan.trunk.ctrl[0].y), 0.3, 0.9) - 0.08 : rand(rng, S.branchFrom, Math.max(S.branchFrom, S.branchTo));
      const from = trunkPointAt(plan.trunk, t0), to = cl.c.clone().lerp(V(0, cl.c.y, 0), 0.25);
      const mid = from.clone().lerp(to, 0.5).add(V(0, (to.y - from.y) * S.branchRise + 0.3, 0));
      plan.limbs.push({ pts: [from, mid, to], r0: trunkR(plan.trunk, t0) * S.branchR0, r1: trunkR(plan.trunk, t0) * S.branchR1 });
      cl.limb = plan.limbs.length - 1;
    }
  }
  // a spreading crown's skirt: each lower clump gets a limb from the trunk below the crown, arching out to it
  if (plan.skirt?.length && plan.trunk) {
    const rr = makeRng(seed * 71 + 3);
    for (const cl of plan.skirt) {
      const t0 = rand(rr, Math.max(0.45, S.branchFrom - 0.3), Math.max(0.5, S.branchFrom - 0.08));
      const from = trunkPointAt(plan.trunk, t0), to = cl.c.clone().lerp(V(0, cl.c.y, 0), 0.3);
      const mid = from.clone().lerp(to, 0.55).add(V(0, (to.y - from.y) * (S.branchRise + 0.35) + 0.2, 0));
      plan.limbs.push({ pts: [from, mid, to], r0: trunkR(plan.trunk, t0) * S.branchR0 * 0.78, r1: trunkR(plan.trunk, t0) * S.branchR1 * 0.8 });
      cl.limb = plan.limbs.length - 1;
    }
    plan.clumps.push(...plan.skirt);
  }
  // the mythical touch: small bright cards on the canopy's outside
  if (S.accent && plan.clumps.length) {
    for (let k = 0; k < S.accent.n; k++) {
      const cl = plan.clumps[k % plan.clumps.length], d = sphereDir(k, S.accent.n, rng() * TAU);
      if (d.y < -0.2) d.y = -d.y;
      plan.accents.push({ p: cl.c.clone().addScaledVector(d, cl.r * 0.92), n: d, s: cl.r * rand(rng, 0.26, 0.36) * (S.accent.kind === 'glow' ? 0.4 : 1), ph: rng() });
    }
  }
  plan.leafCells = plan.clumps.map(() => { const c = Math.floor(rng() * 4) % 4; return cellRect(S.leafRow === 2 ? 3 : c, S.leafRow ?? 0); });
  for (const cl of plan.clumps) cl.ph = rng(), cl.roll = rng() * TAU;
  clumpTints(plan, seed);
  // roots: buttresses that leave the trunk a little above the ground and dive into it (their own random numbers)
  const RT = S.roots;
  if (RT && RT.count > 0 && plan.trunk) {
    const rr = makeRng(seed * 977 + 13), a0 = rr() * TAU;
    for (let k = 0; k < RT.count; k++) {
      const a = a0 + (k / RT.count) * TAU + rand(rr, -0.35, 0.35) / Math.max(1, RT.count / 3);
      plan.roots.push({ a, reach: S.rB * RT.reach * rand(rr, 0.8, 1.15), r: S.rB * RT.thickness * rand(rr, 0.8, 1.1), rise: S.rB * RT.rise * rand(rr, 0.75, 1.2), ph: rr() });
    }
  }
  // fruit you see in 3D (fruit.count): hanging on the lower, outer side of the clumps (their own random numbers)
  if (S.fruit && plan.clumps.length) {
    const rf = makeRng(seed * 307 + 19), F = S.fruit;
    for (let k = 0; k < F.n; k++) {
      const cl = plan.clumps[(k * 7 + 3) % plan.clumps.length], a = rf() * TAU, y = rand(rf, -0.75, 0.25);
      const d = V(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
      plan.fruit.push({ p: cl.c.clone().addScaledVector(d, cl.r * rand(rf, 0.78, 0.95)), n: d, r: F.size * rand(rf, 0.85, 1.15), kind: F.kind, look: F.look, ph: cl.ph ?? rf() });
    }
  }
  return plan;
}

/** The drawn trunk's mean radius at height y (own units): the collider measure (tools/measure.mjs, tests/measure). */
export function trunkRadiusAt(plan, y) {
  const T = plan.trunk; if (!T) return 0;
  const y0 = T.ctrl[0].y, y1 = T.ctrl[T.ctrl.length - 1].y;
  return trunkR(T, clamp((y - y0) / (y1 - y0), 0, 1));
}

/** A point on the trunk at fraction t (0 ground .. 1 top). */
function trunkPointAt(T, t) {
  const c = new THREE.CatmullRomCurve3(T.ctrl, false, 'centripetal');
  return c.getPoint(clamp(t, 0, 1));
}

/** n directions spread evenly over a sphere (a Fibonacci spiral), turned by `turn`. */
function sphereDir(i, n, turn = 0) {
  const y = 1 - ((i + 0.5) / n) * 2, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + turn;
  return V(Math.cos(a) * r, y, Math.sin(a) * r);
}

// ---------------------------------------------------------------------------------------------------------------------
// Drawing a plan at one detail level
// ---------------------------------------------------------------------------------------------------------------------
const MOSS = [0.55, 0.85, 0.32];
/**
 * The deepest a trunk's flutes may cut: every corner of a ring stays between 0.4× and 1.6× the round trunk. The flutes
 * swell toward the foot and the ancient age deepens them again; past this an 8-sided ring folds into a thin-armed star
 * (part of the Elder grove root bug — see buryFoot). The grown trees sit at or just under it already.
 */
export const RIDGE_MAX = 0.6;
/** Sweep a ring along a path. pts: [{ p, r, wind, ao }]. Ridges (fluting) turn up the tube by `twist` turns. */
function tube(buf, pts, o) {
  const sides = o.sides, tint = o.tint, lobes = Math.max(2, Math.floor(sides / 2));
  const ridgeK = clamp((sides - 3) / 5, 0, 1);
  let nrm = null, arc = o.arc0 || 0;   // arc0: drawTrunk's buried plug keeps the bark above the ground in place
  const rings = [];
  const circ = TAU * Math.max(pts[0].r, 0.05);
  for (let i = 0; i < pts.length; i++) {
    const q = pts[i], prev = pts[Math.max(0, i - 1)].p, next = pts[Math.min(pts.length - 1, i + 1)].p;
    const t = next.clone().sub(prev); if (t.lengthSq() < 1e-10) t.set(0, 1, 0); t.normalize();
    if (!nrm) { nrm = Math.abs(t.y) < 0.9 ? V(0, 1, 0).cross(t).normalize() : V(1, 0, 0).cross(t).normalize(); }
    else { nrm.addScaledVector(t, -nrm.dot(t)); if (nrm.lengthSq() < 1e-6) nrm = V(1, 0, 0).cross(t); nrm.normalize(); }
    const b = t.clone().cross(nrm);
    if (i > 0) arc += q.p.distanceTo(pts[i - 1].p);
    const f = i / (pts.length - 1);
    const ring = [];
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * TAU;
      const out = nrm.clone().multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
      const rf = q.ridgeF ?? f;   // a ring can borrow another ring's flutes (drawTrunk: the part under the ground)
      const ridge = o.ridge ? 1 + Math.min(RIDGE_MAX, o.ridge * ridgeK * (1 + 1.6 * Math.max(0, 1 - rf / 0.2))) * Math.cos(lobes * a + o.twist * TAU * rf) : 1;
      const seg = o.segmented && sides > 3 ? 1 + 0.12 * Math.cos(arc * (o.segK ?? 2.6)) : 1;
      const jag = q.jag ? 1 + q.jag * Math.sin(a * 5 + q.jagPh) : 1;
      const p = q.p.clone().addScaledVector(out, q.r * ridge * seg * jag);
      if (q.lift) p.y += q.lift * (0.5 + 0.5 * Math.sin(a * 3 + (q.jagPh || 0)));
      const ao = (q.ao ?? 1) * (0.9 + 0.1 * Math.cos(lobes * a + o.twist * TAU * f));
      let c = [tint[0] * ao, tint[1] * ao, tint[2] * ao];
      if (o.moss && out.y > 0.2) { const m = clamp((out.y - 0.2) * 1.6, 0, 1) * o.moss; c = [lerp(c[0], MOSS[0] * o.mossK, m), lerp(c[1], MOSS[1] * o.mossK, m), lerp(c[2], MOSS[2] * o.mossK, m)]; }
      ring.push(buf.v(p, out, (s / sides) * 2, (arc / circ), c, q.wind ?? 0, o.phase ?? 0));
    }
    rings.push(ring);
  }
  for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < sides; s++) buf.quad(rings[i][s], rings[i][s + 1], rings[i + 1][s + 1], rings[i + 1][s]);
  if (o.cap) {
    const q = pts[pts.length - 1], last = rings[rings.length - 1];
    const c = buf.v(q.p, UP, 0.5, 0.5, tint.map(x => x * 0.8), q.wind ?? 0, o.phase ?? 0);
    for (let s = 0; s < sides; s++) buf.tri(last[s], last[s + 1], c);
  }
  return rings;
}

/**
 * One leaf card: a rows x cols grid, centred on `c` (or based there: anchor 'base'), bowed across its width. Colour and
 * normal come from `shade(p)` / `normal(p, flat)` so a whole clump lights as one ball.
 */
function card(buf, o) {
  const rows = o.rows, cols = o.cols ?? (rows > 2 ? 3 : 2), up = o.up.clone().normalize(), facing = o.facing.clone().normalize();
  const side = up.clone().cross(facing); if (side.lengthSq() < 1e-8) side.set(1, 0, 0); side.normalize();
  const grid = [];
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1), row = [];
    const along = (o.anchor === 'base' ? t : t - 0.5) * o.h;
    for (let j = 0; j < cols; j++) {
      const s = cols === 1 ? 0 : (j / (cols - 1)) * 2 - 1;
      const p = o.c.clone().addScaledVector(up, along).addScaledVector(side, s * o.w * 0.5)
        .addScaledVector(facing, (o.bow ?? 0.18) * (1 - s * s) * o.w * 0.5);
      if (o.sag) p.y -= o.sag * o.h * t * t;
      if (o.curl) p.addScaledVector(facing, o.curl * o.h * t * t);
      const flat = facing.clone().addScaledVector(side, -0.5 * s * (o.bow ?? 0.18)).normalize();
      const n = o.normal ? o.normal(p, flat) : flat;
      const u = lerp(o.cell.u0, o.cell.u1, (s + 1) / 2), v = lerp(o.cell.v0, o.cell.v1, t);
      const w = o.wind ? o.wind(p, t) : 0.7;
      row.push(buf.v(p, n, u, v, o.shade(p), w, o.ph ?? 0));
    }
    grid.push(row);
  }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) buf.quad(grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]);
}

/** A card frame: `up` as close to world up as `facing` allows, rolled by `roll`. */
function frame(facing, roll) {
  const f = facing.clone().normalize();
  let up = UP.clone().addScaledVector(f, -UP.dot(f));
  if (up.lengthSq() < 1e-6) up = V(1, 0, 0); up.normalize();
  if (roll) up.applyAxisAngle(f, roll);
  return { facing: f, up };
}

const ICO = (() => { const g = new THREE.IcosahedronGeometry(1, 0); const p = g.getAttribute('position'); const out = []; for (let i = 0; i < p.count; i++) out.push(V(p.getX(i), p.getY(i), p.getZ(i))); g.dispose(); return out; })();
const OCTA = (() => { const g = new THREE.OctahedronGeometry(1, 0); const p = g.getAttribute('position'); const out = []; for (let i = 0; i < p.count; i++) out.push(V(p.getX(i), p.getY(i), p.getZ(i))); g.dispose(); return out; })();

/** The solid middle of a clump: a lumpy low-poly ball (non-indexed soup of `shape`), smooth ball normals. */
function puff(buf, c, r, shape, o) {
  for (let i = 0; i < shape.length; i += 3) {
    const ids = [];
    for (let k = 0; k < 3; k++) {
      const d = shape[i + k];
      const lump = 1 + 0.12 * Math.sin(d.x * 7.1 + d.z * 5.3 + o.seed);
      const p = c.clone().add(V(d.x * r * lump, d.y * r * o.sq * lump, d.z * r * lump));
      const n = V(d.x, d.y * 0.8 + 0.25, d.z).normalize();
      const [u, v] = coreUV(d.x, d.y);
      ids.push(buf.v(p, n, u, v, o.shade(p), o.wind, o.ph));
    }
    buf.tri(ids[0], ids[1], ids[2]);
  }
}

const ONE = [1, 1, 1];
/** Light on a canopy: darker inside and underneath, lighter on the upper rim (a multiplier on the leaf picture). */
function canopyShade(S, canopy, tint) {
  return (p, clump) => {
    const up = clamp((p.y - canopy.c.y) / Math.max(1, canopy.H), -1, 1);
    const out = clamp(Math.hypot(p.x, p.z) / Math.max(1, canopy.R), 0, 1.2);
    let k = 0.72 + 0.3 * up + 0.18 * out;
    if (clump) { const d = p.clone().sub(clump.c); k += 0.18 * clamp(d.length() / clump.r - 0.55, -0.6, 0.6) + 0.1 * clamp(d.y / clump.r, -1, 1); }
    k = clamp(k, 0.5, 1.22);
    const tk = clump?.tk || ONE;
    return [tint[0] * k * tk[0], tint[1] * k * tk[1], tint[2] * k * tk[2]];
  };
}

const barkTint = S => S.bark.map(x => x * BARK_GAIN);

/**
 * The foot goes STRAIGHT DOWN into the ground (owner 2026-11-30, Elder grove on an iPhone: "This big tree has a very
 * large outstretching triangle in the roots at the bottom"). A trunk starts 0.4 under the ground, where the root flare
 * and the flutes are at their widest; on an ancient giant that buried ring was a 4-pointed star 5 trunk-widths across,
 * only half a metre below the first ring above the ground and twisted against it, so the faces between them lay almost
 * flat — and wherever the ground falls away from the tree (a slope: the Biome Kit plants on hills) that buried skirt
 * showed as long thin dark wedges far past the roots. Now the last buried ring moves up to where the old surface met
 * the ground (same width and flutes there, so the foot a tree shows above the grass is unchanged) and the rings below
 * copy it, the deepest one a trunk-width further down, so the buried part is a straight plug that stays hidden on a
 * slope. Returns the bark-picture shift that keeps the bark above the ground where it was. Trunks and stumps.
 */
function buryFoot(pts, rB) {
  const g = pts.findIndex(q => q.p.y >= 0);
  if (g < 1) return 0;
  const along = () => { let d = 0; for (let i = 1; i <= g; i++) d += pts[i].p.distanceTo(pts[i - 1].p); return d; };
  const before = along();
  const n = pts.length - 1, lo = pts[g - 1], hi = pts[g];
  const s = clamp((0 - lo.p.y) / Math.max(1e-6, hi.p.y - lo.p.y), 0, 1);
  const ground = { p: lo.p.clone().lerp(hi.p, s), r: lerp(lo.r, hi.r, s), ridgeF: lerp(g - 1, g, s) / n };
  ground.p.y = Math.min(ground.p.y, -0.02);   // a hair under the grass, never level with it
  const deep = -(0.4 + rB);
  for (let i = 0; i < g; i++) {
    pts[i].r = ground.r; pts[i].ridgeF = ground.ridgeF;
    pts[i].p = ground.p.clone();
    if (i < g - 1 || g === 1) pts[i].p.y = g === 1 ? deep : lerp(deep, ground.p.y, i / (g - 1));
  }
  return before - along();
}

function drawTrunk(bark, plan, L, rng) {
  const T = plan.trunk, S = plan.S, n = Math.max(2, L.rings + (L.sides > 3 && plan.form === 'snag' ? 1 : 0));
  const bandT = S.bands && L.sides > 3 ? [0.16, 0.29, 0.43, 0.55, 0.68, 0.8] : [];
  const ts = [];
  for (let i = 0; i < n; i++) ts.push(i / (n - 1));
  if (L.sides > 3) ts.push(...(L.sides > 6 ? [0.035, 0.08] : [0.06]));
  for (const c of bandT) ts.push(c - 0.035, c - 0.012, c + 0.012, c + 0.035);
  ts.sort((a, b) => a - b);
  const dark = t => bandT.some(c => Math.abs(t - c) < 0.02);
  const pts = ts.map(t => ({ p: trunkPointAt(T, t), r: L.sides === 3 ? trunkR(T, t) * 1.12 : trunkR(T, t), wind: 0.25 * t * t, ao: lerp(0.55, 1, Math.min(1, t * 3)) * (dark(t) ? 0.38 : 1) }));
  const arc0 = buryFoot(pts, S.rB);
  if (plan.form === 'snag' || plan.state === 'dead') pts[pts.length - 1].r *= 0.6;
  tube(bark, pts, { sides: L.sides, tint: barkTint(S), ridge: L.sides > 3 ? S.ridge : 0, twist: S.twist, phase: T.phase, arc0, cap: plan.form !== 'snag' && plan.state !== 'dead' && L.sides > 3, segmented: T.segmented, segK: plan.form === 'palm' ? 2.6 : 2.6 });
  return pts;
}

/** A tree fern's shaggy trunk: the stubs of old fronds, short tapering cones pointing out and a little down. */
function drawTrunkStubs(bark, plan, L) {
  if (!plan.trunkStubs.length || L.sides <= 3) return;
  const take = L.sides > 6 ? plan.trunkStubs : plan.trunkStubs.filter((_, i) => i % 2 === 0);
  const tint = barkTint(plan.S).map(x => x * 0.85);
  for (const st of take) {
    const from = trunkPointAt(plan.trunk, st.t), r0 = trunkR(plan.trunk, st.t);
    const dir = az(st.a).setY(-st.down).normalize();
    const a = from.clone().addScaledVector(az(st.a), r0 * 0.7), b = a.clone().addScaledVector(dir, st.len);
    tube(bark, [{ p: a, r: r0 * 0.34, wind: 0.25 * st.t * st.t, ao: 0.7 }, { p: b, r: r0 * 0.12, wind: 0.25 * st.t * st.t, ao: 1 }], { sides: 3, tint, ridge: 0, twist: 0, phase: plan.trunk.phase });
  }
}

function drawLimbs(bark, plan, L) {
  for (const lb of L.limbSides || plan.forked || plan.S.form === 'bush' ? plan.limbs : []) {
    if (!L.limbSides && !lb.fork && plan.S.form !== 'bush') continue;   // far level: only the main forks (the silhouette)
    const sides = Math.max(3, !lb.fork && L.limbSides <= 4 ? 3 : L.limbSides || 3);   // thin side limbs: three sides past the near level
    const path = pathThrough(lb.pts, sides > 4 ? 5 : 3);
    const pts = path.map((p, i) => ({ p, r: lerp(lb.r0, lb.r1, i / (path.length - 1)), wind: lerp(0.22, 0.4, i / (path.length - 1)), ao: lerp(0.75, 0.95, i / (path.length - 1)) }));
    tube(bark, pts, { sides: lb.fork ? Math.max(sides, Math.min(L.sides, 6)) : sides, tint: barkTint(plan.S), ridge: lb.fork && L.sides > 5 ? plan.S.ridge * 0.6 : 0, twist: plan.S.twist * 0.3, phase: plan.trunk?.phase ?? 0 });
  }
  for (const st of plan.stubs.slice(0, L.limbSides ? 99 : 3)) {
    const from = trunkPointAt(plan.trunk, st.t), dir = az(st.a).setY(st.rise).normalize();
    const elbow = from.clone().addScaledVector(dir, st.len * 0.55);
    const dir2 = az(st.a + st.kink).setY(st.rise + 1.1).normalize();
    const tip = elbow.clone().addScaledVector(dir2, st.len * 0.5);
    const r0 = trunkR(plan.trunk, st.t) * 0.62;
    const pts = [{ p: from, r: r0, wind: 0.2, ao: 0.8 }, { p: elbow, r: r0 * 0.6, wind: 0.28, ao: 0.9 }, { p: tip, r: r0 * 0.12, wind: 0.35, ao: 1 }];
    tube(bark, L.limbSides ? pts : [pts[0], { ...pts[2], r: r0 * 0.3 }],
      { sides: Math.max(3, L.limbSides), tint: barkTint(plan.S), ridge: 0, twist: 0, phase: plan.trunk.phase });
  }
}

/**
 * A bare crown (winter, the 'bare' and 'dead' states): every clump becomes a spray of twigs, so a leafless oak is a
 * net of branches against the sky, not a pole with a few sticks. Conifers that lost their needles get level spokes
 * per tier. The plan is unchanged, so the bare tree has exactly the shape of its leafy one.
 */
function drawTwigs(bark, plan, L, lod) {
  if (lod === 2) return;
  const T = plan.trunk, tint = barkTint(plan.S), rr = makeRng(plan.seed * 613 + 1);
  const twigs = lod === 0 ? 5 : 3;
  if (plan.tiers.length) {
    for (const tr of plan.tiers) {
      const m = lod === 0 ? 7 : 5, tt = clamp((tr.y - T.ctrl[0].y) / (T.ctrl[4].y - T.ctrl[0].y), 0, 1);
      const from = trunkPointAt(T, tt), r0 = trunkR(T, tt) * 0.3;
      for (let k = 0; k < m; k++) {
        const a = tr.a + (k / m) * TAU, end = from.clone().add(az(a).multiplyScalar(tr.R * 0.85)).add(V(0, -tr.R * 0.18, 0));
        tube(bark, [{ p: from, r: r0, wind: 0.3, ao: 0.8 }, { p: from.clone().lerp(end, 0.5).add(V(0, tr.R * 0.04, 0)), r: r0 * 0.5, wind: 0.36, ao: 0.9 }, { p: end, r: r0 * 0.12, wind: 0.42, ao: 1 }], { sides: 3, tint, ridge: 0, twist: 0, phase: tr.ph });
      }
    }
    return;
  }
  for (const cl of plan.clumps) {
    const lb = cl.limb != null ? plan.limbs[cl.limb] : null;
    const from = lb ? lb.pts[2].clone() : trunkPointAt(T, 0.94);
    const r0 = lb ? Math.max(lb.r1, 0.02) : trunkR(T, 0.94) * 0.4;
    // into the clump's middle, then twigs out to its surface (upper half and sides)
    tube(bark, [{ p: from, r: r0, wind: 0.35, ao: 0.85 }, { p: from.clone().lerp(cl.c, 0.5).add(V(0, cl.r * 0.1, 0)), r: r0 * 0.7, wind: 0.4, ao: 0.9 }, { p: cl.c.clone(), r: r0 * 0.5, wind: 0.45, ao: 0.95 }], { sides: 3, tint, ridge: 0, twist: 0, phase: cl.ph ?? 0 });
    for (let k = 0; k < twigs; k++) {
      const a = rr() * TAU, y = rand(rr, -0.15, 0.85), d = V(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
      const end = cl.c.clone().addScaledVector(d, cl.r * rand(rr, 0.75, 1.05)), mid = cl.c.clone().lerp(end, 0.5).add(V(0, cl.r * 0.12, 0));
      tube(bark, [{ p: cl.c.clone(), r: r0 * 0.45, wind: 0.5, ao: 0.95 }, { p: mid, r: r0 * 0.25, wind: 0.6, ao: 1 }, { p: end, r: r0 * 0.06, wind: 0.75, ao: 1 }], { sides: 3, tint, ridge: 0, twist: 0, phase: cl.ph ?? 0 });
    }
  }
}

/** Roots: thick at the trunk, thinning as they dive into the ground a few trunk-widths out. */
function drawRoots(bark, plan, L) {
  if (!plan.roots.length) return;
  const sides = L.sides > 6 ? 5 : 3, tint = barkTint(plan.S);
  const rB = plan.S.rB;
  for (const rt of plan.roots) {
    const d = az(rt.a);
    const ctrl = [
      d.clone().multiplyScalar(rB * 0.35).setY(rt.rise),
      d.clone().multiplyScalar(rB * 0.95 + (rt.reach - rB) * 0.3).setY(rt.rise * 0.42),
      d.clone().multiplyScalar(rB + (rt.reach - rB) * 0.72).setY(0.02),
      // the tip dives a fifth of the root's reach under the ground (was a flat 0.3): on a slope falling away from the
      // tree the root still ends IN the hill instead of hanging over it as a long dark wedge (Elder grove, 2026-11-30)
      d.clone().multiplyScalar(rt.reach).setY(-(0.3 + rt.reach * 0.2)),
    ];
    const path = pathThrough(ctrl, L.sides > 6 ? 6 : 4);
    const pts = path.map((p, i) => { const f = i / (path.length - 1); return { p, r: lerp(rt.r, rt.r * 0.22, f), wind: 0, ao: lerp(0.62, 0.8, f) }; });
    tube(bark, pts, { sides, tint, ridge: 0, twist: 0, phase: plan.trunk.phase });
  }
}

/** A bush's stems and a bamboo clump's canes. */
function drawCulms(bark, plan, L) {
  for (const cu of plan.culms) {
    const path = pathThrough(cu.ctrl, L.sides > 6 ? 9 : L.sides > 5 ? 6 : 4);
    const pts = path.map((p, i) => { const f = i / (path.length - 1); return { p, r: cu.r * lerp(1, 0.6, f), wind: 0.5 * f * f, ao: lerp(0.7, 1, f) }; });
    tube(bark, pts, { sides: Math.max(3, L.sides - 2), tint: barkTint(plan.S), ridge: 0, twist: 0, phase: 0, segmented: true, segK: 6 / Math.max(0.05, cu.r * 10) });
  }
}

function drawClumps(leaf, plan, L, lod) {
  const S = plan.S, shade = canopyShade(S, plan.canopy, S.leaf);
  const list = lod === 2 ? plan.clumps.slice().sort((a, b) => b.r - a.r).slice(0, plan.strands.length ? 3 : 4) : plan.clumps;
  list.forEach(cl => {
    const cell = plan.leafCells[plan.clumps.indexOf(cl)];
    const ball = (p, flat) => p.clone().sub(cl.c).addScaledVector(UP, cl.r * 0.35).normalize().lerp(flat, 0.2).normalize();
    const wind = p => clamp(0.4 + 0.5 * p.clone().sub(cl.c).length() / cl.r, 0.4, 0.95);
    const sh = lod === 2 ? (p => shade(p, cl).map(x => x * 0.9)) : (p => shade(p, cl));
    if (lod === 2) {
      for (let k = 0; k < 2; k++) {
        const f = az(cl.roll + k * Math.PI / 2);
        card(leaf, { c: cl.c.clone(), up: UP, facing: f, w: cl.r * 2.25, h: cl.r * 2.05, rows: 2, cols: 2, cell, bow: 0, shade: sh, normal: (p) => p.clone().sub(cl.c).setY(0).normalize().addScaledVector(UP, 0.9).normalize(), wind: () => 0.5, ph: cl.ph });
      }
      return;
    }
    if (L.core) puff(leaf, cl.c, cl.r * (lod === 0 ? 0.66 : 0.72), lod === 0 ? ICO : OCTA, { sq: 0.86, seed: cl.ph * 10, shade: sh, wind: 0.5, ph: cl.ph });
    const n = L.cards, off = lod === 0 ? 0.5 : 0.4, size = lod === 0 ? 1.6 : 1.9;
    for (let k = 0; k < n; k++) {
      const d = sphereDir(k, n + 1, cl.roll);
      const fr = frame(d.clone().addScaledVector(UP, 0.25), cl.roll * 3 + k * 1.7);
      card(leaf, { c: cl.c.clone().addScaledVector(d, cl.r * off), up: fr.up, facing: fr.facing, w: cl.r * size, h: cl.r * size, rows: L.cardRows, cell, bow: 0.22, shade: sh, normal: ball, wind, ph: cl.ph });
    }
  });
}

function drawAccents(leaf, plan, L, cards) {
  const a = plan.S.accent; if (!a || !L.accent) return;
  const cell = cards ? cards.cell('spot', a.kind === 'blossom' ? 2 : a.kind === 'petal' ? 3 : 0) : cellRect(3, 2), n = Math.round(plan.accents.length * L.accent);
  for (let k = 0; k < n; k++) {
    const ac = plan.accents[k], fr = frame(ac.n, ac.ph * TAU);
    card(leaf, { c: ac.p, up: fr.up, facing: fr.facing, w: ac.s, h: ac.s, rows: 2, cols: 2, cell, bow: 0, shade: () => cards ? a.color.map(x => x * 0.55) : a.color, normal: () => ac.n, wind: () => 0.8, ph: ac.ph });
  }
}

/**
 * A willow's curtain as TUFT chains (round 3, owner: "Willow has some grids of tiny leaves on it" — the flat strand cards
 * read as ladders from the side): each strand is a few tall, overlapping leaf tufts hanging from the crown's rim, so it
 * reads as a soft curtain from every side. Fewer strands far away.
 */
function strandClumps(plan, lod) {
  const n = Math.min(plan.strands.length, [14, 9, 6][lod]), step = plan.strands.length / Math.max(1, n), out = [];
  for (let k = 0; k < n; k++) {
    const s = plan.strands[Math.floor(k * step)], out1 = az(s.a);
    for (const t of [0.22, 0.55, 0.86]) {
      out.push({ c: s.top.clone().add(V(0, -s.len * t, 0)).addScaledVector(out1, s.w * 0.25 * t), r: s.w * 0.62 * (1 - 0.3 * t), flat: 1.7, few: [4, 3, 2][lod], ph: s.ph, tk: [1, 1, 1] });
    }
  }
  return out;
}

function drawStrands(leaf, plan, L, lod, cards, look) {
  if (!plan.strands.length) return;
  const S = plan.S, shade = canopyShade(S, plan.canopy, S.leaf), cell = cards ? cards.cell('strand', look) : cellRect(0, 2);
  const n = lod === 2 ? 4 : Math.round(plan.strands.length * L.strandsK);
  const step = plan.strands.length / Math.max(1, n);
  for (let k = 0; k < n; k++) {
    const s = plan.strands[Math.floor(k * step)];
    const facing = az(s.a), down = V(0, -1, 0);
    card(leaf, { c: s.top, up: down, facing, w: s.w * (lod === 2 ? 2.4 : lod === 1 ? 1.4 : 1), h: s.len, rows: lod === 0 ? 4 : 2, cols: 2, cell, anchor: 'base', bow: 0, curl: 0.12,
      shade: p => { const c = shade(p); const k2 = clamp(0.7 + (p.y - s.top.y + s.len) / s.len * 0.4, 0.6, 1.1); return [c[0] * k2, c[1] * k2, c[2] * k2]; },
      normal: () => facing.clone().addScaledVector(UP, 0.4).normalize(), wind: (p, t) => 0.5 + 0.5 * t, ph: s.ph });
  }
}

function drawTiers(leaf, plan, L, lod, { cones = false } = {}) {
  const S = plan.S, base0 = canopyShade(S, plan.canopy, S.leaf);
  const shade = cones ? (p => base0(p).map(x => x * 0.62)) : base0;
  const sides = lod === 0 ? 8 : lod === 1 ? 6 : 3;
  const spokes = cones ? 0 : lod === 0 ? 8 : lod === 1 ? 5 : 0;
  const tiers = lod === 2 && plan.tiers.length > 5 ? plan.tiers.slice(0, 5).map((t, i, a) => (i === a.length - 1 ? { ...t, H: plan.tiers[plan.tiers.length - 1].y + plan.tiers[plan.tiers.length - 1].H - t.y } : t)) : plan.tiers;
  for (const [i, tr] of tiers.entries()) {
    if (cones) continue;
    const apexY = tr.y + tr.H, base = [], baseY = tr.y;
    const wind = 0.35 + 0.4 * (i / tiers.length);
    const apex = leaf.v(V(0, apexY, 0), UP, ...coreUV(0, 0.9), shade(V(0, apexY, 0)).map(x => x * 1.05), wind, tr.ph);
    for (let s = 0; s <= sides; s++) {
      const a = tr.a + (s / sides) * TAU, wav = sides > 3 ? 1 + 0.1 * Math.cos(s * 2.0) : 1.1;
      const p = az(a).multiplyScalar(tr.R * wav).setY(baseY - (sides > 3 ? 0.12 * tr.R * (s % 2) : 0));
      const n = az(a).multiplyScalar(0.8).setY(0.6).normalize();
      base.push(leaf.v(p, n, ...coreUV(Math.cos(a), Math.sin(a)), shade(p).map(x => x * 0.82), wind + 0.2, tr.ph));
    }
    for (let s = 0; s < sides; s++) leaf.tri(base[s], base[s + 1], apex);
    if (lod < 2) {
      const mid = leaf.v(V(0, baseY + tr.H * 0.22, 0), V(0, -1, 0), ...coreUV(0, 0), S.leaf.map(x => x * 0.3), wind, tr.ph);
      for (let s = 0; s < sides; s++) leaf.tri(base[s + 1], base[s], mid);
    }
    for (let k = 0; k < spokes; k++) {
      const a = tr.a + ((k + 0.5) / spokes) * TAU, out = az(a);
      const dir = out.clone().setY(-0.32).normalize();
      const facing = UP.clone().addScaledVector(dir, -dir.y).normalize();
      card(leaf, { c: V(0, baseY + tr.H * 0.35, 0).addScaledVector(out, tr.R * 0.2), up: dir, facing, w: tr.R * 0.95, h: tr.R * 1.05, rows: L.cardRows, cell: cellRect(k % 3, 1), anchor: 'base', bow: 0.2,
        shade: p => shade(p).map(x => x * 1.05), normal: (p, flat) => out.clone().setY(0.7).normalize().lerp(flat, 0.2).normalize(), wind: (p, t) => wind + 0.35 * t, ph: tr.ph });
    }
  }
}

function drawFronds(leaf, plan, L, lod, cards, leafy = 1) {
  const S = plan.S, shade = canopyShade(S, plan.canopy, S.leaf);
  const main = plan.fronds.filter(f => !f.spear && !f.dead), extra = plan.fronds.filter(f => f.spear || f.dead);
  const n = Math.max(1, Math.round((lod === 2 ? Math.min(5, main.length) : lod === 1 ? Math.ceil(main.length * 0.75) : main.length) * leafy));
  const step = main.length / n;
  const list = [];
  for (let k = 0; k < n; k++) list.push(main[Math.floor(k * step)]);
  if (lod < 2) list.push(...extra.filter(f => leafy > 0.5 || f.dead));
  list.forEach((f, k) => {
    const out = az(f.a), dir = out.clone().setY(f.lift).normalize();
    const flatUp = UP.clone().addScaledVector(dir, -dir.y);
    if (flatUp.lengthSq() < 1e-6) flatUp.copy(out); flatUp.normalize();
    const across = dir.clone().cross(flatUp).normalize();
    const roll = (k % 2 ? 1 : -1) * 0.5, facing = flatUp.clone().multiplyScalar(Math.cos(roll)).addScaledVector(across, Math.sin(roll)).normalize();
    const look = f.look ?? (plan.form === 'palm' ? 0 : 1);
    const cell = cards ? cards.cell('frond', look) : cellRect(plan.form === 'palm' ? 0 : (f.col % 2 ? 3 : 0), 3);
    const fan = look === 2;
    const w = f.len * (f.dead ? 0.36 : fan ? 1.0 : plan.form === 'palm' ? 0.78 : 0.62) * (lod === 2 ? 1.2 : 1);   // a dead frond hangs folded, narrow
    const shadeF = f.dead ? (() => [0.95, 0.9, 0.85]) : (p => shade(p));
    card(leaf, { c: f.base, up: dir, facing: fan ? UP.clone().lerp(facing, 0.6).normalize() : facing, w, h: f.len * (fan ? 1.15 : 1), rows: lod === 0 ? 5 : lod === 1 ? 3 : 2, cols: lod === 0 ? 3 : 2, cell, anchor: 'base', bow: fan ? 0.35 : 0.25, sag: f.droop,
      shade: shadeF, normal: (p, flat) => flat.clone().lerp(UP, 0.45).normalize(), wind: (p, t) => (f.dead ? 0.3 : 0.45) + 0.5 * t, ph: f.ph });
  });
  if (lod < 2 && plan.form === 'palm' && plan.fronds.length) puff(leaf, plan.fronds[0].base.clone().add(V(0, -0.15, 0)), S.rB * 1.4, OCTA, { sq: 0.8, seed: 3, shade: () => [0.45, 0.33, 0.2], wind: 0.3, ph: 0 });
}

// ---------------------------------------------------------------------------------------------------------------------
// Deadwood: stumps, fallen trees, logs (round 3). Bark only; the cut face is drawn in vertex colour.
// ---------------------------------------------------------------------------------------------------------------------
/** The cut face of a stump or log: concentric rings from the bark to the pith, in vertex colour over the bark picture. */
/** The positions of one tube ring (tube() returns rings of vertex indices into the buffer). */
const ringPoints = (buf, ring) => ring.map(i => V(buf.pos[i * 3], buf.pos[i * 3 + 1], buf.pos[i * 3 + 2]));

/** The rings of a cut face: how far out each lies (share of the radius) and its colour, painted over the bark picture. */
export const CUT_RADII = [1, 0.9, 0.72, 0.55, 0.38, 0.2];
export function cutWood(S) {
  const base = BARK_BASE[S.barkPic] || BARK_BASE.pine, wood = c => c.map((x, i) => x / base[i] / BARK_GAIN * 0.85);
  const sap = wood([0.82, 0.66, 0.44]), heart = wood([0.66, 0.46, 0.28]), ring = wood([0.56, 0.38, 0.22]), rim = barkTint(S).map(x => x * 0.6);
  return { cols: [rim, sap, ring, heart, ring, heart], core: wood([0.42, 0.28, 0.16]) };
}

/**
 * The cut end of a stump / log. `edge` (the bark tube's own end ring, sides + 1 points) makes the face's rim THE SAME
 * points as the bark's rim, and every growth ring follows that outline inward. Owner 2026-11-30: "Recurring problem with
 * stumps is their top cut doesn't match the bark so it is see through … Actually the problem also exists on the sideways
 * logs" — the face used to be a plain regular polygon at 0.98 × the radius while the bark rim is fluted, twisted and
 * jagged, so open slivers showed between them (tests/cut-faces.test.mjs checks every species × deadwood state).
 */
function cutFace(bark, centre, normal, r, sides, plan, { jag = 0, rng = Math.random, edge = null } = {}) {
  const { cols, core } = cutWood(plan.S);
  const n = normal.clone().normalize(), t1 = Math.abs(n.y) < 0.9 ? V(0, 1, 0).cross(n).normalize() : V(1, 0, 0).cross(n).normalize(), t2 = n.clone().cross(t1);
  const radii = CUT_RADII;
  if (edge) { sides = edge.length - 1; centre = edge.slice(0, sides).reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(1 / sides).addScaledVector(n, jag ? -jag * r * 0.15 : 0); }
  const rings = radii.map((k, ri) => {
    const out = [];
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * TAU, w = 1 + (ri ? 0.04 * Math.sin(a * 3 + ri) : 0);
      let p;
      if (edge) {
        // the rim IS the bark's rim; inner rings shrink that same outline toward the centre (on the cut's plane)
        p = ri === 0 ? edge[s].clone() : centre.clone().lerp(edge[s], k * w);
        if (jag && ri) p.addScaledVector(n, jag * r * 0.4 * Math.sin(a * 4 + ri) * (1 - k));
      } else {
        p = centre.clone().addScaledVector(t1, Math.cos(a) * r * k * w).addScaledVector(t2, Math.sin(a) * r * k * w);
        if (jag) p.addScaledVector(n, jag * r * (ri === 0 ? 0.8 + 0.5 * Math.sin(a * 5 + 1) : 0.4 * Math.sin(a * 4 + ri) * (1 - k)));
      }
      out.push(bark.v(p, n, 0.5, 0.5, cols[ri], 0, 0));
    }
    return out;
  });
  const c = bark.v(centre.clone().addScaledVector(n, jag && !edge ? -jag * r * 0.2 : 0), n, 0.5, 0.5, core, 0, 0);
  // the bark ring may run either way round: wind every triangle so its front faces along n
  const P = i => V(bark.pos[i * 3], bark.pos[i * 3 + 1], bark.pos[i * 3 + 2]);
  const a0 = P(rings[0][0]), a1 = P(rings[0][1]), cc = P(c);
  const flip = a1.clone().sub(a0).cross(cc.clone().sub(a0)).dot(n) < 0;
  const tri = (x, y, z) => (flip ? bark.tri(x, z, y) : bark.tri(x, y, z));
  for (let ri = 0; ri < rings.length - 1; ri++) for (let s = 0; s < sides; s++) {
    tri(rings[ri][s], rings[ri][s + 1], rings[ri + 1][s + 1]); tri(rings[ri][s], rings[ri + 1][s + 1], rings[ri + 1][s]);
  }
  const last = rings[rings.length - 1];
  for (let s = 0; s < sides; s++) tri(last[s], last[s + 1], c);
  void rng;
}

/** Where a stump is cut (own units): { cut, broken } heights — the falling tree is drawn from there up (js/fall-fx.js). */
export function stumpCut(plan) { const S = plan.S; return plan.trunk ? { cut: Math.max(S.rB * 1.3, plan.h * 0.035), broken: Math.max(S.rB * 2.6, plan.h * 0.09), wood: cutWood(S) } : null; }
function drawStump(bark, plan, L, broken) {
  const T = plan.trunk, S = plan.S, rr = makeRng(plan.seed * 41 + 9);
  const sc = stumpCut(plan), hs = broken ? sc.broken : sc.cut;
  const y0 = T.ctrl[0].y, y1 = T.ctrl[T.ctrl.length - 1].y, tTop = clamp((hs - y0) / (y1 - y0), 0.02, 0.5);
  const sides = Math.max(5, L.sides);
  const ts = [0, tTop * 0.25, tTop * 0.5, tTop * 0.8, tTop];
  const pts = ts.map(t => ({ p: trunkPointAt(T, t), r: trunkR(T, t), wind: 0, ao: lerp(0.6, 1, t / tTop) }));
  const arc0 = buryFoot(pts, S.rB);
  if (broken) { const q = pts[pts.length - 1]; q.jag = 0.12; q.jagPh = rr() * TAU; q.lift = S.rB * 1.2; }
  const stumpRings = tube(bark, pts, { sides, tint: barkTint(S), ridge: L.sides > 3 ? S.ridge : 0, twist: S.twist, phase: 0, arc0, moss: L.sides > 5 ? 0.35 : 0, mossK: 1 / BARK_GAIN });
  const top = pts[pts.length - 1];
  cutFace(bark, top.p.clone(), V(0, 1, 0), top.r, sides, plan, { jag: broken ? 1.2 : 0, rng: rr, edge: ringPoints(bark, stumpRings[stumpRings.length - 1]) });
  if (broken && L.sides > 5) {
    // splinters standing up round the break
    for (let k = 0; k < 5; k++) {
      const a = rr() * TAU, base = top.p.clone().add(az(a).multiplyScalar(top.r * 0.75));
      tube(bark, [{ p: base, r: top.r * 0.16, wind: 0, ao: 1 }, { p: base.clone().add(V(0, S.rB * rand(rr, 1.0, 2.4), 0)).addScaledVector(az(a), top.r * 0.15), r: top.r * 0.02, wind: 0, ao: 1 }], { sides: 3, tint: barkTint(S), ridge: 0, twist: 0, phase: 0 });
    }
  }
  drawRoots(bark, plan, L);
}

/** A fallen tree: the trunk lying on the ground with broken limbs, its root plate torn up at the foot. Or a cut log. */
function drawFallen(bark, plan, L, log, felled = false) {
  const S = plan.S, T = plan.trunk, rr = makeRng(plan.seed * 43 + 5);
  // felled (V2 felling): the trunk cut off its stump, lying along +x from the cut (no torn-up roots), longer
  const lieA = rr() * TAU, a0 = felled ? 0 : lieA;
  const len = plan.h * (log ? 0.32 : felled ? 0.8 : 0.72), dir = az(a0), side = V(-dir.z, 0, dir.x);
  plan.lie = Math.atan2(dir.x, dir.z);
  const n = Math.max(3, log ? 3 : L.rings + 1), sides = Math.max(5, L.sides);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), tt = log ? lerp(0.2, 0.2 + 0.32, t) : felled ? lerp(0.05, 0.85, t) : lerp(0.02, 0.72, t);
    const r = log || felled ? trunkR(T, tt) : trunkR(T, Math.max(tt, 0.12));
    const wob = side.clone().multiplyScalar(Math.sin(t * 2.3 + plan.seed) * len * (felled ? 0.015 * t : 0.03));
    pts.push({ p: dir.clone().multiplyScalar(felled ? t * len : t * len - len * 0.5 * (log ? 1 : 0.2)).add(wob).setY(r * 0.88), r, wind: 0, ao: 0.85 + 0.15 * Math.sin(t * 7) });
  }
  if (!log) { const q = pts[pts.length - 1]; q.jag = 0.15; q.jagPh = rr() * TAU; }
  const logRings = tube(bark, pts, { sides, tint: barkTint(S), ridge: L.sides > 3 ? S.ridge * 0.7 : 0, twist: S.twist, phase: 0, moss: L.sides > 5 ? 0.55 : 0.3, mossK: 1 / BARK_GAIN });
  const a = pts[0], b = pts[pts.length - 1];
  const along = b.p.clone().sub(a.p).normalize();
  // the far end: a cut face (log) or a splintered break
  cutFace(bark, b.p.clone(), along, b.r, sides, plan, { jag: log ? 0 : 0.9, rng: rr, edge: ringPoints(bark, logRings[logRings.length - 1]) });
  if (log || felled) cutFace(bark, a.p.clone(), along.clone().negate(), a.r, sides, plan, { edge: ringPoints(bark, logRings[0]) });
  if (!log) {
    // the torn-up foot: bare roots splaying out of the trunk's end (no earth disc — owner 2026-12-09: the flat brown
    // dirt plate read as a low-poly chunk, "for all fallen trees, no more dirt")
    const R = S.rB * 2.6, c = a.p.clone().addScaledVector(along, -a.r * 0.2);
    const nrm = along.clone().negate(), t1 = side.clone(), t2 = UP.clone();
    if (L.limbSides && !felled) for (let k = 0; k < 7; k++) {
      const ang = (k + rr() * 0.6) / 7 * TAU, from = c.clone().addScaledVector(t1, Math.cos(ang) * a.r * 0.45).addScaledVector(t2, Math.sin(ang) * a.r * 0.45);
      const mid = c.clone().addScaledVector(t1, Math.cos(ang) * R * 0.55).addScaledVector(t2, Math.sin(ang) * R * 0.4).addScaledVector(nrm, R * 0.12);
      const to = c.clone().addScaledVector(t1, Math.cos(ang) * R).addScaledVector(t2, Math.sin(ang) * R * 0.7).addScaledVector(nrm, R * 0.3);
      tube(bark, [{ p: from, r: S.rB * 0.3, wind: 0, ao: 0.7 }, { p: mid, r: S.rB * 0.15, wind: 0, ao: 0.8 }, { p: to, r: S.rB * 0.04, wind: 0, ao: 0.85 }], { sides: 3, tint: barkTint(S), ridge: 0, twist: 0, phase: 0 });
    }
    // broken limbs sticking up and out of the upper half
    const stubs = L.limbSides ? 5 : 2;
    for (let k = 0; k < stubs; k++) {
      const t = lerp(0.35, 0.92, (k + rr() * 0.8) / stubs), at = a.p.clone().lerp(b.p, t), r0 = lerp(a.r, b.r, t);
      // a broken limb: a thick blunt stub at any angle round the log (not a row of spikes)
      const up = UP.clone().multiplyScalar(rand(rr, 0.1, 0.9)).addScaledVector(side, rand(rr, -1, 1)).addScaledVector(along, rand(rr, -0.2, 0.7)).normalize();
      const from = at.clone().addScaledVector(up, r0 * 0.6), len = r0 * rand(rr, 1, 3.2);
      tube(bark, [{ p: from, r: r0 * 0.38, wind: 0, ao: 0.9 }, { p: from.clone().addScaledVector(up, len * 0.6).add(V(0, len * 0.08, 0)), r: r0 * 0.26, wind: 0, ao: 1 }, { p: from.clone().addScaledVector(up, len), r: r0 * 0.16, wind: 0, ao: 1 }], { sides: Math.max(3, L.limbSides), tint: barkTint(S), ridge: 0, twist: 0, phase: 0, moss: 0.3, mossK: 1 / BARK_GAIN });
    }
  }
}

/** Build one storybook tree at one detail level (0 near, 1 middle, 2 far), in a state and a season. */
export function buildStoryTree(name, opts = {}) {
  const lod = clamp(Math.round(opts.lod || 0), 0, 2), L = STORY_LOD[lod];
  const state = opts.state || 'mature', season = opts.season || 'summer';
  const spBase = opts.species || SPECIES[name];
  if (!spBase) throw new Error(`treekit: no tree "${name}"`);
  // the season picks the leaves; a season that changes them draws a copy of the parts with that picture and tint
  const SL = seasonLeaves(spBase, season);
  let sp = spBase;
  if (spBase.leaves && (SL.picture !== spBase.leaves.picture || SL.tint !== spBase.leaves.tint || (!SL.fruit && spBase.fruit))) {
    sp = { ...spBase, leaves: { ...spBase.leaves, picture: SL.picture, tint: SL.tint } };
    if (!SL.fruit) delete sp.fruit;
    forget(sp);
  }
  const plan = storyPlan(name, opts.seed ?? 1, sp, state);
  const bark = new Buf(), leaf = new Buf();
  const rng = makeRng((opts.seed ?? 1) * 7 + lod);
  // the card pictures: the kit's own (js/cards.js) when the caller draws tufts; highdef-3d's atlas otherwise (old callers)
  const cards = opts.cards || (opts.tufts ? (typeof document !== 'undefined' ? cardAtlas() : CARD_CELLS_ONLY) : null);
  coreCell = cards ? cards.cell('single', 7) : CORE_CELL;
  const dead = state === 'dead', bare = dead || state === 'bare' || SL.bare;
  // opts.bareWinter (opt-in, 2026-12-25 for Cairnhollow): a deciduous tree that keeps a few dead leaves in winter (oak,
  // beech: their own "winter" leafiness) drops them all, so snow lies on bare twigs instead of on brown clumps
  const leafy = dead || state === 'bare' || (opts.bareWinter && season === 'winter' && SL.bare) ? 0 : SL.leafiness;
  let tufts = null;
  if (DEADWOOD.includes(state)) {
    if (state === 'stump' || state === 'stump_broken') drawStump(bark, plan, L, state === 'stump_broken');
    else drawFallen(bark, plan, L, state === 'log', state === 'felled');
  } else {
    if (plan.trunk && !plan.noTrunk) drawTrunk(bark, plan, L, rng);
    drawTrunkStubs(bark, plan, L);
    drawLimbs(bark, plan, L);
    drawCulms(bark, plan, L);
    drawRoots(bark, plan, L);
    if (bare && plan.trunk) drawTwigs(bark, plan, L, lod);
    const tuftOpts = { lod, atlas: opts.tufts, kind: plan.S.tuftKind || (plan.S.leafRow === 1 ? 'needle' : 'leaf'), per: plan.S.tuftCount, size: plan.S.tuftSize, shade: canopyShade(plan.S, plan.canopy || { c: V(0, plan.h * 0.6, 0), R: 4, H: 4 }, plan.S.leaf), leafiness: leafy };
    if (plan.clumps.length && opts.tufts) { if (leafy > 0 || plan.fruit.length) tufts = buildTufts(leafy > 0 ? (plan.strands.length ? { ...plan, clumps: [...plan.clumps, ...strandClumps(plan, lod)] } : plan) : { ...plan, clumps: [] }, tuftOpts); }
    else if (plan.clumps.length && leafy > 0) drawClumps(leaf, plan, L, lod);
    if (plan.tiers.length && opts.tufts && !tufts && leafy > 0) {
      tufts = buildTufts({ seed: plan.seed, clumps: tierClumps(plan, lod), S: plan.S, canopy: plan.canopy }, { ...tuftOpts, per: (plan.form === 'crown' ? 0.85 : 0.42) * plan.S.tuftCount });
    }
    if (leafy > 0 && !opts.tufts) drawStrands(leaf, plan, L, lod, cards, season === 'autumn' ? 2 : 0);   // with tufts: strandClumps
    if (plan.tiers.length && leafy > 0) drawTiers(leaf, plan, L, lod, { cones: !!opts.tufts });
    if (plan.fronds.length) drawFronds(leaf, plan, L, lod, cards, Math.max(leafy, 0.25));
    if (leafy > 0) drawAccents(leaf, plan, L, cards);
  }
  const radius = Math.max(Math.sqrt(Math.max(bark.maxR2, leaf.maxR2)), tufts?.userData.reach || 0);
  const height = Math.max(bark.maxY, leaf.maxY, tufts?.userData.top || 0, 0.01);
  // a whole tree scales by its drawn height; deadwood and bare trees by the grown tree's, so they match it in a world
  const scaleHeight = DEADWOOD.includes(state) ? plan.h : height;
  const sway = [DEADWOOD.includes(state) ? 1e4 : height, galeBend(plan.S.stiffness), plan.S.sway, plan.S.flutter];
  if (tufts) addSway(tufts, sway);
  return { bark: bark.geometry(sway), foliage: leaf.tris ? leaf.geometry(sway) : null, tufts, height, scaleHeight, radius, trunkRadius: plan.S.rB, plan, sway, lie: plan.lie ?? null, cut: DEADWOOD.includes(state) ? null : stumpCut(plan), barkPicture: plan.S.barkPic || 'pine',
    foliageAtlas: cards ? 'card' : 'leaf', state, season,
    tris: { bark: bark.tris, leaf: leaf.tris, tufts: tufts ? tufts.index.count / 3 : 0 } };
}
