import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRealm } from '../../js/sim/realm.js';
import { loadContent } from '../../js/sim/content.js';
import { act } from '../../js/sim/world.js';
import { newCharacter } from '../../js/rules/character.js';

const base = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const Z = (id, extra) => ({ id, name: id, levels: [1, 2], table: 'saltgrass_shore', bounds: [-40, -40, 40, 40], props: [], spawns: [], chests: [], ...extra });
const content = { ...base, acts: [{ nodes: [{ id: 'brightwater', kind: 'town' }, { id: 'one', kind: 'zone' }, { id: 'two', kind: 'zone' }] }],
  zones: {
    brightwater: Z('brightwater', { markers: [{ kind: 'start', x: 0, z: 0 }, { kind: 'waypoint', id: 'brightwater', x: 0, z: 5 }, { kind: 'portal', to: 'one', x: 10, z: 0 }, { kind: 'portal', to: 'two', x: -10, z: 0 }] }),
    one: Z('one', { markers: [{ kind: 'start', x: 0, z: 30 }, { kind: 'waypoint', id: 'one', x: 0, z: 0 }, { kind: 'exit', to: 'two', x: 0, z: -35 }], spawns: [{ x: 20, z: 20, level: 1 }] }),
    two: Z('two', { markers: [{ kind: 'start', x: 0, z: 30 }, { kind: 'exit', to: 'one', x: 0, z: 35 }, { kind: 'waypoint', id: 'two', x: 0, z: 0 }] }),
  } };
const at = (R, pid) => { const w = R.worldOf(pid), p = w.players.get(pid); return [w.area.id, p]; };

