// Far Wilds F5 — gathering. Pure. The ONE reader of data/gather.json.
//
// Five kinds of material (wood, ore, herbs, crystals, hides), each in five tiers: the tier is the ring it came from, so
// farther lands give better materials. Ore, herbs and crystals grow as nodes on the land (seeded per square from the
// world number: same world, same nodes), wood is cut from the land's own trees and hides are skinned from beasts you
// beat. Each kind has a gathering skill that levels by use: a node takes fewer blows and gives more as it rises.
//
//   gatherState(fw)                               fw.gather filled in: { mats: { wood0: n }, xp: { woodcutting: n }, taken: { id: when } }
//   matId(kind, tier) / matOf(D, id)              'ore2' ↔ { kind, tier, name, one, icon }
//   skillLevel(D, fw, kind) / skillRows(D, fw)    a kind's skill level { level, into, need }, and the Skills screen's rows
//   hitsFor(D, kind, level)                       blows a node takes at a skill level
//   nodesIn(D, seed, ci, cj, ctx)                 the node of one square (or null): { id, kind, tier, x, z, look }
//   nodesNear(D, seed, x, z, r, ctx)              every node within r m
//   gatherYield(D, kind, tier, level, rng)        → { matId: n } what a node gives
//   gainSkill(D, fw, kind, tier)                  → { level, up } after one node
//   addMats(fw, mats) / countOf(fw, kind, minTier) / hasCost(fw, cost, tier) / takeCost(fw, cost, tier)
//   payAnyTier(fw, cost, minTier, cap)            take up to `cap` of each kind from the lowest tiers ≥ minTier → what was paid
//   isBeast(D, unit)                              a body that can be skinned
//   regrown(D, fw, id, now, seconds?)             a taken node is back
import { ringAt, distanceOf } from './bands.js';

export const KINDS = ['wood', 'ore', 'herb', 'crystal', 'hide'];
// C1: one tier per ring (8 since the Salt Barrens, the Ashen Reach and the Gloamwood); boot sets it from data/bands.json
// (a live binding: every importer sees the new count)
export let TIERS = 8;
export function setTiers(n) { TIERS = Math.max(1, n | 0); }
const G = D => D.gather;

export function gatherState(fw) {
  const g = (fw.gather ||= {});
  g.mats ||= {}; g.xp ||= {}; g.taken ||= {};
  return g;
}
export const matId = (kind, tier) => `${kind}${Math.max(0, Math.min(TIERS - 1, tier | 0))}`;
export function matOf(D, id) {
  const m = /^([a-z]+)(\d)$/.exec(id || ''); if (!m) return null;
  const K = G(D).kinds[m[1]]; if (!K) return null;
  const tier = Number(m[2]);
  return { id, kind: m[1], tier, name: K.tiers[tier], one: K.one[tier], icon: K.icon, skill: K.skill };
}

// ------------------------------------------------------------------ skills
/** XP needed to stand at level L (cumulative). */
export const xpFor = (D, L) => Math.round(G(D).skillXp * Math.pow(Math.max(0, L - 1), 1.6));
function levelOfXp(D, xp) {
  const cap = G(D).skillCap;
  let L = 1; while (L < cap && xp >= xpFor(D, L + 1)) L++;
  const lo = xpFor(D, L), hi = L < cap ? xpFor(D, L + 1) : lo;
  return { level: L, into: xp - lo, need: hi - lo };
}
export function skillLevel(D, fw, kind) {
  const K = G(D).kinds[kind];
  return levelOfXp(D, gatherState(fw).xp[K.skill] || 0);
}
export function skillRows(D, fw) {
  return KINDS.map(kind => {
    const K = G(D).kinds[kind], L = skillLevel(D, fw, kind);
    return { kind, skill: K.skill, name: K.skillName, icon: K.icon, verb: K.verb, ...L, max: G(D).skillCap, xp: gatherState(fw).xp[K.skill] || 0,
      hits: hitsFor(D, kind, L.level), bonus: Math.round(L.level * G(D).bonusPerLevel * 100), up: upChance(L.level) };
  });
}
export const hitsFor = (D, kind, level) => Math.max(1, G(D).kinds[kind].hits - Math.floor((level - 1) / G(D).hitsPerSkill));
/** the chance a node also gives one piece of the next tier up (skill 10 / 25 / 40) */
export const upChance = L => (L >= 40 ? 0.15 : L >= 25 ? 0.1 : L >= 10 ? 0.05 : 0);

export function gainSkill(D, fw, kind, tier) {
  const K = G(D).kinds[kind], g = gatherState(fw);
  const before = skillLevel(D, fw, kind).level;
  g.xp[K.skill] = (g.xp[K.skill] || 0) + K.xp + K.xpTier * tier;
  const L = skillLevel(D, fw, kind);
  return { ...L, up: L.level > before, name: K.skillName };
}

// ------------------------------------------------------------------ what a node gives
export function gatherYield(D, kind, tier, level, rng) {
  const K = G(D).kinds[kind], [lo, hi] = K.yield;
  let n = lo + Math.floor(rng() * (hi - lo + 1));
  if (rng() < level * G(D).bonusPerLevel) n++;
  const out = { [matId(kind, tier)]: n };
  if (tier < TIERS - 1 && rng() < upChance(level)) out[matId(kind, tier + 1)] = 1;
  return out;
}

