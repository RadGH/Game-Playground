// Farhaul — nodes and the scanner (H12; docs/haulroad.md §5.3, §7.4, §11.1, §6.3). PURE (changes the state it is given).
// Where the nodes stand comes from the realm (js/nodes.js placeNodes, same seed = same nodes): the page works them out once
// and the sim keeps them in state.world.nodes. The sim decides the rest: what a swing at a node gives (by its purity and
// your pick: endless, never emptied), filling a canister at an oil seep, a spring or any water (hold 5 s), the scanner's
// pulses (radius by its tier, +50 % for one kind with the filter, -25 % in rain, a cooldown per tier), what a pulse finds
// (kept on your map for good, XP for each new node), the scanner upgrades at the survey office and the vehicle scanner
// mast's own pulse every 30 s while someone drives it. Miners and pumps (H14) will sit ON a node: `node.miner` is theirs.
//
//   nodeList(state) · nodeOf(state, id) · nodeKind(data, kind)
//   nodeYield(data, toolId, purity)   units a swing of that pick takes from a node of that purity (tuning tool.*.node.*)
//   scannerTier(p) · scanRadius(data, tier, { filter, rain })   · scanCooldownMs(data, tier)
//   nodesIn(state, at, r, filter?)    the nodes within r of `at` (a kind filter or every kind)
//   provinceHolds(state, land)        the kinds of node really placed in a land (the province card's "May hold")
//   nodeHandlers: mineNode { node } · fillStart { node? | water?: true, at? } · fillStop {} · scan { at?, filter?, rain? } ·
//                 scannerBuy { town, service, tier } · setNodes { nodes } (debug: the tests' own list) ·
//                 grantScanner { tier } (debug)
//   advanceNodes(state, data, now)    fills finish (or stop when you walk off), vehicle masts pulse → events
//   ensureNodes(state)                older players get their scanner fields
import { tune, tuneMs } from './tuning.js';
import { flatDist, validAt, giveItem, scatterDrops } from './drops.js';
import { count, remove } from './bag.js';
import { atService, tierOpen } from './towns.js';
import { gate } from './levels.js';

const RADIUS = { 1: 'scanner.t1.radius', 2: 'scanner.t2.radius', 3: 'scanner.t3.radius' };
const COOLDOWN = { 1: 'scanner.t1.cooldown', 2: 'scanner.t2.cooldown', 3: 'scanner.t3.cooldown' };

export const nodeList = state => state.world.nodes || [];
export const nodeOf = (state, id) => nodeList(state).find(n => n.id === id) || null;
export const nodeKind = (data, kind) => data.nodes.kinds[kind] || null;
export const scannerTier = p => p?.scanner?.tier || 1;

/** Units one swing of this pick takes from a node of this purity (design §5.3: hand 1 · 1 · 2, steel 1 · 2 · 3). */
export function nodeYield(data, toolId, purity) {
  const key = data.items.items[toolId]?.tune;
  if (!key) return 0;
  return Math.floor(tune(data, `${key}.node.${purity}`));
}

export function scanRadius(data, tier, { filter = null, rain = false } = {}) {
  let r = tune(data, RADIUS[tier] || RADIUS[1]);
  if (filter) r *= tune(data, 'scanner.filterBoost');
  if (rain) r *= 1 - tune(data, 'scanner.rainCut');
  return Math.round(r * 10) / 10;
}
export const scanCooldownMs = (data, tier) => tuneMs(data, COOLDOWN[tier] || COOLDOWN[1]);

export function nodesIn(state, at, r, filter = null) {
  return nodeList(state).filter(n => (!filter || n.kind === filter) && flatDist(n.at, at) <= r);
}

/** The kinds of node really placed in a land, in the data's order (the province card lists only these). */
export function provinceHolds(state, data, land) {
  const here = new Set(nodeList(state).filter(n => n.land === land).map(n => n.kind));
  return Object.keys(data.nodes.kinds).filter(k => here.has(k));
}

export function ensureNodes(state) {
  for (const p of Object.values(state.players || {})) {
    p.scanner ||= { tier: 1, readyAt: 0 };
    p.found ||= [];
    if (p.filling === undefined) p.filling = null;
  }
}

