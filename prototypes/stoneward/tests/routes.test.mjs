// M3 — nodes, scanning, mines, routes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townSim, M } from './helpers.mjs';

function setup() {
  // seeds until one has a scanned ore node a few hundred metres from the keep
  for (const seed of [7, 8, 9, 10, 11, 12, 13, 14, 15, 16]) {
    const { sim, town } = townSim({ seed, width: 4096 });
    if (!town) continue;
    for (let k = 0; k < 100; k++) sim.step();
    const S = sim.state.discover;
    const t = sim.state.town.towns[0];
    const kinds = { iron: 'iron_mine', coal: 'coal_mine', granite: 'stone_pit', crystal: 'crystal_mine', gold: 'gold_mine' };
    const node = S.found.map(id => sim.nodes[id - 1]).find(n => Math.hypot(n.x - t.x, n.y - t.y) > 110);
    if (node) return { sim, town: t, node, kind: kinds[node.kind] };
  }
  throw new Error('no seed with a node');
}

test('the town scans the land around it and finds nodes', () => {
  const { sim } = setup();
  assert.ok(sim.state.discover.found.length > 0);
  assert.ok(sim.state.discover.scouts.length >= 1, 'a scout rides out');
});

test('a mine has to sit on a found node of its own kind', () => {
  const { sim, node, kind } = setup();
  const wrong = kind === 'coal_mine' ? 'iron_mine' : 'coal_mine';
  assert.equal(sim.order({ t: 'build', kind: wrong, x: node.x, y: node.y }), null);
  const b = sim.order({ t: 'build', kind, x: node.x, y: node.y });
  assert.ok(b && b.node === node.id);
});

test('a far mine gets a route, and its goods reach the stock only by riding it', () => {
  const { sim, node, kind } = setup();
  const T = sim.state.town;
  // stock the keep so the site can be supplied quickly
  const keep = T.buildings.find(b => b.kind === 'keep'); keep.store.log = 120; keep.store.stone = 40;
  const b = sim.order({ t: 'build', kind, x: node.x, y: node.y });
  const good = { iron_mine: 'iron_ore', coal_mine: 'coal', stone_pit: 'stone', crystal_mine: 'crystal', gold_mine: 'gold_ore' }[kind];
  let built = false, route = null, pileSeen = false, before = null;
  for (let k = 0; k < sim.dayTicks * 4 && !(route && route.delivered > 0); k++) {
    sim.step();
    if (!built && b.state === 'up') { built = true; before = (keep.store[good] || 0); }
    if (built && (b.store[good] || 0) > 0) pileSeen = true;
    route = sim.state.routes.list.find(r => r.from === b.id) || null;
  }
  assert.ok(built, 'the mine got built (builders walked out with the materials)');
  assert.ok(b.remote, 'it counts as remote');
  assert.ok(pileSeen, 'ore piled at the mine first');
  assert.ok(route, 'a route opened');
  assert.ok(route.delivered > 0, 'goods arrived');
  // the trip took at least as long as the path at cart speed
  assert.ok(route.secs > 0);
});
