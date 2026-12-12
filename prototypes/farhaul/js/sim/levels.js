// Farhaul — levels and blueprints (docs/haulroad.md §12.5; H11). PURE (changes the state it is given).
//
// XP comes from what the sim already reports (data/levels.json xp): logs and stone gathered by hand, goods handed in to
// a town (by their worth in credits), workbench batches, goods your machines make, base pieces / placed things / roads
// past the most you ever had standing (a high-water mark: taking something down and putting it back earns nothing), a
// vehicle built at your pad, and a town reaching its next tier (everyone in the world). Levels follow the design's curve
// (tuning level.*): XP to the next level = level.base × level ^ level.exp, rounded to 10; cap level.cap. Points: 1 a
// level and 1 more every level.pointsEvery-th level (35 by level 30). Blueprints form a tree of six branches
// (levels.json branches): each has the Landing's tier that opens it, a cost in points (0 = free once its tier is open)
// and blueprints to learn first. Town tiers open the sets; points pick the order.
//
// The gate every rule asks before you make something (build.js, yard.js, roads.js, vehicles.js):
//   gate(state, data, p, kind, id) → null (go ahead) | { refused: 'tierLocked', tier } | { refused: 'needBlueprint', blueprint }
//   (kind: material · piece · fixture · recipe · road · vehicle · module · scanner (H12: filter, 2, 3); a thing no blueprint opens is never gated;
//   debug worlds skip it, as they skip the tier lock). The page asks the same function with its view (debug, towns, me).
//
//   xpToNext(data, L) · xpAt(data, L) (total XP to reach L) · levelOf(data, xp) · pointsAt(data, L) · spentOf(data, p)
//   nodes(data) · nodeOf(data, id) · branchOf(data, id) · openerOf(data, kind, id)
//   knows(state, data, p, id) · status(state, data, p, id) → { state: known | ready | later | tier | needs | points, tier?, needs?, cost }
//   levelHandlers: learnBlueprint { node } · respec { town, service } · grantXp { n } (debug)
//   awardXp(state, data, events) → the XP events for everything that happened (sim.js runs it after every command)
//   ensureLevels(state, data) → events: a player from before H11 gets back pay for what they already built and handed in
import { tune } from './tuning.js';
import { tierOpen, atService, serviceDef, dayOf, listFor, townDef, tierLockText } from './towns.js';

const ROAD_RANK = { dirt: 1, gravel: 2, paved: 3 };
const cache = new WeakMap();
/** Every blueprint (with its branch id) and the opener index, worked out once per levels data. */
function index(data) {
  const L = data.levels; let x = cache.get(L);
  if (x) return x;
  const list = [], byId = new Map(), opener = new Map();
  for (const b of L.branches) for (const n of b.nodes) {
    const node = { needs: [], opens: [], ...n, branch: b.id };
    list.push(node); byId.set(n.id, node);
    for (const [k, id] of node.opens) opener.set(`${k}:${id}`, node);
  }
  x = { list, byId, opener };
  cache.set(L, x);
  return x;
}
export const nodes = data => index(data).list;
export const nodeOf = (data, id) => index(data).byId.get(id) || null;
export const branchOf = (data, id) => data.levels.branches.find(b => b.id === id) || null;
/** The blueprint that opens a thing, or null (not gated). */
export const openerOf = (data, kind, id) => index(data).opener.get(`${kind}:${id}`) || null;

// ------------------------------------------------------------------ the curve and points
export const levelCap = data => Math.floor(tune(data, 'level.cap'));
export const xpToNext = (data, L) => Math.round(tune(data, 'level.base') * Math.pow(L, tune(data, 'level.exp')) / 10) * 10;
/** Total XP to reach level L (level 1 = 0). */
export function xpAt(data, L) { let s = 0; for (let k = 1; k < L; k++) s += xpToNext(data, k); return s; }
export function levelOf(data, xp) {
  const cap = levelCap(data); let L = 1, need = xpToNext(data, 1), have = xp;
  while (L < cap && have >= need) { have -= need; L++; need = xpToNext(data, L); }
  return L;
}
export const pointsAt = (data, L) => Math.max(0, L - 1) + Math.floor(L / Math.max(1, Math.floor(tune(data, 'level.pointsEvery'))));
export const spentOf = (data, p) => (p.blueprints || []).reduce((s, id) => s + (nodeOf(data, id)?.cost || 0), 0);
/** Unspent points (also kept in p.points). */
export const pointsLeft = (data, p) => pointsAt(data, p.level || 1) - spentOf(data, p);
const syncPoints = (data, p) => { p.points = pointsLeft(data, p); };