test('heroes start in town; party members can be in different areas', () => {
  const R = createRealm({ seed: 1, content }); R.join('a', newCharacter({})); R.join('b', newCharacter({}));
  assert.equal(at(R, 'a')[0], 'brightwater');
  const [, a] = at(R, 'a'); a.x = 10; a.z = 0;
  assert.ok(R.travel('a', { via: 'portal', to: 'one' }).ok); assert.equal(at(R, 'a')[0], 'one'); assert.equal(at(R, 'b')[0], 'brightwater');
  R.step(); assert.equal(R.worlds.get('one').players.size, 1);
});
test('portals open only to unlocked zones; an exit unlocks the next', () => {
  const R = createRealm({ seed: 2, content }); R.join('a', newCharacter({}));
  let [, a] = at(R, 'a'); a.x = -10; a.z = 0;
  assert.match(R.travel('a', { via: 'portal', to: 'two' }).err, /not open/);
  a.x = 10; R.travel('a', { via: 'portal', to: 'one' }); [, a] = at(R, 'a');
  a.x = 0; a.z = -34; assert.ok(R.travel('a', { via: 'exit', to: 'two' }).ok);
  [, a] = at(R, 'a'); assert.equal(at(R, 'a')[0], 'two'); assert.ok(a.char.unlocked.includes('two'));
  assert.ok(Math.hypot(a.x - 0, a.z - 35) < 5, 'arrived at the exit that leads back');
});
test('waypoints are found by walking onto them and then take you there', () => {
  const R = createRealm({ seed: 3, content }); R.join('a', newCharacter({}));
  let [, a] = at(R, 'a'); a.x = 10; R.travel('a', { via: 'portal', to: 'one' }); [, a] = at(R, 'a');
  a.x = 0; a.z = 1; for (let i = 0; i < 12; i++) R.step();
  assert.ok(a.char.waypoints.includes('one'));
  assert.ok(R.travel('a', { via: 'waypoint', to: 'brightwater' }).ok); [, a] = at(R, 'a');
  assert.match(R.travel('a', { via: 'waypoint', to: 'two' }).err, /haven't found/);
  assert.ok(R.travel('a', { via: 'waypoint', to: 'one' }).ok);
});
test('the recall portal: to town from anywhere, then back to the same spot', () => {
  const R = createRealm({ seed: 4, content }); R.join('a', newCharacter({}));
  let [, a] = at(R, 'a'); a.x = 10; R.travel('a', { via: 'portal', to: 'one' }); [, a] = at(R, 'a');
  a.x = 13.5; a.z = -7.25;
  assert.ok(R.travel('a', { via: 'recall' }).ok); assert.equal(at(R, 'a')[0], 'brightwater');
  [, a] = at(R, 'a'); assert.deepEqual(a.char.recall, { area: 'one', x: 13.5, z: -7.25 });
  assert.ok(R.travel('a', { via: 'recall' }).ok); [, a] = at(R, 'a');
  assert.equal(at(R, 'a')[0], 'one'); assert.equal(a.x, 13.5); assert.equal(a.char.recall, null);
});
test('monsters stay dead in an area for the whole session', () => {
  const R = createRealm({ seed: 5, content }); R.join('a', newCharacter({}));
  let [, a] = at(R, 'a'); a.x = 10; R.travel('a', { via: 'portal', to: 'one' });
  const w = R.worlds.get('one'), n0 = [...w.foes.values()].length; for (const f of w.foes.values()) { f.dead = true; f.diedAt = -999; }
  R.step(); [, a] = at(R, 'a'); R.travel('a', { via: 'recall' }); R.travel('a', { via: 'recall' });
  assert.ok(n0 > 0); assert.equal([...R.worlds.get('one').foes.values()].filter(f => !f.dead).length, 0);
  void act;
});
test('trading anywhere: both say yes, items and gold change hands; a changed offer clears the yeses', async () => {
  const { makeItem } = await import('../../js/rules/items.js'); const { makeRng } = await import('../../js/sim/rng.js'); const rng = makeRng(9);
  const R = createRealm({ seed: 6, content });
  const sword = { ...makeItem(base.items, rng, 3, { base: 'footman_sword', rarity: 'magic' }), pos: { x: 0, y: 0 } };
  R.join('a', { ...newCharacter({ name: 'A' }), bag: [sword], gold: 0 }); R.join('b', { ...newCharacter({ name: 'B' }), gold: 100 });
  let [, a] = at(R, 'a'); a.x = 10; R.travel('a', { via: 'portal', to: 'one' });           // different areas
  assert.ok(R.trades.act('a', { op: 'ask', to: 'b' }).ok); assert.ok(R.trades.act('b', { op: 'accept', from: 'a' }).ok);
  R.trades.act('a', { op: 'offer', items: [sword.uid], gold: 0 }); R.trades.act('b', { op: 'offer', items: [], gold: 60 });
  R.trades.act('a', { op: 'ok' }); R.trades.act('b', { op: 'offer', items: [], gold: 50 });
  assert.ok(R.trades.of('a'), 'still open: the yes was cleared');
  R.trades.act('a', { op: 'ok' }); assert.ok(R.trades.act('b', { op: 'ok' }).ok);
  [, a] = at(R, 'a'); const [, b] = at(R, 'b');
  assert.equal(a.char.gold, 50); assert.equal(b.char.gold, 50); assert.equal(b.char.bag[0].uid, sword.uid); assert.equal(a.char.bag.length, 0);
});
test('quests: kills count for everyone in the area, a step gives a skill point, reach steps fire on the exit', async () => {
  const { activeStep } = await import('../../js/sim/quests.js'); const { hurt } = await import('../../js/sim/fight.js'); const { makeFoe } = await import('../../js/sim/actors.js');
  const qc = { ...content, acts: [{ nodes: content.acts[0].nodes, mainQuests: [{ id: 'q1', name: 'Q1', node: 'one' }, { id: 'q2', name: 'Q2', node: 'one' }] }], quests: { steps: { q1: { kind: 'kill', node: 'one', n: 3, gold: 10 }, q2: { kind: 'reach', node: 'one', to: 'two' } } } };
  const R = createRealm({ seed: 7, content: qc }); R.join('a', newCharacter({})); R.join('b', newCharacter({}));
  for (const id of ['a', 'b']) { const [, p] = at(R, id); p.x = 10; p.z = 0; R.travel(id, { via: 'portal', to: 'one' }); }
  const w = R.worlds.get('one'), a = w.players.get('a');
  for (let i = 0; i < 3; i++) { const f = makeFoe(w, Object.values(base.monsters)[0], 1, a.x + 2, a.z); hurt(w, a, f, { result: 'hit', amount: 1e9 }, 'physical'); }
  for (const id of ['a', 'b']) { const p = w.players.get(id); assert.ok(p.char.quests.q1?.done, id); assert.equal(p.char.skillPoints, 1); assert.equal(activeStep(qc, p.char).id, 'q2'); }
  a.x = 0; a.z = -34; R.travel('a', { via: 'exit', to: 'two' }); assert.ok(R.worldOf('a').players.get('a').char.quests.q2?.done);
});
test('difficulty: Veteran lifts monsters 20 levels and cuts resists; the act boss step unlocks it', async () => {
  const { createHub } = await import('../../js/net/hub.js'); const { PROTOCOL } = await import('../../js/net/protocol.js');
  const N = createRealm({ seed: 9, content, difficulty: 'normal' }), V = createRealm({ seed: 9, content, difficulty: 'veteran' });
  N.join('a', newCharacter({})); V.join('a', newCharacter({}));
  let [, a] = at(N, 'a'); a.x = 10; N.travel('a', { via: 'portal', to: 'one' }); [, a] = at(V, 'a'); a.x = 10; V.travel('a', { via: 'portal', to: 'one' });
  const ln = [...N.worlds.get('one').foes.values()][0].level, lv = [...V.worlds.get('one').foes.values()][0].level;
  assert.equal(lv - ln, 20); assert.equal(V.worldOf('a').players.get('a').resistPenalty, 30);
  const hub = createHub({ seed: 1, content }); const got = []; const H = hub.accept({ send: d => got.push(JSON.parse(d)) });
  H.message(JSON.stringify({ t: 'hello', v: PROTOCOL })); H.message(JSON.stringify({ t: 'create', difficulty: 'veteran', character: newCharacter({}) }));
  assert.equal(got.find(m => m.t === 'err')?.code, 'difficulty');
});

test('travelling between areas keeps cooldowns honest: a long stay in town never blocks combat in a fresh zone (owner 2026-11-15: "combat gets disabled")', () => {
  const R = createRealm({ seed: 9, content }); R.join('a', newCharacter({}));
  const town = R.worlds.get('brightwater');
  let [, a] = at(R, 'a');
  // an hour in town: its clock runs far ahead of any zone made later
  town.tick = 30 * 3600; town.time = 3600;
  a.gcdUntil = town.time + 1.5; a.cds = { zap: town.time + 8 }; a.lastFight = town.time; a.nextSwing = town.time + 1;
  a.x = 10; a.z = 0; assert.ok(R.travel('a', { via: 'portal', to: 'one' }).ok);
  [, a] = at(R, 'a'); const zone = R.worlds.get('one');
  assert.ok(zone.time < 10, 'the zone is new');
  assert.ok(a.gcdUntil - zone.time <= 1.5 + 1e-6, `global cooldown ${a.gcdUntil - zone.time}s away, not an hour`);
  assert.ok(a.cds.zap - zone.time <= 8 + 1e-6, 'skill cooldowns moved with the hero');
  assert.ok(a.nextSwing - zone.time <= 1 + 1e-6);
  // and travelling back the other way
  a.x = 0; a.z = 1; for (let i = 0; i < 12; i++) R.step();
  assert.ok(R.travel('a', { via: 'waypoint', to: 'brightwater' }).ok); [, a] = at(R, 'a');
  assert.ok(a.gcdUntil - town.time <= 1.5 + 1e-6, 'and back to town');
});
