// Water Kit — the dressed banks of the review valley (T4, tools overhaul): Biome Kit rocks and reeds, Tree Kit trees, a
// House Kit mill and jetty, planned by js/banks.js on the same ground and water the page draws (js/valley.js).
// Nothing floats or sinks; nothing stands in the water unless it belongs there.   node --test waterkit/tests/banks.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../js/valley.js';
import { createWaterWorld } from '../js/bodies.js';
import { planBanks, checkBanks, WET_OK } from '../js/banks.js';

function valleyWorld() {
  const world = createWaterWorld({ groundAt: V.groundAt });
  const style = { lake: 'clear_lake', pond: 'garden_pond', river: 'mountain_stream', sea: 'temperate_sea' };
  for (const k of Object.keys(style)) world.add({ ...V.BODY[k](), style: style[k] });
  V.PUDDLES.forEach(([x, z, r], i) => world.add({ id: 'puddle' + i, kind: 'puddle', style: 'rain_puddle', x, z, r, depth: 0.08 }));
  return world;
}

test('the banks pass every check (seeds 1-4 and the page\'s 7)', () => {
  const world = valleyWorld();
  for (const seed of [1, 2, 3, 4, 7]) {
    const plan = planBanks(V, world, { seed });
    assert.deepEqual(checkBanks(plan, world, V.groundAt), [], `seed ${seed}`);
  }
});

test('the plan holds reeds, rocks, big trees, a mill and a jetty; same seed = same plan', () => {
  const world = valleyWorld();
  const a = planBanks(V, world, { seed: 7 }), b = planBanks(V, world, { seed: 7 });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.ok((a.counts.reeds || 0) + (a.counts.cattails || 0) > 60, 'reed beds');
  assert.ok((a.counts.mossy_boulder || 0) + (a.counts.boulder || 0) > 10, 'boulders on the banks');
  const big = a.trees.filter(t => !t.small);
  assert.ok(big.length >= 50, `${big.length} trees`);
  // owner rule (lessons): a grown tree is 18-27 m (10-15× a person); willows a little lower
  for (const t of big) assert.ok(t.h >= (t.id === 'willow' ? 16 : 18) && t.h <= 28, `${t.id} ${t.h.toFixed(1)} m`);
  assert.equal(a.mill.kind, 'mill');
  assert.ok(Math.hypot(a.jetty.b[0] - a.jetty.a[0], a.jetty.b[1] - a.jetty.a[1]) > 9, 'the jetty reaches out over the lake');
});

test('the checks catch a rock in the lake, a floating tree, reeds on a hill and a mill in the river', () => {
  const world = valleyWorld(), plan = planBanks(V, world, { seed: 7 });
  const rock = { ...plan.props.find(p => p.kind === 'stone' && p.zone === 'land'), kind: 'flower_patch', x: V.LAKE.x, z: V.LAKE.z };
  rock.y = V.groundAt(rock.x, rock.z) - 0.05;
  const tree = { ...plan.trees.find(t => !t.small) }; tree.y += 2;
  const reed = { ...plan.props.find(p => p.kind === 'reeds'), x: -125, z: -10 }; reed.y = V.groundAt(-125, -10) - 0.02;
  const bad = checkBanks({ ...plan, props: [...plan.props, rock, reed], trees: [...plan.trees, tree], mill: { ...plan.mill, at: plan.mill.river } }, world, V.groundAt);
  const what = new Set(bad.map(b => b.what));
  for (const w of ['dry-land piece in the water', 'tree floating', 'water plant on dry land', 'mill wall in the water']) assert.ok(what.has(w), w + ' — got ' + [...what].join(', '));
  assert.ok(!WET_OK.has('flower_patch'));
});