// ------------------------------------------------------------------ knowing a blueprint
export function knows(state, data, p, id) {
  const n = nodeOf(data, id); if (!n || n.later) return false;
  if (!n.cost) return tierOpen(state, n.tier);
  return !!p?.blueprints?.includes(id);
}
export function status(state, data, p, id) {
  const n = nodeOf(data, id); if (!n) return { state: 'none' };
  const base = { cost: n.cost, tier: n.tier };
  if (n.later) return { ...base, state: 'later' };
  if (knows(state, data, p, id)) return { ...base, state: 'known' };
  if (!tierOpen(state, n.tier)) return { ...base, state: 'tier' };
  const missing = n.needs.filter(x => !knows(state, data, p, x) && !nodeOf(data, x)?.later);
  if (missing.length) return { ...base, state: 'needs', needs: missing };
  if (pointsLeft(data, p) < n.cost) return { ...base, state: 'points', have: pointsLeft(data, p) };
  return { ...base, state: 'ready' };
}

/** May this player make this thing? null = yes; else the refusal (the tier first, then the blueprint). */
export function gate(state, data, p, kind, id) {
  if (state?.debug) return null;
  const n = openerOf(data, kind, String(id)); if (!n) return null;
  if (!tierOpen(state, n.tier)) return { refused: 'tierLocked', tier: n.tier };
  if (!knows(state, data, p, n.id)) return { refused: 'needBlueprint', blueprint: n.id };
  return null;
}

// ------------------------------------------------------------------ XP
const XP = (data, k) => data.levels.xp[k];
const price = (data, g) => data.towns.prices?.[g] ?? 0;
const worth = (data, goods) => Object.entries(goods || {}).reduce((s, [g, n]) => s + price(data, g) * n, 0);

/** Give a player XP: levels and points follow; events for the gain and every level reached. */
export function gainXp(state, data, p, n, why, events) {
  if (!p || !(n > 0)) return;
  const was = p.level || 1;
  p.xp = Math.round(((p.xp || 0) + n) * 100) / 100;
  p.level = levelOf(data, p.xp);
  syncPoints(data, p);
  events.push({ type: 'xp', player: p.id, n: Math.round(n * 100) / 100, why, xp: p.xp, level: p.level });
  for (let L = was + 1; L <= p.level; L++) events.push({ type: 'levelUp', player: p.id, level: L, points: pointsAt(data, L) - pointsAt(data, L - 1), pointsLeft: p.points });
}

/** What a player has standing now, in the units the building XP counts. */
export function ownedNow(state, pid) {
  let pieces = 0, things = 0, road = 0;
  for (const b of Object.values(state.bases || {})) if (b.owner === pid) pieces += b.rows.length;
  for (const f of Object.values(state.fixtures || {})) if (f.owner === pid) things++;
  for (const e of Object.values(state.edits || {})) if (e.kind === 'road' && e.owner === pid) road += (e.length / 10) * (ROAD_RANK[e.surface] || 1);
  return { pieces, things, road: Math.floor(road + 1e-6) };
}
const BEST = { pieces: 'piece', things: 'thing', road: 'road' };
/** Building XP: what stands past the high-water mark. */
function buildXp(state, data, p, events) {
  const now = ownedNow(state, p.id);
  p.best ||= { pieces: 0, things: 0, road: 0 };
  for (const [k, src] of Object.entries(BEST)) {
    const more = now[k] - (p.best[k] || 0);
    if (more > 0) { p.best[k] = now[k]; gainXp(state, data, p, more * XP(data, src).xp, src, events); }
  }
}

const BUILDS = new Set(['built', 'placed', 'roadBuilt', 'roadUpgraded']);
export function awardXp(state, data, events) {
  const out = [], P = id => (typeof id === 'string' && Object.hasOwn(state.players, id) ? state.players[id] : null);
  const built = new Set();
  for (const e of events) {
    if (e.type === 'felled') gainXp(state, data, P(e.player), e.logs * XP(data, 'gather').xp, 'gather', out);
    else if (e.type === 'mined') gainXp(state, data, P(e.player), e.n * XP(data, 'gather').xp, 'gather', out);
    else if (e.type === 'delivered') gainXp(state, data, P(e.player), (worth(data, e.list) + worth(data, e.ask)) * XP(data, 'deliver').xp, 'deliver', out);
    else if (e.type === 'crafted') gainXp(state, data, P(e.player), XP(data, 'craft').xp, 'craft', out);
    else if (e.type === 'machineMade') {
      const f = state.fixtures[e.fixture], def = f && data.recipes.machines[data.recipes.fixtures[f.kind]?.machine];
      if (def) gainXp(state, data, P(f.owner), e.batches * worth(data, def.out) * XP(data, 'machine').xp, 'machine', out);
    } else if (BUILDS.has(e.type) && e.player) built.add(e.player);
    else if (e.type === 'nodeFound') gainXp(state, data, P(e.player), XP(data, 'nodeFound').xp, 'nodeFound', out);
    else if (e.type === 'vehicleAdded' && e.how === 'built') gainXp(state, data, P(e.player), XP(data, 'vehicle').xp[e.kind] || 0, 'vehicle', out);
    else if (e.type === 'tierDone' && !e.granted) {
      const kind = state.towns?.[e.town]?.kind || 'landing', n = XP(data, 'tierUp').xp[kind]?.[String(e.tier)] || 0;
      for (const p of Object.values(state.players)) gainXp(state, data, p, n, 'tierUp', out);
    }
  }
  for (const id of built) if (P(id)) buildXp(state, data, P(id), out);
  return out;
}

