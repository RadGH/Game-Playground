// Tree Kit — felling rules (V2, 2026-12-10, owner: "make trees destructible and chop-downable for different games. Cars
// with enough mass and acceleration should knock down trees. In game player or npcs might chop down trees, falling,
// shedding leaves, and leaving a similar stump"; "Tree felling and stuff should be made part of the tree kit").
// Pure: no three.js, no DOM (a game's server can decide hits and breaks). The drawing is js/fall-fx.js.
//
//   woodHardness(species) · trunkDiameter(species, h, state?) · treeHp(species, h, state?) · breakEnergy(species, h, state?)
//   leafColours(species, season?) → [[r, g, b] 0..1, …]  the species' own leaf colours (data/leaves.json palette × tint)
//   const felling = createFelling({ edits, find, lie?, onFell?, onHit? })
//     find(treeId) → { id, species, x, y?, z, h, state? } | null    the game says what stands there (null = nothing)
//     lie       what a felled tree leaves lying: 'felled' (trunk + broken limbs, default), 'log', 'none'
//                — or { chop, vehicle } to choose per cause
//     onFell(ev)  ev = { id, tree, rec, cause, fallDir, push }      start the fall (js/fall-fx.js) here
//     onHit(ev)   ev = { id, tree, hp, max, from, notch }           chips and a shake here
//   felling.chop(treeId, { power = 1, from: [x, z] }) → { hp, max, felled, fallDir, hits, why? }
//   felling.impact(treeId, { mass, speed, dir: [dx, dz] }) → { broken, fallDir, energyLeft, energy, needed }
//   felling.damage(treeId) → { hp, max, hits } | null · felling.toJSON() / felling.load(json)  (chop progress)
//
// Directions are angles atan2(dx, dz): 0 falls toward +z, π/2 toward +x.
//
// Chopping (the notch decides the fall, as in real felling): the hits that take the first half of a tree's hit points
// cut the NOTCH, on the side they came from. The rest is the BACK CUT. When the back cut comes from the far side (more
// than 90° round from the notch), the tree falls toward the notch — the cutter chose its direction. When every hit came
// from one side there is no back cut: the tree falls away from the cutter (a game-friendly rule, so a player who just
// keeps swinging is never under it). A creak at 80 % (onHit's `creak`) gives a moment to step aside.
// Vehicles: a trunk snaps when ½·m·v² (v toward the trunk) is more than breakK × hardness × d³ — its bending strength
// grows with the trunk's diameter cubed, so saplings and bushes flatten, young trees snap at speed and grown trees stop
// the car dead. Breaking it costs the car that energy; what is left (energyLeft) carries it on.
import { SPECIES, LEAVES } from './species.js';
import { seasonLeaves } from './states.js';

