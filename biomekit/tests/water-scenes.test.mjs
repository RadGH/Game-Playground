// Water scenes (js/water-scenes.js, 2026-12-08): every scene in a spread of biomes — it wears the style the Water Kit picks
// for that biome, really holds water, keeps the ranger's spot dry, keeps the biome's planting off the water, puts the
// Shore camera on dry land at eye height and the Over camera above the water; same arguments → the same plan.
//   node --test biomekit/tests/water-scenes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { planWaterScene, WATER_SCENES } from '../js/water-scenes.js';
import { getBiome } from '../js/plan.js';
import { riverStyleOf, planRiverBank } from '../js/rivers.js';
import { styleFor } from '../../waterkit/js/styles.js';
import { createWaterWorld } from '../../waterkit/js/bodies.js';

const groundFn = amp => (x, z) => amp * (3 * Math.sin(x * 0.035 + 1.3) * Math.cos(z * 0.028 - 0.4) + 1.4 * Math.sin(x * 0.085 + z * 0.06) + 0.45 * Math.sin(x * 0.21 - z * 0.17));
const BIOMES = ['temperate_deciduous', 'meadow', 'tundra', 'tropical_rainforest', 'haunted_marsh', 'mountain_rock', 'savanna', 'spirit_wood'];
const KIND = { river: 'river', pond: 'pond', lake: 'lake', sea: 'sea', puddles: 'puddle' };

function worldOf(P) {
  const W = createWaterWorld({ groundAt: P.groundAt });
  for (const b of P.bodies || []) W.add(b);
  if (P.kind === 'river') W.add({ kind: 'river', style: P.style, path: P.river.path, width: P.river.width, surface: (x, z) => P.river.near(x, z).surf });
  return W;
}

test('every scene in every biome: its style, water in it, the ranger dry, planting kept off, cameras right', () => {
  for (const biome of BIOMES) for (const { id } of WATER_SCENES) {
    const P = planWaterScene(id, { biome, groundAt: groundFn(getBiome(biome).relief ?? 1), seed: 1 });
    const want = id === 'river' ? riverStyleOf(biome).id : styleFor(KIND[id], biome).id;
    assert.equal(P.style, want, `${biome} ${id}: the Water Kit's style for this biome`);
    const W = worldOf(P);
    let wet = 0, planted = 0;
    for (let x = -70; x <= 70; x += 1.5) for (let z = 20; z <= 100; z += 1.5) { const w = W.waterAt(x, z); if (w) { wet++; if (!P.avoid(x, z)) planted++; } }
    assert.ok(wet >= (id === 'puddles' ? 3 : 40), `${biome} ${id}: holds water (${wet} wet points)`);
    assert.equal(planted, 0, `${biome} ${id}: no wet point open to the biome's trees and rocks`);
    assert.equal(W.waterAt(2, 34), null, `${biome} ${id}: the ranger's spot is dry`);
    const [sc] = P.views.shore, [oc, ot] = P.views.over;
    assert.equal(W.waterAt(sc[0], sc[2]), null, `${biome} ${id}: the Shore camera stands on dry land`);
    const up = sc[1] - P.groundAt(sc[0], sc[2]);
    assert.ok(up > 1.2 && up < 2.5, `${biome} ${id}: Shore camera at eye height (${up.toFixed(2)} m)`);
    assert.ok(oc[1] > P.groundAt(oc[0], oc[2]) + 3, `${biome} ${id}: Over camera above the ground`);
    if (id !== 'puddles') assert.ok(W.waterAt(ot[0], ot[2]), `${biome} ${id}: Over camera looks at the water`);
    if (P.bank) { const B = P.bank, bank = planRiverBank({ style: B.style, biome, path: B.path, width: B.width, seed: 1, groundAt: P.groundAt, waterAt: B.waterAt || null, sides: B.sides });
      assert.ok(bank.items.length + bank.shrubs.length > 10, `${biome} ${id}: the shore is dressed (${bank.items.length} things)`); }
  }
});

test('the same arguments give the same scene; a river style can be picked', () => {
  const g = groundFn(1), s = p => JSON.stringify(p, (k, v) => (typeof v === 'function' ? undefined : v));
  for (const { id } of WATER_SCENES) assert.equal(s(planWaterScene(id, { biome: 'meadow', groundAt: g, seed: 4 })), s(planWaterScene(id, { biome: 'meadow', groundAt: g, seed: 4 })), id);
  assert.equal(planWaterScene('river', { biome: 'meadow', groundAt: g, riverStyle: 'glacial' }).style, 'glacial');
  assert.throws(() => planWaterScene('ocean', { biome: 'meadow', groundAt: g }), /no water scene/);
});
