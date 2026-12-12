// Realm Kit H9 (2026-12-12, Farhaul) — a growing town in a realm: the start slot can be the House Kit's frontier town
// (the Landing) at a tier; it is planned at that tier, its gates are its first tier's road ends, a call can plan it at
// another tier and with the next tier's building sites; the stand-ins leave the sites out.
//   node --test realmkit/tests/h9.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRealm } from '../js/realm.js';
import { townPlan, townBatch, townShapes } from '../js/townbuild.js';
import { PRESET_INFO } from '../js/network.js';

const realm = generateRealm({ size: 8192, start: { preset: 'frontier-town', tier: 2, name: 'The Landing' } }, 4242);
const t = realm.startTown();

test('the start slot takes the frontier town at a tier; its gates are its first tier\'s roads', () => {
  assert.equal(t.preset, 'frontier-town');
  assert.equal(t.tier, 2);
  assert.equal(t.name, 'The Landing');
  // only the main street's two ends (the later streets run to the edge and stop there until a game grows the town)
  assert.equal(PRESET_INFO['frontier-town'].gates.length, 2);
  // older presets keep all their gates
  assert.equal(PRESET_INFO['farming-village'].gates.length, 3);
});

test('the town is planned at its tier, at another tier on request, and with the next tier\'s sites', () => {
  const at2 = townPlan(realm, t.id, 'low'), at5 = townPlan(realm, t.id, 'low', 5), sites = townPlan(realm, t.id, 'low', 3, true);
  assert.equal(at2.tier, 2); assert.equal(at5.tier, 5); assert.equal(sites.tier, 3);
  assert.ok(at5.houses > at2.houses, `${at5.houses} > ${at2.houses}`);
  assert.ok(sites.sites.length >= 10, `${sites.sites.length} sites`);
  // the sites' houses travel to the page with what siteState needs, and the stand-ins leave them out
  const items = []; for (let k = 0; k < sites.batches; k++) items.push(...townBatch(realm, t.id, k, 'low', 3, true));
  const siteHouses = items.filter(i => i.house?.site).map(i => i.house);
  assert.equal(siteHouses.length, sites.sites.length);
  for (const h of siteHouses) for (const k of ['id', 'storeys', 'cells', 'frontier', 'floorY', 'baseY', 'w', 'd', 'tag']) assert.ok(h[k] != null, `${h.id}: ${k}`);
  assert.equal(townShapes(realm, t.id, 3).length, sites.houses - sites.sites.length);
});
