// Round 4 (owner 2026-11-13): tier ore pays for lower-tier costs ("ferrite is nowhere in a danger 3 zone"), outposts
// take the system's ore or better, and the economy / combat retune (tools/econ.mjs, tools/combat-sim.mjs).
// Run: node --test prototypes/voidwright/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { planPay, payMats, subsFor, shortText, haveFor } from '../js/sim/mats.js';
import { MATERIALS, matOf, matTier } from '../js/data/types.js';
import { foundCost, cannotFound, found } from '../js/sim/colony.js';
import { missing as craftMissing } from '../js/sim/craft.js';
import { rollLoot, itemValue, listValue, SELL_SHARE } from '../js/sim/loot.js';
import { MISSION_PAY } from '../js/sim/missions.js';
import { WARP_CORES, spawnGroup } from '../js/sim/galaxy.js';
import { createWorld } from '../js/sim/world.js';
import { rng } from '../js/core/math.js';
import { BLOCKS } from '../js/data/blocks.js';

test('better ore of the same kind stands in for cheaper ore, one for one; rock only for rock', () => {
  // the frame's Ferrite can be paid in the Titanium you mine at danger 3
  const p = planPay({ titanium: 10, rock: 5 }, BLOCKS.frame.cost.mats);
  assert.ok(p.ok); assert.equal(p.take.titanium, BLOCKS.frame.cost.mats.ferrite); assert.equal(p.take.rock, BLOCKS.frame.cost.mats.rock);
  // never downwards: Ferrite does not pay for Titanium, and Titanium never pays for rock
  assert.equal(planPay({ ferrite: 99 }, { titanium: 1 }).ok, false);
  assert.equal(planPay({ titanium: 99 }, { rock: 1 }).ok, false);
  // never across kinds: an energy ore does not pay for a structural one
  assert.equal(planPay({ cobalt: 99 }, { ferrite: 1 }).ok, false);
  // the exact ore goes first, then the cheapest stand-in, so the hold keeps its best
  const q = planPay({ ferrite: 2, titanium: 5, iridium: 5 }, { ferrite: 4 });
  assert.deepEqual(q.take, { ferrite: 2, titanium: 2 });
  // every stand-in is the same role and tier or higher
  for (const m of Object.keys(MATERIALS)) for (const s of subsFor(m).slice(1)) {
    assert.equal(MATERIALS[s].role, MATERIALS[m].role); assert.ok(MATERIALS[s].tier >= MATERIALS[m].tier);
  }
});

test('higher-tier needs are paid first, so a shared stand-in is not spent on the cheap one', () => {
  // 3 Titanium in the hold, a cost of 2 Ferrite + 3 Titanium, plus 2 Ferrite on hand: must work
  const p = planPay({ titanium: 3, ferrite: 2 }, { ferrite: 2, titanium: 3 });
  assert.ok(p.ok, JSON.stringify(p));
});

test('payMats takes nothing when short; refunds come back', () => {
  const G = { cargo: { titanium: 1 } };
  assert.equal(payMats(G, { ferrite: 3 }), null); assert.deepEqual(G.cargo, { titanium: 1 });
  const H = { cargo: { ferrite: 1 } };
  assert.ok(payMats(H, { ferrite: 3, carbon: -2 }) === null);   // a refund of carbon does not pay for ferrite
  const K = { cargo: { titanium: 4 } };
  payMats(K, { ferrite: 3, rock: -5 }); assert.deepEqual(K.cargo, { titanium: 1, rock: 5 });
  assert.match(shortText({}, { ferrite: 2 })[0], /2 more Ferrite \(or better structural ore\)/);
  assert.equal(haveFor({ ferrite: 1, titanium: 2, cobalt: 9 }, 'ferrite'), 3);
});

test('outposts at danger 3 ask for that tier\'s ore, and better ore also pays', () => {
  const c3 = foundCost(3);
  assert.ok(!('ferrite' in c3.mats), 'no Ferrite at danger 3'); assert.ok(matOf('structural', matTier(3)) in c3.mats);
  const G = { credits: 1e6, unlocked: { colonies: true }, colonies: [], playTime: 0, seed: 1, cargo: { iridium: 200, helium3: 200, rock: 200 } };
  assert.equal(cannotFound(G, 5, { id: 1 }, 3), null, 'tier III ore pays for a tier II outpost');
  const res = found(G, { id: 5, tier: 3, name: 'X' }, { id: 1, name: 'P', ores: [] });
  assert.ok(res.colony); assert.ok(G.cargo.iridium < 200 && G.cargo.helium3 < 200);
  // but lower-tier ore never pays for a deeper outpost
  const L = { credits: 1e6, unlocked: { colonies: true }, colonies: [], cargo: { ferrite: 999, carbon: 999, rock: 999 } };
  assert.match(cannotFound(L, 5, { id: 1 }, 5), /Needs/);
});

test('crafting accepts stand-ins too', () => {
  const G = { credits: 1e6, cargo: { titanium: 50 } };
  assert.deepEqual(craftMissing(G, { mats: { ferrite: 10 }, cr: 0 }), []);
});

test('late loot no longer floods the economy: ore from a big wreck is a few piles, not dozens', () => {
  const r = rng(7); let ore = 0, parts = 0; const N = 40;
  for (let i = 0; i < N; i++) for (const l of rollLoot(r, { tier: 9, faction: 'kharr', cls: 'cruiser' })) {
    if (l.kind === 'mat') ore += MATERIALS[l.mat].price * l.n; if (l.kind === 'item') parts++;
  }
  assert.ok(ore / N < 60000, `ore per cruiser ${Math.round(ore / N)}`);
  assert.ok(parts / N < 4, `parts per cruiser ${parts / N}`);
});

test('shops pay a share of the list price; buying a part costs the list price', () => {
  const it = { block: 'pulse_laser', rarity: 'rare' };
  assert.equal(itemValue(it), Math.round(listValue(it) * SELL_SHARE));
  assert.ok(itemValue(it) < listValue(it));
});

test('jobs pay more the further in, and warp cores cost more mid and late', () => {
  assert.ok(MISSION_PAY(5) > MISSION_PAY(2) * 3);
  for (let i = 2; i < WARP_CORES.length; i++) assert.ok(WARP_CORES[i].cr >= WARP_CORES[i - 1].cr * 3, WARP_CORES[i].name);
});

test('roaming packs are mostly two ships, never more than four', () => {
  for (const tier of [2, 5, 9]) {
    let sum = 0, max = 0; const N = 60;
    for (let k = 0; k < N; k++) {
      const w = createWorld({ seed: k + 1, game: { credits: 0, cargo: {}, goods: {}, parts: [], rep: {} } });
      const g = spawnGroup(w, { x: 0, y: 0 }, 'redfang', tier, rng(k * 13 + tier), 'pack');
      sum += g.length; max = Math.max(max, g.length);
    }
    assert.ok(max <= 4, `danger ${tier} max ${max}`); assert.ok(sum / N < 3, `danger ${tier} avg ${sum / N}`);
  }
});
