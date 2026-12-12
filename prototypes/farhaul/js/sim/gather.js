// Farhaul — chopping trees and picking rock piles (docs/haulroad.md §5.2, §5.3). PURE (changes the state it is given).
// The realm (Realm Kit + Tree Kit) owns where trees and piles stand and a tree's hit points; the page sends them with
// the command, the sim keeps the damage, the felled list, each pile's units left and the yield.
//
//   logsFor(data, hp)                 logs from a felled tree: ceil(HP ÷ tree.hpPerLog), at least 1
//   toolStats(data, toolId)           { damage, yield, swingMs } of a gathering tool (tuning tool.<name>.*)
//   pileSize(state, data, pileId)     how many units a fresh pile holds (24–48, from the world seed and the pile's id)
//   pileLeft(state, data, pileId)     units left in a pile now (a full fresh pile when untouched)
//   chop(state, data, player, cmd, now)   → { events } or { refused }
//   mine(state, data, player, cmd, now)   → { events } or { refused }
//   regrowPiles(state, data, now)     emptied piles whose time is up come back full → events
import { itemOf, pileOf } from './items.js';
import { tune, tuneMs, tuneMinutesMs } from './tuning.js';
import { createRng, hashSeed } from './rng.js';
import { flatDist, validAt, scatterDrops } from './drops.js';

const EPS = 1e-9;

export const logsFor = (data, hp) => Math.max(1, Math.ceil(hp / tune(data, 'tree.hpPerLog') - EPS));

export function toolStats(data, toolId) {
  const key = itemOf(data, toolId)?.tune;
  if (!key) return null;
  const has = k => { const e = data.tuning[`${key}.${k}`]; return e != null; };
  return {
    damage: has('damage') ? tune(data, `${key}.damage`) : 0,
    yield: has('yield') ? Math.floor(tune(data, `${key}.yield`)) : 0,
    swingMs: tuneMs(data, `${key}.swing`),
  };
}

export function pileSize(state, data, pileId) {
  const lo = Math.floor(tune(data, 'pile.minUnits')), hi = Math.max(lo, Math.floor(tune(data, 'pile.maxUnits')));
  return createRng(hashSeed(state.world.seed, 'pile', pileId)).int(lo, hi);
}

export function pileLeft(state, data, pileId) {
  const p = state.piles[pileId];
  return p ? p.left : pileSize(state, data, pileId);
}

/** Shared checks for a swing at something standing at `at` with radius `radius`. */
function swingCheck(data, player, cmd, now, tool) {
  if (!validAt(cmd.at)) return 'badPosition';
  const radius = typeof cmd.radius === 'number' && cmd.radius >= 0 ? cmd.radius : 0;
  if (flatDist(player.at, cmd.at) > tune(data, 'reach.use') + radius + EPS) return 'tooFar';
  if (!tool) return 'noTool';
  if (now < player.nextSwingAt - tuneMs(data, 'swing.grace')) return 'tooSoon';
  return null;
}

export function chop(state, data, player, cmd, now) {
  const id = cmd.tree;
  if (typeof id !== 'string' || !id || !(typeof cmd.hp === 'number' && cmd.hp > 0 && Number.isFinite(cmd.hp))) return { refused: 'badTree' };
  if (state.felled.includes(id)) return { refused: 'gone' };
  const toolId = player.belt.axe;
  const stats = toolId ? toolStats(data, toolId) : null;
  const bad = swingCheck(data, player, cmd, now, stats && stats.damage > 0 ? stats : null);
  if (bad) return { refused: bad };

  player.nextSwingAt = now + stats.swingMs;
  const tree = state.trees[id] || (state.trees[id] = { damage: 0 });
  tree.damage = Math.round((tree.damage + stats.damage) * 1000) / 1000;
  const events = [{ type: 'chopped', player: player.id, tree: id, damage: tree.damage, hp: cmd.hp }];
  if (tree.damage + EPS >= cmd.hp) {
    delete state.trees[id];
    state.felled.push(id);
    const logs = logsFor(data, cmd.hp);
    const drops = scatterDrops(state, data, 'log', logs, cmd.at, logs);
    events.push({ type: 'felled', player: player.id, tree: id, logs, drops: drops.map(d => d.id) });
    for (const d of drops) events.push({ type: 'dropped', drop: { ...d } });
  }
  return { events };
}

export function mine(state, data, player, cmd, now) {
  const id = cmd.pile;
  const kind = pileOf(data, cmd.kind);
  if (typeof id !== 'string' || !id || !kind) return { refused: 'badPile' };
  const existing = state.piles[id];
  if (existing && existing.kind !== cmd.kind) return { refused: 'badPile' };
  if (existing && existing.left <= 0) return { refused: 'gone' };
  const toolId = player.belt.pick;
  const stats = toolId ? toolStats(data, toolId) : null;
  const bad = swingCheck(data, player, cmd, now, stats && stats.yield > 0 ? stats : null);
  if (bad) return { refused: bad };

  player.nextSwingAt = now + stats.swingMs;
  const pile = existing || (state.piles[id] = { kind: cmd.kind, size: pileSize(state, data, id), left: 0, emptiedAt: null });
  if (!existing) pile.left = pile.size;
  const n = Math.min(stats.yield, pile.left);
  pile.left -= n;
  const drops = scatterDrops(state, data, kind.item, n, cmd.at, 1);
  const events = [{ type: 'mined', player: player.id, pile: id, item: kind.item, n, left: pile.left }];
  for (const d of drops) events.push({ type: 'dropped', drop: { ...d } });
  if (pile.left <= 0) {
    pile.emptiedAt = now;
    events.push({ type: 'pileEmptied', pile: id, regrowsAt: now + tuneMinutesMs(data, 'pile.regrowMinutes') });
  }
  return { events };
}

export function regrowPiles(state, data, now) {
  const events = [];
  const wait = tuneMinutesMs(data, 'pile.regrowMinutes');
  for (const [id, p] of Object.entries(state.piles)) {
    if (p.left <= 0 && p.emptiedAt != null && now >= p.emptiedAt + wait) {
      delete state.piles[id];   // an untouched pile is a full one: nothing to keep
      events.push({ type: 'pileRegrown', pile: id });
    }
  }
  return events;
}
