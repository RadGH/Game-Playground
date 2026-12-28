// F4 (Far Wilds, 2026-12-28): spell looks built from parts (js/spellparts.js, data/parts.json, data/parts-catalogue.json).
//   node --test avatar-3d/spellkit/tests/parts.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partsOf, partsKey, composeLook, lookFor, alikeScore, assignVariants, installParts, deliveryOf, impactOf, elementOf, turnHue, DELIVERY_ORDER, IMPACT_ORDER } from '../js/spellparts.js';
import { validateVisuals } from '../js/schema.js';

const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const lib = json('../data/parts.json');
const visuals = json('../data/visuals.json').visuals;
const cat = json('../data/parts-catalogue.json');
const tex = json('../textures/manifest.json');
const texIds = Object.keys(tex.textures || tex);

test('every delivery and impact in the library has a donor and layers', () => {
  for (const d of DELIVERY_ORDER) { assert.ok(lib.deliveries[d], d); for (const v of Object.values(lib.deliveries[d].donors)) assert.ok(visuals[v], `${d} donor ${v}`); }
  for (const i of IMPACT_ORDER) assert.ok(lib.impacts[i]?.layers?.length, i);
  assert.equal(lib.flourishes.length, 8);
});

test('rows read into the parts the rules say', () => {
  assert.equal(deliveryOf({ shape: 'bolt', explode: { radius: 4 } }), 'lob');
  assert.equal(deliveryOf({ shape: 'bolt' }), 'bolt');
  assert.equal(deliveryOf({ shape: 'beam', channel: true, element: 'lightning' }), 'chain');
  assert.equal(deliveryOf({ shape: 'melee', reach: 9 }), 'cone');
  assert.equal(deliveryOf({ shape: 'melee', reach: 3 }), 'arc');
  assert.equal(deliveryOf({ shape: 'ground', repeats: 8, channel: true }), 'rain');
  assert.equal(deliveryOf({ shape: 'ground', place: { seconds: 6 } }), 'zone');
  assert.equal(deliveryOf({ shape: 'ground' }), 'strike');
  assert.equal(deliveryOf({ shape: 'self', selfBuff: {} }), 'aura');
  assert.equal(deliveryOf({ shape: 'summon' }), 'summon');
  assert.equal(elementOf({ element: 'shadow', leech: 0.2 }), 'blood');
  assert.equal(impactOf({ element: 'ice', applies: [{ id: 'chill' }] }), 'shatter');
  assert.equal(impactOf({ element: 'holy', healPower: 0.5 }), 'mend');
});

test('a talent that changes a spell changes its look (bolts, radius, burst, status)', () => {
  const fire = { id: 'fireball', shape: 'bolt', element: 'fire', mult: 1.6, range: 30, applies: [{ id: 'burn' }] };
  const a = partsOf(fire, { lib, variant: 0 });
  const bigger = partsOf({ ...fire, explode: { radius: 6.5 } }, { lib, variant: 0 });
  assert.equal(bigger.delivery, 'lob'); assert.notEqual(partsKey(a), partsKey(bigger));
  const more = partsOf({ ...fire, repeats: 3 }, { lib, variant: 0 });
  assert.equal(more.count, 3); assert.notEqual(partsKey(a), partsKey(more));
  const nova = { id: 'frost_nova', shape: 'around', element: 'ice', radius: 4, mult: 0.9 };
  assert.notEqual(partsKey(partsOf(nova, { lib })), partsKey(partsOf({ ...nova, radius: 9 }, { lib })));
  const chilled = partsOf({ ...fire, applies: [{ id: 'burn' }, { id: 'chill' }] }, { lib, variant: 0 });
  assert.deepEqual(chilled.statuses, ['ice']);
  const asFrost = partsOf({ ...fire, element: 'ice' }, { lib, variant: 0 });
  assert.notEqual(asFrost.element, a.element);
  const chained = partsOf({ ...fire, shape: 'beam', chain: true }, { lib });
  assert.equal(chained.delivery, 'chain');
  // the composed looks differ too (more layers for the status accent)
  const L1 = composeLook(a, { visuals, lib }).def, L2 = composeLook(chilled, { visuals, lib }).def;
  assert.ok(JSON.stringify(L2.impact).length > JSON.stringify(L1.impact).length);
});

test('every Oathwild spell has its own look, valid against the kit rules and textures', () => {
  assert.equal(cat.counts.spells, 221);
  assert.equal(cat.counts.keys, 221, 'every spell its own parts key');
  const sprites = texIds, maps = texIds;
  for (const [id, s] of Object.entries(cat.spells)) {
    const p = { ...s.parts, id, statuses: s.parts.statuses };
    const { id: vid, def } = composeLook(p, { visuals, lib });
    const probs = validateVisuals({ visuals: { [vid]: def } }, { sprites, maps });
    assert.deepEqual(probs, [], `${id}: ${probs.slice(0, 3).join('; ')}`);
  }
  assert.ok(cat.counts.talentChanges >= 25, 'talents change looks');
});

test('spells with the same parts never share a flourish; the close pairs are listed', () => {
  const list = Object.entries(cat.spells).map(([id, s]) => ({ ...s.parts, id }));
  const v = assignVariants(list);
  const seen = new Map();
  for (const p of list) { const k = partsKey({ ...p, variant: 0 }); const set = seen.get(k) || new Set(); assert.ok(!set.has(v[p.id]), `${p.id} shares a flourish`); set.add(v[p.id]); seen.set(k, set); }
  for (const pr of cat.alike) assert.ok(pr.score < 0.95, `${pr.a} ~ ${pr.b} look the same`);
  assert.ok(cat.alike.length <= 40, `${cat.alike.length} close pairs`);
  assert.ok(alikeScore(list[0], list[0]) === 1);
});

test('palettes keep the element and turn a little per flourish', () => {
  assert.notEqual(turnHue('#ff8a1a', 20), turnHue('#ff8a1a', 0));
  const a = lookFor({ id: 'x', shape: 'bolt', element: 'fire', mult: 1 }, { id: 'x', variant: 0 }, { visuals, lib });
  const b = lookFor({ id: 'x', shape: 'bolt', element: 'fire', mult: 1 }, { id: 'x', variant: 3 }, { visuals, lib });
  assert.notEqual(a.palette.mid, b.palette.mid);
  assert.equal(a.school, 'fire');
});

test('installParts answers the kit from the rows (and leaves everything else to the kit)', () => {
  const rows = { fireball: { shape: 'bolt', element: 'fire', mult: 1.68, explode: { radius: 4 } } };
  const kit = { visuals: { ...visuals }, visualFor: () => ({ visual: 'generic' }), resolve(id) { const m = typeof id === 'object' ? id : (this.visuals[id] ? { visual: id } : this.visualFor(id)); return { id: m.visual, def: this.visuals[m.visual], palette: m.palette || null }; } };
  const P = installParts(kit, { lib, rowFor: id => rows[id] || null });
  const m = kit.visualFor('fireball');
  assert.ok(m.visual.startsWith('parts:lob.fire'));
  assert.ok(kit.visuals[m.visual]);
  assert.equal(kit.resolve('fireball').id, m.visual, 'a spell id that is also a visual id is drawn from its parts');
  assert.equal(kit.visualFor('unknown').visual, 'generic');
  rows.fireball = { ...rows.fireball, element: 'ice' }; P.refresh();
  assert.ok(kit.visualFor('fireball').visual.includes('.ice.'));
  assert.equal(P.stats().looks, 2);
});
