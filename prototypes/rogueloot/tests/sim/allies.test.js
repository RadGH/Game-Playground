import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, addPlayer, act, step, setInput, snapshot, DT } from '../../js/sim/world.js';
import { loadContent } from '../../js/sim/content.js';
import { makeFoe } from '../../js/sim/actors.js';
import { newCharacter } from '../../js/rules/character.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const brute = Object.values(content.monsters).find(m => m.role === 'brute');
const town = () => ({ id: 'town', name: 'Town', level: 1, bounds: { x0: -60, z0: -60, x1: 60, z1: 60 }, spawn: { x: 0, z: 0 }, props: [], spawns: [], chests: [], markers: [{ kind: 'npc', id: 'mercenary', x: 0, z: 0 }],
  blockers: [{ x: 10, z: 0, r: 3 }] });
const run = (w, s, each) => { for (let i = 0; i < s / DT; i++) { each?.(i); step(w); } };

test('hire a mercenary at the hall; it follows, never stacks on you, and comes back after a death for gold', () => {
  const w = createWorld({ seed: 1, content, area: town() }); const p = addPlayer(w, 'p', { ...newCharacter({}), gold: 1000 });
  for (const kind of Object.keys(content.mercs.kinds)) {
    assert.ok(act(w, 'p', { do: 'merc', op: 'hire', kind, replace: true }).ok);
    const a = w.allies.get('a:merc:p'); assert.ok(a && a.mercKind === kind);
  }
  let seq = 0; run(w, 6, () => setInput(w, 'p', { mx: 1, mz: 0.2, seq: ++seq }));
  const a = w.allies.get('a:merc:p'); assert.ok(Math.hypot(a.x - p.x, a.z - p.z) < 8, 'kept up (round the rock)'); assert.ok(Math.hypot(a.x - p.x, a.z - p.z) > 0.6, 'not on top of you');
  a.hp = 0; a.dead = true; p.char = { ...p.char, merc: { ...p.char.merc, dead: true } };
  p.x = 0; p.z = 0; const g = p.char.gold; assert.ok(act(w, 'p', { do: 'merc', op: 'revive' }).ok); assert.ok(p.char.gold < g); assert.equal(w.allies.get('a:merc:p').dead, false);
});
test('a mercenary defends its hero first, then assists', () => {
  const w = createWorld({ seed: 2, content, area: town() }); const p = addPlayer(w, 'p', { ...newCharacter({}), gold: 500 }); p.hp = p.maxHp = 1e6;
  act(w, 'p', { do: 'merc', op: 'hire', kind: 'shieldbearer' });
  const far = makeFoe(w, brute, 1, -14, 0); const biter = makeFoe(w, brute, 1, 0, 6);
  biter.state = 'attack'; biter.threat.set('p', 50); biter.target = 'p'; p.target = far.id;
  run(w, 0.3); assert.equal(w.allies.get('a:merc:p').target, biter.id, 'the one hitting you first');
  run(w, 20); assert.ok(biter.dead || biter.hp < biter.maxHp, 'it fought');
});
test('give gear and take it back; dismissing returns their gear', async () => {
  const { makeItem } = await import('../../js/rules/items.js'); const { makeRng } = await import('../../js/sim/rng.js'); const rng = makeRng(4);
  const w = createWorld({ seed: 3, content, area: town() }); const sword = { ...makeItem(content.items, rng, 1, { base: 'footman_sword' }), pos: { x: 0, y: 0 } };
  const p = addPlayer(w, 'p', { ...newCharacter({}), gold: 500, bag: [sword] }); act(w, 'p', { do: 'merc', op: 'hire', kind: 'shieldbearer' });
  assert.ok(act(w, 'p', { do: 'merc', op: 'give', slot: 'weapon', uid: sword.uid }).ok); assert.equal(p.char.bag.length, 0);
  assert.ok(act(w, 'p', { do: 'merc', op: 'dismiss' }).ok); assert.equal(p.char.bag.length, 1); assert.equal(p.char.merc, null);
});
test('snapshots carry companions', () => {
  const w = createWorld({ seed: 4, content, area: town() }); addPlayer(w, 'p', { ...newCharacter({}), gold: 500 }); act(w, 'p', { do: 'merc', op: 'hire', kind: 'archer' });
  step(w); assert.equal(snapshot(w).allies[0].k, 'archer');
});
