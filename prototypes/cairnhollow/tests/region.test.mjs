// R4c: the region map and a second settlement — sites, who may go, emigrating, founding, sister towns, wagons.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, loadData, tuning } from './helpers.mjs';
import { createSim } from '../js/sim/sim.js';
import { regionSites, canFound } from '../js/sim/region.js';
import { KIND, setMapSize } from '../js/sim/consts.js';
import { makeArtefact } from '../js/sim/artefacts.js';
import { makeChild } from '../js/sim/life.js';
import { createRegions } from '../js/client/region.js';

after(() => setMapSize(40));
const grow = (sim, n) => { for (let k = 0; k < n; k++) sim.S.makeNewcomer({}); };

test('the region: the home valley in the middle, six named sites around it, the same every time', () => {
  const a = regionSites(77, { kind: 'lake', size: 52, name: 'Testhold' }), b = regionSites(77, { kind: 'lake', size: 52, name: 'Testhold' });
  assert.deepEqual(a, b);
  assert.equal(a.length, 7); assert.ok(a[0].home && a[0].kind === 'lake' && a[0].name === 'Testhold');
  assert.equal(new Set(a.map(s => s.name)).size, 7, 'names unique');
  for (const s of a.slice(1)) { assert.ok(s.x >= 0 && s.x <= 100 && s.y >= 0 && s.y <= 64, `${s.name} on the map`); assert.ok(['valley', 'lake', 'volcano'].includes(s.kind)); assert.ok(Math.hypot(s.x - 50, s.y - 32) > 12); assert.doesNotMatch(s.name, /ember|veil/i); }
});

test('only a village with ten grown townsfolk may send settlers; three to eight go, six stay', () => {
  const sim = newSim({ seed: 120 }); const S = sim.S;
  assert.match(canFound(S), /village/);
  S.bestRank = 2; assert.match(canFound(S), /10 grown/);
  grow(sim, 6); assert.equal(canFound(S), '');
  assert.match(canFound(S, { towns: [1, 2, 3] }), /Three settlements/);
  const ids = S.people.filter(p => p.kind === KIND.CITIZEN).map(p => p.id);
  assert.match(sim.command({ type: 'emigrate', ids: ids.slice(0, 2) }).why, /three/);
  assert.match(sim.command({ type: 'emigrate', ids: ids.slice(0, 9) }).why, /Eight|six/);
  assert.match(sim.command({ type: 'emigrate', ids: ids.slice(0, 4), stock: { wood: 1e6 } }).why, /stores/);
});

test('settlers leave with their families, supplies and treasures; the new town starts with exactly them', () => {
  const sim = newSim({ seed: 121 }); const S = sim.S;
  S.bestRank = 2; grow(sim, 6);
  const C = S.people.filter(p => p.kind === KIND.CITIZEN);
  const [a, b] = [C.find(p => p.sex === 'female'), C.find(p => p.sex === 'male')];
  a.partner = b.id; b.partner = a.id; a.married = b.married = true;
  const kid = makeChild(S, a, b);
  const art = makeArtefact(S, { maker: a, job: 'craft', skill: 8 });
  const third = C.find(p => p !== a && p !== b);
  a.rel[third.id] = { warmth: 40, talks: 2, love: 0 };
  const wood = S.stock.wood;
  const res = sim.command({ type: 'emigrate', ids: [a.id, b.id, third.id], stock: { wood: 10, meals: 5 }, site: 'Stonemere' });
  assert.ok(res.ok, res.why);
  assert.equal(res.people.length, 4, 'the child went with both parents');
  assert.ok([a, b, third, kid].every(p => p.gone && p.emigrated));
  assert.equal(S.stock.wood, wood - 10);
  assert.ok(art.lost && res.arts.length === 1);
  assert.ok(S.log.some(l => /set off with 10 wood, 5 meals to found Stonemere/.test(l.text)));
  // the new settlement
  const sim2 = createSim(loadData(), tuning());
  sim2.newGame({ seed: 555, race: S.race, mode: 'calm', name: 'Stonemere', size: 40, kind: 'lake', founders: res.people, stock: res.stock, arts: res.arts, region: { id: 'r1', site: 3 } });
  const T = sim2.S, P = T.people.filter(p => p.kind === KIND.CITIZEN);
  assert.equal(P.length, 4);
  assert.deepEqual(P.map(p => p.name).sort(), [a, b, third, kid].map(p => p.name).sort());
  const a2 = P.find(p => p.name === a.name), b2 = P.find(p => p.name === b.name), k2 = P.find(p => p.name === kid.name), t2 = P.find(p => p.name === third.name);
  assert.equal(a2.partner, b2.id); assert.ok(a2.married);
  assert.deepEqual(k2.parents.sort(), [a2.id, b2.id].sort());
  assert.equal(a2.rel[t2.id].warmth, 40, 'friendships come along');
  assert.ok(a2.thoughts.some(t => t.id === 'pioneer'));
  assert.ok(T.stock.wood >= 10 && T.region.id === 'r1');
  const art2 = T.artefacts[0]; assert.equal(art2.owner, a2.id); assert.equal(a2.heirloom, art2.id);
  assert.match(art2.story.at(-1).text, /Carried to Stonemere/);
});

test('sister towns spread each other\'s fame; a wagon of supplies leaves one store and arrives in the other', () => {
  const sim = newSim({ seed: 122 }); const S = sim.S;
  sim.command({ type: 'setRegion', id: 'r9', site: 0, sisters: 2, towns: 3 });
  S.fame = 30; const f0 = S.fame; S.day = 3.99; sim.step(); sim.step();
  for (let k = 0; k < 3000 && Math.floor(S.day) < 4; k++) sim.step();
  assert.ok(S.fame > f0 - 0.5 + 0.5, `fame ${f0} → ${S.fame}`);
  const meals = S.stock.meals;
  assert.ok(sim.command({ type: 'ship', stock: { meals: 10 }, to: 'Stonemere' }).ok);
  assert.equal(S.stock.meals, meals - 10);
  // the page's region record delivers it to the other town
  const mem = new Map(), store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
  const rg = createRegions(store);
  const r = { id: 'r9', seed: 1, sites: [], towns: [{ site: 0, slot: 'a' }, { site: 2, slot: 'b' }], shipments: [{ toSlot: 'b', stock: { meals: 10 }, day: 4 }, { toSlot: 'b', stock: { meals: 5, wood: 3 }, day: 5 }] };
  rg.save(r);
  assert.deepEqual(rg.deliver(rg.get('r9'), 'b'), { meals: 15, wood: 3 });
  assert.equal(rg.deliver(rg.get('r9'), 'b'), null, 'delivered once');
  const sv = JSON.parse(JSON.stringify(sim.save())); sim.load(sv);
  assert.equal(sim.S.region.id, 'r9'); assert.equal(sim.S.sisters, 2);
});
