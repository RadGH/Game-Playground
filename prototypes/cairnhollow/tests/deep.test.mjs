// R4b: the Deep Hall under the mountain — its plan, its guards, the vault and its Warden, deepsilver.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { newSim } from './helpers.mjs';
import { KIND, M, S as ST, F, SIZES, setMapSize, W, idx, yOf } from '../js/sim/consts.js';
import { generateWorld, standable } from '../js/sim/world.js';
import { deepBreach, wakeGuardians, openVault } from '../js/sim/deep.js';
import { raise } from '../js/sim/events.js';
import { hurt } from '../js/sim/ai.js';

after(() => setMapSize(40));

test('every map kind and size has a Deep Hall: open floor on the cavern level, ancient stone round it, a sealed vault', () => {
  for (const size of Object.values(SIZES)) for (const kind of ['valley', 'lake', 'volcano']) {
    setMapSize(size);
    const g = generateWorld(11, { kind }), d = g.spots.deep;
    assert.ok(d.hall.length >= 40 && d.vault.length === 12, `${kind} ${size}`);
    for (const c of [...d.hall, ...d.vault]) { assert.equal(g.mat[c], M.AIR); assert.equal(yOf(c), 1); assert.ok(!(g.fkind[c] === F.LAVA && g.fluid[c])); assert.equal(g.mat[c + W * size], M.ANCIENT, 'a ceiling of ancient stone'); }
    assert.equal(g.struct[d.door], ST.VAULT);
    assert.equal(standable(g, d.door), false, 'the seal holds');
    g.vaultOpen = true; assert.equal(standable(g, d.door), true);
    assert.ok(d.silver.length > 5, 'deepsilver round about');
  }
  setMapSize(40);
});

test('the hall waits furnished; breaking in raises its card; sealing it walls the breach', () => {
  const sim = newSim({ seed: 110 }); const S = sim.S, d = S.g.spots.deep;
  const kinds = d.hall.map(c => S.items.get(S.itemAt.get(c))?.kind).filter(Boolean);
  assert.ok(kinds.filter(k => k === 'statue').length >= 3 && kinds.includes('sarcophagus') && kinds.includes('brazier'));
  assert.ok(d.vault.some(c => S.items.get(S.itemAt.get(c))?.kind === 'chest_gold'));
  assert.equal(sim.command({ type: 'place', kind: 'chest_gold', cell: S.g.spots.wagon + 2 }).ok !== undefined, true);
  // a miner digs the ancient stone beside the hall
  const wall = d.ring.find(c => [1, -1, W, -W].some(k => d.hall.includes(c + k)));
  S.g.mat[wall] = M.AIR;
  assert.ok(deepBreach(S, wall, M.ANCIENT, S.people[0], raise));
  const card = S.cards.find(c => c.ev === 'deep'); assert.ok(card);
  sim.command({ type: 'choose', card: card.id, choice: 'seal' });
  assert.ok(S.orders.some(o => o.type === 'wall' && o.cell === wall) && !S.deepOpen);
});

test('the guards rise; the vault opens only once they are beaten; the Warden falls and the treasure is the town\'s', () => {
  const sim = newSim({ seed: 111, mode: 'normal' }); const S = sim.S, d = S.g.spots.deep;
  S.deepOpen = true;
  const guards = wakeGuardians(S, 3);
  assert.ok(guards.every(g => g.kind === KIND.LURKER && g.deep && d.hall.includes(g.cell)));
  assert.match(openVault(S).why, /guards still stand/);
  for (const g of guards) g.gone = true;
  const gold = S.stock.gold, fame = S.fame;
  assert.ok(openVault(S).ok && S.g.vaultOpen);
  const warden = S.people.find(p => p.warden);
  assert.ok(warden && d.vault.includes(warden.cell) && warden.model === 'ogre');
  hurt(S, warden, 999, S.people[0]);
  assert.ok(warden.gone && S.vaultClaimed);
  assert.equal(S.stock.gold, gold + 20);
  assert.ok(S.fame >= fame + 12);
  const crown = S.artefacts.find(a => a.kind === 'crown'), hammer = S.artefacts.find(a => a.kind === 'warhammer');
  assert.ok(crown?.shown && hammer?.shown && hammer.material === 'deepsilver');
  assert.ok(S.victories.some(v => v.what === 'Deep Warden'));
});

test('deepsilver: dug for the stores; a smith with it makes masterworks three times as often; a save keeps the deep', async () => {
  const { maybeMasterwork } = await import('../js/sim/artefacts.js');
  const sim = newSim({ seed: 112 }); const S = sim.S, d = S.g.spots.deep;
  const count = () => { let n = 0; for (let k = 0; k < 600; k++) { const p = S.people[1]; p.heirloom = 0; if (maybeMasterwork(S, p, 'smith')) n++; } return n; };
  S.people[1].skills.crafting = 7;
  S.stock.deepsilver = 0; const plain = count();
  S.stock.deepsilver = 1e6; const silver = count();
  assert.ok(silver > plain * 1.8, `${plain} → ${silver}`);
  S.deepOpen = true; S.g.vaultOpen = true;
  const sv = JSON.parse(JSON.stringify(sim.save())); sim.load(sv);
  assert.ok(sim.S.deepOpen && sim.S.g.vaultOpen && sim.full().S.g.spots.deep.door === d.door);
});