/** A pulse from `at`: every node in range marked for its finder; events for the pulse and each new find. */
function pulse(state, data, p, at, radius, filter, from) {
  const seen = nodesIn(state, at, radius, filter).map(n => n.id);
  const found = seen.filter(id => !p.found.includes(id));
  p.found.push(...found);
  const events = [{ type: 'scanned', player: p.id, at: [...at], radius, filter: filter || null, from, seen, found }];
  for (const id of found) { const n = nodeOf(state, id); events.push({ type: 'nodeFound', player: p.id, node: id, kind: n.kind, purity: n.purity }); }
  return events;
}

const fillReach = (data, n) => tune(data, 'reach.use') + (n ? n.r : 0) + 0.5;

export const nodeHandlers = {
  mineNode(state, data, p, cmd, now) {
    const n = nodeOf(state, cmd.node); if (!n) return { refused: 'noNode' };
    const K = nodeKind(data, n.kind);
    if (K.work !== 'mine') return { refused: 'fillHere' };
    if (flatDist(p.at, n.at) > tune(data, 'reach.use') + n.r + 1e-9) return { refused: 'tooFar' };
    const toolId = p.belt.pick, y = toolId ? nodeYield(data, toolId, n.purity) : 0;
    if (!y) return { refused: 'noTool' };
    if (now < p.nextSwingAt - tuneMs(data, 'swing.grace')) return { refused: 'tooSoon' };
    p.nextSwingAt = now + tuneMs(data, `${data.items.items[toolId].tune}.swing`);
    // the goods land at the node's edge toward you (they fly to you like any pick-up)
    const d = Math.max(0.001, flatDist(p.at, n.at)), k = Math.min(1, (n.r + 0.3) / d);
    const at = [n.at[0] + (p.at[0] - n.at[0]) * k, p.at[1], n.at[2] + (p.at[2] - n.at[2]) * k];
    const drops = scatterDrops(state, data, K.item, y, at, 1);
    const events = [{ type: 'mined', player: p.id, node: n.id, item: K.item, n: y, purity: n.purity }];
    for (const dr of drops) events.push({ type: 'dropped', drop: { ...dr } });
    return { events };
  },

  /** Hold Fill: at an oil seep or a spring (`node`), or at any water (`water: true`, the page's probe of the spot). */
  fillStart(state, data, p, cmd, now) {
    if (p.filling) return { refused: 'filling' };
    const n = cmd.node ? nodeOf(state, cmd.node) : null;
    if (cmd.node && !n) return { refused: 'noNode' };
    let item, at;
    if (n) {
      const K = nodeKind(data, n.kind);
      if (K.work !== 'fill') return { refused: 'mineHere' };
      if (flatDist(p.at, n.at) > fillReach(data, n)) return { refused: 'tooFar' };
      item = K.item; at = n.at;
    } else if (cmd.water === true && validAt(cmd.at)) {
      if (flatDist(p.at, cmd.at) > fillReach(data, null)) return { refused: 'tooFar' };
      item = 'water'; at = cmd.at;
    } else return { refused: 'nothingToFill' };
    if (!count(p.bag, 'canister')) return { refused: 'noCanister' };
    p.filling = { node: n ? n.id : null, item, at: [...at], startedAt: now, doneAt: now + tuneMs(data, 'fill.seconds') };
    return { events: [{ type: 'fillStarted', player: p.id, node: p.filling.node, item, doneAt: p.filling.doneAt }] };
  },
  fillStop(state, data, p) {
    if (!p.filling) return { refused: 'notFilling' };
    const f = p.filling; p.filling = null;
    return { events: [{ type: 'fillStopped', player: p.id, node: f.node, why: 'let go' }] };
  },

  scan(state, data, p, cmd, now) {
    if (!p.belt.scanner) return { refused: 'noScanner' };
    const filter = cmd.filter ?? null;
    if (filter !== null) {
      if (!nodeKind(data, filter)) return { refused: 'badFilter' };
      const g = gate(state, data, p, 'scanner', 'filter'); if (g) return g;
    }
    const tier = scannerTier(p);
    if (now < p.scanner.readyAt) return { refused: 'scanCooldown', readyAt: p.scanner.readyAt };
    p.scanner.readyAt = now + scanCooldownMs(data, tier);
    return { events: pulse(state, data, p, p.at, scanRadius(data, tier, { filter, rain: cmd.rain === true }), filter, 'hand') };
  },

  /** The survey office's scanner upgrades (tier 2 at the Landing's tier 3; tier 3, the Lumite lens, at tier 4). */
  scannerBuy(state, data, p, cmd) {
    const r = atService(state, data, p, cmd); if (r.refused) return r;
    const tier = Number(cmd.tier), T = data.nodes.scanner.tiers[String(tier)];
    if (!T || !T.service || T.service !== cmd.service) return { refused: 'badScanner' };
    if (scannerTier(p) >= tier) return { refused: 'scannerHave' };
    if (scannerTier(p) < tier - 1) return { refused: 'scannerOrder' };
    if (!tierOpen(state, T.unlock)) return { refused: 'tierLocked', tier: T.unlock };
    const g = gate(state, data, p, 'scanner', String(tier)); if (g) return g;
    const { credits = 0, ...goods } = T.cost;
    if ((p.credits || 0) < credits) return { refused: 'noCredits', need: credits, have: p.credits || 0 };
    for (const [g2, n] of Object.entries(goods)) if (count(p.bag, g2) < n) return { refused: 'missingGoods', item: g2, need: n, have: count(p.bag, g2) };
    p.credits -= credits;
    for (const [g2, n] of Object.entries(goods)) remove(p.bag, g2, n);
    p.scanner.tier = tier; p.scanner.readyAt = 0;
    return { events: [{ type: 'scannerUpgraded', player: p.id, tier, paid: T.cost }] };
  },

  /** Debug worlds only: a scanner tier (the browser check). */
  grantScanner(state, data, p, cmd) {
    if (!state.debug) return { refused: 'notAllowed' };
    const t = Number(cmd.tier); if (!data.nodes.scanner.tiers[String(t)]) return { refused: 'badScanner' };
    p.scanner.tier = t; p.scanner.readyAt = 0;
    return { events: [{ type: 'scannerUpgraded', player: p.id, tier: t, paid: {} }] };
  },

  /** Debug worlds only: the node list (the tests' own; the page sends the realm's with the world). */
  setNodes(state, data, p, cmd) {
    if (!state.debug) return { refused: 'notAllowed' };
    if (!Array.isArray(cmd.nodes)) return { refused: 'badAmount' };
    state.world.nodes = structuredClone(cmd.nodes);
    return { events: [{ type: 'nodesSet', n: cmd.nodes.length }] };
  },
};

