// F2 (2026-12-16): where the water is — habitat rules, the water grid, and planFauna with a sea shore.
import test from 'node:test';
import assert from 'node:assert/strict';
import { waterGrid, habitatFits, standsOn, keepOff } from '../js/shore.js';
import { planFauna } from '../js/plan.js';
import { planBiome } from '../../biomekit/js/plan.js';
import { planWaterScene } from '../../biomekit/js/water-scenes.js';

test('habitat rules: water animals in water, shore animals by it, land animals dry', () => {
  const sea = { depth: 1.2, dist: 0 }, beach = { depth: 0, dist: 3 }, cliff = { depth: 0, dist: 30 }, shallow = { depth: 0.15, dist: 0 };
  assert.ok(habitatFits('water', sea)); assert.ok(!habitatFits('water', beach)); assert.ok(!habitatFits('water', shallow));
  assert.ok(habitatFits('shore', beach)); assert.ok(habitatFits('shore', shallow)); assert.ok(!habitatFits('shore', cliff)); assert.ok(!habitatFits('shore', sea));
  assert.ok(habitatFits('open', cliff)); assert.ok(!habitatFits('open', sea)); assert.ok(!habitatFits('trees', shallow));
  assert.ok(habitatFits('sky', sea));
  // a seal on the gait hauls out: the beach yes, the cliff top no, the open sea no
  assert.ok(standsOn(['shore', 'water'], beach)); assert.ok(!standsOn(['shore', 'water'], cliff)); assert.ok(!standsOn(['shore', 'water'], sea));
  // an elk may wade at the edge, never swim out
  assert.ok(standsOn(['trees', 'water_edge'], shallow)); assert.ok(!standsOn(['trees', 'water_edge'], sea));
});

test('water grid: depth, distance to the water, spots', () => {
  const W = waterGrid({ bounds: [-20, -20, 20, 20], step: 1, depthAt: (x, z) => (z > 5 ? 1 : -0.5), surfaceAt: () => 0 });
  assert.ok(W.any);
  assert.equal(W.at(0, 10).dist, 0);
  assert.ok(Math.abs(W.dist(0, 0) - 6) < 0.3, 'six metres from the water line');
  assert.ok(Math.abs(W.dist(3, -10) - 16) < 0.5);
  assert.ok(W.shoreSpots.length > 0 && W.shoreSpots.every(p => p.z > 0 && p.z <= 5));
  assert.ok(W.waterSpots.length > 0 && W.waterSpots.every(p => p.z > 5 && p.y === 0));
  const block = keepOff(['shore', 'water'], W);
  assert.ok(block(0, -10) && !block(0, 3) && block(0, 15));
});

test('planFauna on a sea shore: every group fits its habitat (seals on the shore, nothing on land in the sea)', () => {
  const g0 = (x, z) => 1.1 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.04 - 0.4);
  for (const biome of ['sea_cliffs', 'beach', 'tide_shore', 'glacier']) {
    const P = planWaterScene('sea', { biome, groundAt: g0, seed: 4 });
    const plan = planBiome(biome, { size: 110, seed: 4, groundAt: P.groundAt, center: [0, 20], avoid: P.avoid, density: 0.8 });
    const W = waterGrid({ bounds: [-70, -50, 70, 90], step: 1, depthAt: (x, z) => P.level - P.groundAt(x, z), surfaceAt: () => P.level });
    let seals = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const F = planFauna(plan, { seed, groundAt: P.groundAt, density: 1.6, waterGrid: W });
      for (const s of F.spawns) {
        assert.ok(habitatFits(s.habitat, W.at(s.x, s.z)), `${biome} ${s.kind} (${s.habitat}) at ${s.x},${s.z}: ${JSON.stringify(W.at(s.x, s.z))}`);
        if (s.kind === 'seal') { seals++; assert.ok(W.at(s.x, s.z).dist <= 7, 'a seal by the water'); }
      }
    }
    if (biome === 'sea_cliffs') assert.ok(seals > 0, 'sea cliffs: seals placed (common there)');
  }
});