/** A player saved before H11 (best = null): back pay for what stands and for the town tiers already reached (each
 *  tier's list handed in + its tier-up), once. */
export function ensureLevels(state, data) {
  const events = [];
  for (const p of Object.values(state.players || {})) {
    if (p.best) continue;
    p.best = { pieces: 0, things: 0, road: 0 };
    p.blueprints ||= []; p.respecDay ??= -1;
    const before = p.xp || 0;
    const ev = [];
    buildXp(state, data, p, ev);
    for (const [id, t] of Object.entries(state.towns || {})) for (let k = 2; k <= (t.tier || 1); k++) {
      gainXp(state, data, p, worth(data, listFor(data, t.kind, k)) * XP(data, 'deliver').xp, 'deliver', ev);
      gainXp(state, data, p, XP(data, 'tierUp').xp[t.kind]?.[String(k)] || 0, 'tierUp', ev);
    }
    syncPoints(data, p);
    if (p.xp > before) events.push({ type: 'xpBackPay', player: p.id, n: Math.round(p.xp - before), level: p.level });
  }
  return events;
}

// ------------------------------------------------------------------ commands
export const levelHandlers = {
  learnBlueprint(state, data, p, cmd) {
    const n = nodeOf(data, cmd.node); if (!n) return { refused: 'badBlueprint' };
    const s = status(state, data, p, n.id);
    if (s.state === 'known') return { refused: 'knownAlready' };
    if (s.state === 'later') return { refused: 'blueprintLater' };
    if (s.state === 'tier') return { refused: 'tierLocked', tier: n.tier };
    if (s.state === 'needs') return { refused: 'needsFirst', needs: s.needs };
    if (s.state === 'points') return { refused: 'noPoints', need: n.cost, have: s.have };
    p.blueprints.push(n.id);
    syncPoints(data, p);
    return { events: [{ type: 'blueprintLearned', player: p.id, node: n.id, cost: n.cost, pointsLeft: p.points }] };
  },

  /** Give back every blueprint you learned (things already built stay): free once a game day, else respec.credits. */
  respec(state, data, p, cmd, now) {
    const r = atService(state, data, p, cmd); if (r.refused) return r;
    if (!serviceDef(data, cmd.service)?.respec) return { refused: 'noRespecHere' };
    if (!p.blueprints.length) return { refused: 'nothingToRespec' };
    const day = dayOf(data, now), free = p.respecDay !== day, cost = free ? 0 : Math.round(tune(data, 'respec.credits'));
    if ((p.credits || 0) < cost) return { refused: 'noCredits', need: cost, have: p.credits || 0 };
    const back = spentOf(data, p), gone = [...p.blueprints];
    p.credits -= cost;
    if (free) p.respecDay = day;
    p.blueprints = [];
    syncPoints(data, p);
    return { events: [{ type: 'respecced', player: p.id, points: back, gone, paid: cost, free }] };
  },

  grantXp(state, data, p, cmd) {
    if (!state.debug) return { refused: 'notAllowed' };
    const n = Number(cmd.n);
    if (!(n > 0 && Number.isFinite(n))) return { refused: 'badAmount' };
    const events = [];
    gainXp(state, data, p, n, 'granted', events);
    return { events };
  },
};

/** When the free change of blueprints is next free: true today, else the next game day. */
export const respecFree = (data, p, now) => p.respecDay !== dayOf(data, now);
/** The respec service at a kind of town (the Landing's survey office). */
export const respecService = (data, kind) => {
  for (const t of townDef(data, kind)?.tiers || []) for (const s of t.services || []) if (serviceDef(data, s)?.respec) return { service: s, tier: t.tier };
  return null;
};

/** The page's words for a gate (it asks with its view: { debug, towns, me }) → '' when open. */
export function gateText(view, data, kind, id) {
  const g = gate(view, data, view?.me, kind, id); if (!g) return '';
  if (g.refused === 'tierLocked') return tierLockText(data, g.tier);
  const n = nodeOf(data, g.blueprint);
  return `Needs the ${n.name} blueprint (${n.cost} ${n.cost === 1 ? 'point' : 'points'}, in Blueprints)`;
}