export function advanceNodes(state, data, now) {
  const events = [];
  ensureNodes(state);
  for (const p of Object.values(state.players)) {
    const f = p.filling; if (!f) continue;
    const n = f.node ? nodeOf(state, f.node) : null;
    if (p.dead || flatDist(p.at, f.at) > fillReach(data, n)) { p.filling = null; events.push({ type: 'fillStopped', player: p.id, node: f.node, why: 'moved' }); continue; }
    if (now < f.doneAt) continue;
    p.filling = null;
    if (!count(p.bag, 'canister')) { events.push({ type: 'fillStopped', player: p.id, node: f.node, why: 'canister' }); continue; }
    const units = Math.floor(tune(data, 'fill.units'));
    const left = giveItem(state, data, p, f.item, units);
    events.push({ type: 'filled', player: p.id, node: f.node, item: f.item, n: units - left });
    if (left) { for (const d of scatterDrops(state, data, f.item, left, p.at, 1)) events.push({ type: 'dropped', drop: { ...d } }); events.push({ type: 'bagFull', player: p.id, item: f.item, left }); }
  }
  // vehicle scanner masts: a pulse every pulseEvery seconds while someone drives it (§6.3), for its owner's map
  const M = data.vehicles.modules.scannerMast;
  for (const v of Object.values(state.vehicles || {}).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const m = v.modules.find(x => x.id === 'scannerMast');
    if (!m || !v.driver) { if (v.mastAt != null && !v.driver) v.mastAt = null; continue; }
    const owner = state.players[v.owner]; if (!owner) continue;
    if (v.mastAt == null) v.mastAt = now;                     // the first pulse as you set off
    if (now < v.mastAt) continue;
    v.mastAt = now + M.pulseEvery * 1000;
    events.push(...pulse(state, data, owner, v.at, M.pulse[m.tier - 1], null, v.id));
  }
  return events;
}