// ------------------------------------------------------------------ the satchel
export function addMats(fw, mats) { const g = gatherState(fw); for (const [id, n] of Object.entries(mats)) if (n > 0) g.mats[id] = (g.mats[id] || 0) + n; }
export const countOf = (fw, kind, minTier = 0, maxTier = TIERS - 1) => { let s = 0; for (let t = minTier; t <= maxTier; t++) s += gatherState(fw).mats[matId(kind, t)] || 0; return s; };
/** every kind of `cost` has its count of tier `tier` */
export const hasCost = (fw, cost, tier) => Object.entries(cost).every(([k, n]) => (gatherState(fw).mats[matId(k, tier)] || 0) >= n);
export function costMissing(fw, cost, tier) { const out = {}; for (const [k, n] of Object.entries(cost)) { const have = gatherState(fw).mats[matId(k, tier)] || 0; if (have < n) out[k] = n - have; } return out; }
export function takeCost(fw, cost, tier) {
  if (!hasCost(fw, cost, tier)) return false;
  const g = gatherState(fw);
  for (const [k, n] of Object.entries(cost)) { const id = matId(k, tier); g.mats[id] -= n; if (g.mats[id] <= 0) delete g.mats[id]; }
  return true;
}
/** Up to `cap[kind]` of each kind from the lowest tiers at or above minTier (a project's funding) → { kind: paid } */
export function payAnyTier(fw, cap, minTier = 0) {
  const g = gatherState(fw), paid = {};
  for (const [k, want] of Object.entries(cap)) {
    let left = Math.max(0, want | 0);
    for (let t = minTier; t < TIERS && left > 0; t++) {
      const id = matId(k, t), have = g.mats[id] || 0, take = Math.min(have, left);
      if (take > 0) { g.mats[id] = have - take; if (!g.mats[id]) delete g.mats[id]; left -= take; paid[k] = (paid[k] || 0) + take; }
    }
  }
  return paid;
}

// ------------------------------------------------------------------ nodes on the land
function hash(...a) { let h = 2166136261; for (const v of a) { h ^= v | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; } return h >>> 0; }
function rngOf(seed) { let s = seed || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pickW = (w, r) => { const e = Object.entries(w), tot = e.reduce((s, [, v]) => s + v, 0); let x = r * tot; for (const [k, v] of e) { x -= v; if (x <= 0) return k; } return e[e.length - 1][0]; };

/**
 * The node of square (ci, cj), or null. ctx: { start, ground(x, z), water(x, z) → level | null, blocked(x, z) → true where
 * nothing may grow (towns, roads) }. Dry, gentle ground only.
 */
export function nodesIn(D, seed, ci, cj, ctx) {
  const C = G(D).cell, r = rngOf(hash(seed, ci, cj, 7703));
  const x0 = ci * C, z0 = cj * C;
  const ring = ringAt(D, distanceOf(x0 + C / 2, z0 + C / 2, ctx.start));
  const R = G(D).rings[ring.index] || G(D).rings[0];
  if (r() > R.chance) return null;
  const kind = pickW(R.weights, r());
  for (let k = 0; k < 4; k++) {
    const x = x0 + 6 + r() * (C - 12), z = z0 + 6 + r() * (C - 12);
    if (ctx.blocked?.(x, z)) continue;
    const w = ctx.water?.(x, z), g = ctx.ground(x, z);
    if (w != null && w - g > -0.2) continue;
    if (Math.abs(ctx.ground(x + 1.5, z) - g) > 0.9 || Math.abs(ctx.ground(x, z + 1.5) - g) > 0.9) continue;
    const tier = ringAt(D, distanceOf(x, z, ctx.start)).index;
    const K = G(D).kinds[kind], L = K.look || {};
    const look = L.prop ? { prop: L.prop[Math.floor(r() * L.prop.length)], size: L.size[0] + r() * (L.size[1] - L.size[0]), tone: L.tones[tier], variant: Math.floor(r() * 3), rot: r() * 6.28 }
      : { forage: L.forage[tier][Math.floor(r() * L.forage[tier].length)], scale: L.scale, rot: r() * 6.28 };
    return { id: `n${ci}_${cj}`, kind, tier, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, look };
  }
  return null;
}
export function nodesNear(D, seed, x, z, r, ctx) {
  const C = G(D).cell, out = [];
  for (let ci = Math.floor((x - r) / C); ci <= Math.floor((x + r) / C); ci++) for (let cj = Math.floor((z - r) / C); cj <= Math.floor((z + r) / C); cj++) {
    const n = nodesIn(D, seed, ci, cj, ctx);
    if (n && Math.hypot(n.x - x, n.z - z) <= r) out.push(n);
  }
  return out;
}
/** A taken node (or a cut tree, or a skinned body) is back after its wait. */
export function regrown(D, fw, id, now = Date.now(), seconds = G(D).regrow) {
  const t = gatherState(fw).taken[id];
  return !t || now - t > seconds * 1000;
}
/** Forget taken nodes that have long grown back (keeps the save small). */
export function pruneTaken(D, fw, now = Date.now()) {
  const g = gatherState(fw), keep = Math.max(G(D).regrow, G(D).treeRegrow) * 1000;
  for (const [k, t] of Object.entries(g.taken)) if (now - t > keep) delete g.taken[k];
}

export function isBeast(D, unit) {
  if (!unit) return false;
  const words = G(D).beasts, fam = String(unit.family || ''), def = String(unit.defId || unit.def || '');
  return words.some(w => fam.includes(w) || def.includes(w));
}
