import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, addPlayer, act, step, DT } from '../../js/sim/world.js';
import { loadContent } from '../../js/sim/content.js';
import { newCharacter, STARTER_KIT, gainXp } from '../../js/rules/character.js';
import { makeItem } from '../../js/rules/items.js';
import { validateCharacter } from '../../js/rules/validate.js';
import { checkItem } from '../../js/rules/items.js';
import { xpAtLevel } from '../../js/rules/progression.js';
import { makeRng } from '../../js/sim/rng.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const D = content.items, rng = makeRng(11);
const kit = () => Object.fromEntries(Object.entries(STARTER_KIT).map(([s, b]) => [s, makeItem(D, rng, 1, { base: b })]));
const area = () => ({ id: 'flat', bounds: { x0: -40, z0: -40, x1: 40, z1: 40 }, spawn: { x: 0, z: 0 }, props: [], spawns: [], blockers: [] });

test('a new hero with the starter kit passes the checks and hits harder than bare hands', () => {
  const ch = newCharacter({ name: 'K', kit: kit() });
  assert.ok(validateCharacter(ch, { items: { checkItem: it => checkItem(D, it) } }).ok);
  const w = createWorld({ seed: 1, content, area: area() }); const p = addPlayer(w, 'p', ch);
  assert.equal(p.weapon.max, 6); assert.ok(p.armour > 0);
});
test('equip from the bag swaps the old piece into the bag; requirements are enforced', () => {
  const w = createWorld({ seed: 2, content, area: area() });
  const better = makeItem(D, rng, 3, { base: 'footman_sword', rarity: 'magic' }); better.pos = { x: 0, y: 0 };
  const plate = makeItem(D, rng, 20, { base: Object.values(D.bases).find(b => b.proficiency === 'plate' && b.slot === 'chest').id }); plate.pos = { x: 3, y: 0 };
  const p = addPlayer(w, 'p', { ...newCharacter({ kit: kit() }), bag: [better, plate] });
  const r = act(w, 'p', { do: 'equip', uid: better.uid }); assert.ok(r.ok, r.err);
  assert.equal(p.char.equip.weapon.uid, better.uid); assert.ok(p.char.bag.some(i => i.base === 'footman_sword' && i.uid !== better.uid), 'old sword in the bag');
  assert.match(act(w, 'p', { do: 'equip', uid: plate.uid }).err, /Needs level|can't use/);
  assert.ok(w.charDirty.has('p'));
});
test('rares must be identified (free) before wearing', () => {
  const w = createWorld({ seed: 3, content, area: area() });
  const ring = makeItem(D, rng, 2, { base: 'copper_ring', rarity: 'rare' }); ring.pos = { x: 0, y: 0 };
  const p = addPlayer(w, 'p', { ...newCharacter({ kit: kit() }), bag: [ring] });
  assert.match(act(w, 'p', { do: 'equip', uid: ring.uid }).err || '', /Identify|Needs/);
  assert.ok(act(w, 'p', { do: 'identify', uid: ring.uid }).ok); assert.equal(p.char.bag[0].ided, true);
});
test('every item takes one square; moving onto another swaps them; spending points raises the sheet', () => {
  const w = createWorld({ seed: 4, content, area: area() });
  const a = makeItem(D, rng, 1, { base: 'linen_robe' }); a.pos = { x: 0, y: 0 };
  const b = makeItem(D, rng, 1, { base: 'copper_ring' }); b.pos = { x: 5, y: 0 };
  const ch = gainXp({ ...newCharacter({ kit: kit() }), bag: [a, b] }, xpAtLevel(2)); delete ch.levelled;
  const p = addPlayer(w, 'p', ch);
  assert.ok(act(w, 'p', { do: 'move', uid: b.uid, x: 1, y: 0 }).ok, 'right next to the robe: one square each');
  assert.ok(act(w, 'p', { do: 'move', uid: b.uid, x: 0, y: 0 }).ok, 'onto the robe');
  assert.deepEqual(p.char.bag.find(i => i.uid === b.uid).pos, { x: 0, y: 0 }); assert.deepEqual(p.char.bag.find(i => i.uid === a.uid).pos, { x: 1, y: 0 }, 'they swapped');
  assert.ok(act(w, 'p', { do: 'move', uid: b.uid, x: 10, y: 0 }).err, 'outside the bag');
  assert.ok(Object.values(D.bases).every(base => !base.grid), 'no item shapes left');
  const hp0 = p.maxHp; assert.ok(act(w, 'p', { do: 'spend', attr: 'vit', n: 5 }).ok); assert.ok(p.maxHp > hp0);
});
test('dying wears gear down by a tenth', async () => {
  const { hurt } = await import('../../js/sim/fight.js');
  const w = createWorld({ seed: 5, content, area: area() }); const p = addPlayer(w, 'p', newCharacter({ kit: kit() }));
  const d0 = p.char.equip.weapon.dur;
  hurt(w, { id: 'x', team: 'foe', level: 1 }, p, { result: 'hit', amount: 9999 }, 'physical');
  assert.ok(p.dead); assert.equal(p.char.equip.weapon.dur[0], d0[0] - Math.ceil(d0[1] * 0.1));
});
test('potions: the belt feeds Q/E, two drinks stack two refills, bag potions are a fallback', async () => {
  const { makePotion } = await import('../../js/rules/potions.js');
  const w = createWorld({ seed: 6, content, area: area() });
  const ch = { ...newCharacter({ kit: kit() }), belt: [makePotion(rng, 'health', 'minor', 2)], bag: [{ ...makePotion(rng, 'mana', 'minor', 1), pos: { x: 0, y: 0 } }] };
  const p = addPlayer(w, 'p', ch); p.hp = 10;
  assert.ok(act(w, 'p', { do: 'drink', kind: 'health' }).ok); assert.ok(act(w, 'p', { do: 'drink', kind: 'health' }).ok);
  assert.equal(act(w, 'p', { do: 'drink', kind: 'health' }).err, 'No healing potions.');
  assert.equal(p.fx.filter(f => f.kind === 'hot').length, 2, 'two refills running');
  for (let i = 0; i < 20 * 3; i++) step(w);
  assert.ok(p.hp > 10 + 30, `refilled to ${p.hp}`);
  p.mana = 0; assert.ok(act(w, 'p', { do: 'drink', kind: 'mana' }).ok); assert.equal(p.char.bag.length, 0, 'the bag potion was used');
});
test('potions pass the server checks; a fake one does not', async () => {
  const { makePotion } = await import('../../js/rules/potions.js');
  const { checkAny } = await import('../../js/sim/content.js');
  assert.ok(checkAny(content, makePotion(rng, 'health', 'minor', 4)).ok);
  assert.equal(checkAny(content, { ...makePotion(rng, 'health', 'minor', 4), n: 99 }).ok, false);
  assert.equal(checkAny(content, { ...makePotion(rng, 'health', 'mega', 1) }).ok, false);
});
