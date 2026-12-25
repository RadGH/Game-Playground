// R4a: sieges with siege engines — the card, the ram at the gate, the catapult, ballistas, the end of a siege.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run } from './helpers.mjs';
import { KIND, M, S as ST, W, idx, xOf, yOf, zOf } from '../js/sim/consts.js';
import { siegeReady, siegeSize, cellHp, damageCell, manBallista, ENGINES } from '../js/sim/siege.js';
import { standable } from '../js/sim/world.js';

test('a siege needs a known town; the card offers tribute or a defence at dawn; calm brings no catapult', () => {
  const sim = newSim({ seed: 100, mode: 'normal' }); const S = sim.S;
  S.day = 10; S.fame = 50; assert.equal(siegeReady(S), false, 'not before day 18');
  S.day = 20; S.fame = 10; assert.equal(siegeReady(S), false, 'not before fame 35');
  S.fame = 40; assert.ok(siegeReady(S));
  S.day = 32; assert.deepEqual(siegeSize(S).engines, ['ram', 'catapult']);
  const calm = newSim({ seed: 100, mode: 'calm' }).S; calm.day = 32; assert.deepEqual(siegeSize(calm).engines, ['ram']);
});

test('gates and walls have hit points; at nothing they break open', () => {
  const sim = newSim({ seed: 101 }); const S = sim.S;
  const c = S.g.spots.wagon + 3;
  S.g.struct[c] = ST.GATE;
  assert.equal(cellHp(S, c), 60);
  assert.equal(damageCell(S, S.siegeApi, c, 30, 'battering ram'), false);
  assert.equal(cellHp(S, c), 30);
  assert.equal(damageCell(S, S.siegeApi, c, 30, 'battering ram'), true);
  assert.equal(S.g.struct[c], ST.NONE);
  assert.ok(S.log.some(l => /broke through the gate/.test(l.text)));
  const w = S.g.spots.wagon + 4; S.g.mat[w] = M.TIMBER;
  damageCell(S, S.siegeApi, w, 99, 'catapult stone');
  assert.equal(S.g.mat[w], M.AIR);
});

test('the ram rolls to a gate and beats it down; a manned ballista shoots engines; the siege ends with the engines left behind', () => {
  const sim = newSim({ seed: 102, mode: 'normal' }); const S = sim.S;
  // a gate on the road east of the wagon
  const w = S.g.spots.wagon; let gate = -1;
  for (let k = 3; k < 12 && gate < 0; k++) { const c = w + k; if (standable(S.g, c, S.treeAt) && standable(S.g, c + 1, S.treeAt)) gate = c; }
  S.g.struct[gate] = ST.GATE;
  sim.command({ type: 'siegeNow', n: 3, engines: ['ram'] });
  const ram = S.people.find(p => p.kind === KIND.ENGINE);
  assert.ok(ram && ram.hp === ENGINES.ram.hp);
  for (const p of S.people) if (p.kind === KIND.RAIDER) { p.task = { type: 'idle', t: 1e9 }; p.path = null; p.cell = p.from; }   // the fighters wait at the camp: only the ram this time
  const hpBefore = () => cellHp(S, gate);
  let broke = false;
  for (let k = 0; k < 20000 && !broke; k++) { sim.step(); broke = S.log.some(l => /broke through/.test(l.text)); }
  assert.ok(broke, 'the ram broke something open');
  void hpBefore;
  // a ballista and a soldier beside it
  const sim2 = newSim({ seed: 103, mode: 'normal' }); const S2 = sim2.S;
  const c = S2.g.spots.wagon + 2;
  sim2.command({ type: 'place', kind: 'ballista', cell: c }); const it = S2.items.get(S2.itemAt.get(c)); it.built = true;
  sim2.command({ type: 'siegeNow', n: 2, engines: ['ram'] });
  const e = S2.people.find(p => p.kind === KIND.ENGINE); e.cell = c + 8;
  const soldier = S2.people.find(p => p.kind === KIND.CITIZEN); soldier.cell = c; soldier.cool = 0;
  let shots = 0; for (let k = 0; k < 40; k++) { soldier.cool = 0; if (manBallista(S2, soldier, it)) shots++; if (e.gone) break; }
  assert.ok(shots > 0 && e.gone, 'bolts smashed the ram');
  assert.ok(S2.log.some(l => /battering ram is smashed/.test(l.text)));
});

test('a warband that flees leaves its engines; breaking a siege is a victory to remember', async () => {
  const { memories } = await import('../js/sim/monuments.js');
  const sim = newSim({ seed: 104, mode: 'calm' }); const S = sim.S;
  sim.command({ type: 'siegeNow', n: 3, engines: ['ram'] });
  const wood = S.stock.wood;
  for (const p of S.people) if (p.kind === KIND.RAIDER) { p.down = 500; }
  for (let k = 0; k < 200 && S.threat; k++) sim.step();
  for (const p of S.people) if (p.kind === KIND.RAIDER) p.gone = true;
  for (let k = 0; k < 200 && S.threat; k++) sim.step();
  assert.equal(S.threat, false);
  assert.ok(S.stock.wood >= wood + 8, 'the ram broken up for wood');
  assert.ok(S.log.some(l => /siege is broken/.test(l.text)));
  assert.ok(memories(S).some(m => /siege broken/.test(m.label)));
  assert.ok(S.people.some(p => p.thoughts.some(t => t.id === 'siege_won')));
});

test('the siege card: defend sets the dawn attack and shuts the gate; a save keeps it', () => {
  const sim = newSim({ seed: 105, mode: 'normal' }); const S = sim.S;
  S.day = 25; S.fame = 50;
  assert.ok(sim.command({ type: 'story', ev: 'siege' }).ok);
  const card = S.cards.find(c => c.ev === 'siege');
  assert.match(card.text, /warband of \d+ warriors and a battering ram/);
  assert.match(card.choices[1].label, /Pay the tribute \(\d+ coins\)/);
  sim.command({ type: 'choose', card: card.id, choice: 'defend' });
  assert.ok(S.pendingSiege && S.g.gateShut);
  const sv = JSON.parse(JSON.stringify(sim.save())); sim.load(sv);
  assert.ok(sim.S.pendingSiege);
  sim.S.day = sim.S.pendingSiege.at; sim.step();
  assert.ok(sim.S.people.some(p => p.kind === KIND.ENGINE) && sim.S.siegeCamp);
});
