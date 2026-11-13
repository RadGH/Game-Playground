// Parts hold > Ships (owner 2026-11-13): switch to any of your ships and choose mercenary pilots from anywhere.
// sim/mercs.js switchShip: the old flagship goes to the hangar, your crew moves with you (bunks permitting),
// a merc flying the new ship swaps seats when they can fly your old one, wrecked ships and over-full holds refuse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../js/sim/state.js';
import { buildPremade, generateShip } from '../js/sim/shipgen.js';
import { gridToJSON } from '../js/sim/grid.js';
import { rng } from '../js/core/math.js';
import { rollMerc, hire, assign, switchShip, mercFlying, syncMercs, shipNeeds } from '../js/sim/mercs.js';
import { PREMADES } from '../js/data/hulls.js';

const rec = (id, extra = {}) => { const b = buildPremade(id); return { design: id, cls: b.cls, name: b.name, grid: gridToJSON(b.grid), crew: 0, ...extra }; };
const merc = grade => { const r = rng(grade * 77); let m; for (let i = 0; i < 400; i++) { m = rollMerc(r, grade * 2, 'sw' + grade + '.' + i); if (m.grade === grade) break; } return m; };
const small = PREMADES.find(p => p.cls === 'corvette' && !p.start)?.id || PREMADES.find(p => !p.start).id;

test('switching: old flagship to the hangar, crew comes along', () => {
  const G = newGame({ seed: 3 }); G.credits = 1e7;
  G.ship.crew = 4; const startName = G.ship.name;
  const r = rec(small); G.hangar.push(r);
  const out = switchShip(G, r);
  assert.ok(!out.why, out.why);
  assert.equal(G.ship, r);
  assert.equal(G.hangar[0].name, startName, 'old flagship waits in the hangar');
  const cap = shipNeeds(r).crewCap;
  assert.equal(r.crew, Math.min(4, cap), 'your crew moved with you');
  assert.equal(G.hangar[0].crew, 4 - Math.min(4, cap), 'only the crew without bunks stayed behind');
});

test('switching refuses a wrecked ship and a hold that does not fit', () => {
  const G = newGame({ seed: 3 });
  const r = rec(small, { wrecked: true }); G.hangar.push(r);
  assert.match(switchShip(G, r).why, /Wrecked/);
  r.wrecked = false;
  assert.match(switchShip(G, r, { cargoCap: 10, cargoUsed: 50 }).why, /Holds only 10/);
  assert.notEqual(G.ship, r, 'nothing changed on a refusal');
});

test('switching into a merc\'s ship: they take your old ship when they can fly it', () => {
  const G = newGame({ seed: 3 }); G.credits = 1e7;
  const m = merc(2); assert.equal(hire(G, m), null);
  const r = rec(small); G.hangar.push(r); assert.equal(assign(G, m.id, r), null);
  const oldShip = G.ship;
  const out = switchShip(G, r);
  assert.ok(!out.why);
  const me = G.mercs[0];
  assert.equal(mercFlying(G, oldShip)?.id, me.id, 'the merc swapped seats');
  assert.ok(out.notes.some(n => n.includes('takes over')));
  assert.deepEqual(syncMercs(G), [], 'links stay honest: nobody flies your flagship');
});

test('switching into a merc\'s ship: a merc who cannot fly your old ship waits for one', () => {
  const G = newGame({ seed: 3 }); G.credits = 1e7;
  const m = merc(1); hire(G, m);
  const r = rec(small); G.hangar.push(r);
  G.mercs[0].pilot = { cpu: 1e6, crew: 1e6 }; assign(G, m.id, r);
  // make the old flagship too much for them
  const big = generateShip(rng(9), { cls: 'cruiser', faction: 'pirates' });
  G.ship = { design: null, cls: big.cls, name: 'Big one', grid: gridToJSON(big.grid), crew: 10 };
  G.mercs[0].pilot = { cpu: shipNeeds(r).cpu, crew: shipNeeds(r).crew };
  const out = switchShip(G, r);
  assert.ok(!out.why);
  assert.equal(G.mercs[0].ship, null);
  assert.ok(out.notes.some(n => n.includes('waits for another ship')));
});