async function loadFile(file) {
  if (typeof process !== 'undefined' && process.versions?.node && typeof window === 'undefined') {
    const fs = await import('node:fs');
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  const r = await fetch(file);
  if (!r.ok) throw new Error(`treekit: wood.json ${r.status}`);
  return r.json();
}
export const WOOD = await loadFile(new URL('../data/wood.json', import.meta.url));

const SHRUB_FORMS = new Set(['bush', 'fern']);
/** Bushes, ferns, low shrubs: no trunk to speak of (a vehicle flattens them, one swing clears them, nothing is left). */
export const isShrubby = id => SHRUB_FORMS.has(SPECIES[id]?.form) || /^shrub|bush|heather|fern/.test(id) || (SPECIES[id]?.size?.height ?? 10) < 3.5;

export function woodHardness(id) {
  if (WOOD.hardness[id] != null) return WOOD.hardness[id];
  return isShrubby(id) ? WOOD.shrubHardness : WOOD.default;
}
/** The trunk's diameter in metres at a tree `h` metres tall (the species' trunk for its height, measured above the flare). */
export function trunkDiameter(id, h, state = 'mature') {
  const sp = SPECIES[id];
  const share = sp?.trunk?.radius && sp?.size?.height ? sp.trunk.radius / sp.size.height : 0.03;
  let d = 2 * share * h * WOOD.trunkAt;
  if (state === 'sapling') d *= WOOD.saplingTrunk;
  return Math.max(0.03, d);
}
/** Swings of power 1 to fell it: grows with the cut's area (d²) and the wood's hardness. At least 1. */
export function treeHp(id, h, state) {
  const d = trunkDiameter(id, h, state);
  return Math.max(1, Math.min(WOOD.maxHp ?? 80, Math.round(WOOD.hpPerD2 * d * d * woodHardness(id) * 10) / 10));
}
/** Joules to snap the trunk (bending strength ∝ d³). */
export function breakEnergy(id, h, state) {
  const d = trunkDiameter(id, h, state);
  return WOOD.breakK * woodHardness(id) * d * d * d;
}

/** The species' leaf colours (0..1 RGB): its leaf picture's palette times its tint, for the season (shed leaves). */
export function leafColours(id, season = 'summer') {
  const sp = SPECIES[id]; if (!sp) return [[0.35, 0.5, 0.25]];
  const L = seasonLeaves(sp, season);
  const pic = LEAVES.tufts[L.picture] || LEAVES.cards?.[L.picture] || LEAVES.tufts.leaf;
  const pal = pic.palette || pic.looks?.[0]?.palette || [[92, 146, 62]];
  const t = L.tint || [1, 1, 1];
  return pal.map(c => c.map((v, i) => Math.min(1, (v / 255) * (t[i] ?? 1))));
}

const ang = (dx, dz) => Math.atan2(dx, dz);
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
/** A small steady lean per tree (from its id), so felled trees don't all land on exact lines. ±0.12 rad. */
function leanOf(id) { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return ((h >>> 0) / 4294967296 - 0.5) * 0.24; }

export function createFelling({ edits, find, lie = 'felled', onFell = null, onHit = null, now = () => Date.now() } = {}) {
  if (!edits || !find) throw new Error('treekit createFelling: needs { edits, find }');
  const dmg = new Map();             // id → { hp, max, hits, notch: [x, z], back: [x, z], half }
  const lieFor = cause => (typeof lie === 'object' ? lie[cause] : lie) || 'felled';

  function standing(id) {
    const t = find(id);
    if (!t) return null;
    const rec = edits.get(id) || edits.match(t.x, t.z, t.species);
    return rec ? null : t;
  }
  function fell(id, t, cause, fallDir, push = 0) {
    const shrub = isShrubby(t.species);
    const sapling = t.state === 'sapling';
    const rec = edits.set({
      id, sp: t.species, x: t.x, z: t.z, h: t.h, y: t.y,
      // vehicles snap trunks (a splintered stump); bushes are flattened to nothing
      state: shrub ? 'gone' : cause === 'vehicle' ? 'stump_broken' : 'stump',
      fall: wrap(fallDir), lie: shrub || sapling ? 'none' : lieFor(cause), cause, t: now(),
    });
    dmg.delete(id);
    onFell?.({ id, tree: t, rec, cause, fallDir: rec.fall, push });
    return rec;
  }

  return {
    standing,
    damage: id => { const d = dmg.get(id); return d ? { hp: d.hp, max: d.max, hits: d.hits } : null; },
    /** One swing. power: 1 = an ordinary axe swing (a game scales it by tool and skill). from: where the cutter stands. */
    chop(id, { power = 1, from = null } = {}) {
      const t = standing(id);
      if (!t) return { hp: 0, max: 0, felled: false, fallDir: null, hits: 0, why: edits.get(id) ? 'Already felled' : 'No tree here' };
      let d = dmg.get(id);
      if (!d) { const max = treeHp(t.species, t.h, t.state); d = { hp: max, max, hits: 0, notch: [0, 0], back: [0, 0] }; dmg.set(id, d); }
      const side = from ? [from[0] - t.x, from[1] - t.z] : [0, 1];
      const len = Math.hypot(side[0], side[1]) || 1, ux = side[0] / len, uz = side[1] / len;
      const p = Math.max(0, Math.min(power, d.hp));
      // the first half of the hit points is the notch, the rest the back cut (each weighted by how much it took)
      const toNotch = Math.max(0, Math.min(p, d.hp - d.max / 2)), toBack = p - toNotch;
      d.notch[0] += ux * toNotch; d.notch[1] += uz * toNotch; d.back[0] += ux * toBack; d.back[1] += uz * toBack;
      d.hp = Math.round((d.hp - p) * 1000) / 1000; d.hits++;
      const notch = Math.hypot(d.notch[0], d.notch[1]) > 1e-6 ? ang(d.notch[0], d.notch[1]) : ang(ux, uz);
      const creak = d.hp > 0 && d.hp <= d.max * 0.2 && (d.hp + p) > d.max * 0.2;
      onHit?.({ id, tree: t, hp: d.hp, max: d.max, from, notch, creak, power: p });
      if (d.hp > 1e-6) return { hp: d.hp, max: d.max, felled: false, fallDir: null, hits: d.hits };
      // which way: toward the notch when the back cut came from the far side; away from a one-sided cutter otherwise
      const back = Math.hypot(d.back[0], d.back[1]) > 1e-6 ? ang(d.back[0], d.back[1]) : ang(ux, uz);
      const fromFar = Math.abs(wrap(back - notch)) > Math.PI / 2;
      const fallDir = (fromFar ? notch : ang(-ux, -uz)) + leanOf(id) * 0.5;
      const hits = d.hits;
      const rec = fell(id, t, 'chop', fallDir);
      return { hp: 0, max: d.max, felled: true, fallDir: rec.fall, hits };
    },
    /** A vehicle hits the trunk. mass kg, speed m/s, dir = its direction of travel (any length). */
    impact(id, { mass = 1200, speed = 0, dir = [0, 1] } = {}) {
      const t = standing(id);
      if (!t) return { broken: false, fallDir: null, energyLeft: 0.5 * mass * speed * speed, energy: 0, needed: 0, why: 'No tree here' };
      const energy = 0.5 * mass * speed * speed, needed = breakEnergy(t.species, t.h, t.state);
      if (energy <= needed) return { broken: false, fallDir: null, energyLeft: 0, energy, needed };
      const fallDir = ang(dir[0], dir[1]) + leanOf(id) * 0.3;
      // how fast the top starts swinging: the car's speed left over, at the trunk's hit height (~1 m up a tall pole)
      const left = energy - needed, v = Math.sqrt(2 * left / mass);
      const rec = fell(id, t, 'vehicle', fallDir, Math.min(1.5, v / Math.max(2, t.h * 0.35)));
      return { broken: true, fallDir: rec.fall, energyLeft: left, energy, needed };
    },
    toJSON: () => ({ hits: [...dmg].map(([id, d]) => [id, d.hp, d.max, d.hits, d.notch, d.back]) }),
    load(j) { for (const [id, hp, max, hits, notch, back] of j?.hits || []) dmg.set(id, { hp, max, hits, notch, back }); },
  };
}

// ---------------------------------------------------------------- the fall (pure: the drawing reads these numbers)
const G = 9.81;
/**
 * The angle (from upright, radians) where a tree of length L hinged at (x, y, z) and tipping along (dx, dz) first
 * touches the ground: groundAt(x, z) → height. Checked along the trunk (a slope uphill stops it early, a drop lets it
 * go past flat). Clamped to [0.35, 1.9].
 */
export function restAngle(groundAt, x, y, z, dx, dz, L, r = 0.3) {
  // the ground along the fall line sampled once (33 points out to L), then read between samples: a game's ground can
  // be slow to ask (Realm Kit's exact drawn ground), and the search below asks hundreds of times
  const N = 32, G0 = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) { const s = i / N * L; G0[i] = groundAt(x + dx * s, z + dz * s); }
  const ground = s => { const u = Math.min(N, Math.max(0, s / L * N)), i = Math.min(N - 1, Math.floor(u)), t = u - i; return G0[i] + (G0[i + 1] - G0[i]) * t; };
  for (let th = 0.05; th < 1.9; th += 0.02) {
    const s = Math.sin(th), c = Math.cos(th);
    for (const f of [0.3, 0.5, 0.7, 0.85, 1]) {
      const d = f * L;
      if (y + d * c - r * (1 - f * 0.6) <= ground(d * s)) return Math.max(0.35, th);
    }
  }
  return 1.9;
}
/** A fall's state: { th, w, rest, bounces, settled, t } — th the angle from upright, w its speed (rad/s). */
export function fallState({ L, rest, push = 0, start = 0.04 }) { return { L, rest, th: start, w: push, bounces: 0, settled: false, t: 0, hitW: 0 }; }
/**
 * One step of a pole tipping about its foot: θ'' = (3g / 2L)·sin θ (a rigid rod on a hinge). At the ground it bounces
 * back a little (a fifth of its speed) and settles after a few. Returns 'hit' on the first touch (leaves burst there).
 */
export function fallStep(st, dt) {
  if (st.settled) return null;
  let ev = null;
  const n = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    st.w += (3 * G / (2 * st.L)) * Math.sin(st.th) * h;
    st.w *= 1 - 0.15 * h;
    st.th += st.w * h;
    st.t += h;
    if (st.th >= st.rest) {
      if (!st.bounces) { ev = 'hit'; st.hitW = st.w; }
      st.th = st.rest; st.bounces++;
      st.w = -Math.abs(st.w) * (st.bounces === 1 ? 0.22 : 0.15);
      if (Math.abs(st.w) < 0.12 || st.bounces > 3) { st.settled = true; st.w = 0; return ev || 'settled'; }
    }
  }
  return ev;
}
/** Seconds a fall takes to reach the ground (for tests and pacing): steps it at 120 Hz. */
export function fallTime(L, rest = Math.PI / 2, push = 0) {
  const st = fallState({ L, rest, push });
  for (let i = 0; i < 120 * 30; i++) if (fallStep(st, 1 / 120) === 'hit') return st.t;
  return Infinity;
}
