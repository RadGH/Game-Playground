// The sim side of the effects round: knockback (light ships get shoved, heavy ones barely, stations never) and the
// `vis` / `rc` fields the drawing reads (helix strands by Mk + rarity, rarity tint on epic+).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGrid, put } from '../js/sim/grid.js';
import { createBody } from '../js/sim/body.js';
import { createWorld, step, addBody, knock, knockDv, itemVis, itemRc, KNOCK_CAP, KNOCK_CAP_PLAYER, BIG_ROCK_CELLS } from '../js/sim/world.js';
import { makeItem } from '../js/sim/items.js';
import { RARITY } from '../js/data/blocks.js';
import { vlen } from '../js/core/math.js';

function hullShip(n, t = 'hull') {
  const g = createGrid();
  for (let z = 0; z < n; z++) put(g, { x: 0, y: 0, z, t });
  put(g, { x: 0, y: 1, z: 0, t: 'bridge', item: makeItem('bridge') });
  return g;
}

test('knockback: the same hit shoves a light ship more than a heavy one', () => {
  const w = createWorld(1);
  const light = addBody(w, createBody(hullShip(3), { kind: 'ship', team: 'hostile' }));
  const heavy = addBody(w, createBody(hullShip(30, 'armor'), { kind: 'ship', team: 'hostile' }));
  const dir = { x: 1, y: 0, z: 0 };
  const a = knock(w, light, null, dir, knockDv(light, 40, 'rail'));
  const b = knock(w, heavy, null, dir, knockDv(heavy, 40, 'rail'));
  assert.ok(a > b * 3, `light ${a} vs heavy ${b}`);
  assert.ok(light.vel.x > 0 && heavy.vel.x > 0, 'pushed along the shot');
  assert.ok(knockDv(light, 40, 'rail') > knockDv(light, 40, 'shell'), 'railguns push harder than shells');
  assert.equal(knockDv(light, 40, 'mine'), 0, 'mining lasers never push');
});

test('knockback is capped per hit and pooled, lower for the player', () => {
  const w = createWorld(2);
  const s = addBody(w, createBody(hullShip(2), { kind: 'ship', team: 'hostile' }));
  assert.ok(knock(w, s, null, { x: 0, y: 1, z: 0 }, 1e6) <= KNOCK_CAP + 1e-9);
  let total = 0; for (let i = 0; i < 50; i++) total += knock(w, s, null, { x: 0, y: 1, z: 0 }, 1e6);
  assert.ok(total < KNOCK_CAP * 2, `a hail of hits shares a pool (${total})`);
  const P = addBody(w, createBody(hullShip(2), { kind: 'ship', team: 'player' })); w.player = P;
  assert.ok(knock(w, P, null, { x: 1, y: 0, z: 0 }, 1e6) <= KNOCK_CAP_PLAYER + 1e-9);
});

test('knockback never moves a station; big rocks barely', () => {
  const w = createWorld(3);
  const g = createGrid(); for (let i = 0; i < 4; i++) put(g, { x: i, y: 0, z: 0, t: 'station' });
  const st = addBody(w, createBody(g, { kind: 'station' }));
  assert.equal(knock(w, st, null, { x: 1, y: 0, z: 0 }, 100), 0);
  assert.equal(vlen(st.vel), 0);
  const big = createGrid(); for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) for (let z = 0; z < 6; z++) put(big, { x, y, z, t: 'rock' });
  assert.ok(big.cells.size > BIG_ROCK_CELLS);
  const rock = addBody(w, createBody(big, { kind: 'rock' }));
  const small = createGrid(); for (let x = 0; x < 3; x++) put(small, { x, y: 0, z: 0, t: 'rock' });
  const pebble = addBody(w, createBody(small, { kind: 'rock' }));
  const a = knock(w, rock, null, { x: 1, y: 0, z: 0 }, 5), b = knock(w, pebble, null, { x: 1, y: 0, z: 0 }, 5);
  assert.ok(a < b * 0.1, `big rock ${a} vs pebble ${b}`);
});

test('vis = (Mk − 1) + rarity; rarity colour only on epic and better', () => {
  assert.equal(itemVis(makeItem('mining', 1, 0)), 0);
  assert.equal(itemVis(makeItem('laser', 2, 1)), 2);
  assert.equal(itemVis(makeItem('laser', 4, 4)), 7);
  assert.equal(itemRc(makeItem('laser', 1, 2)), null);
  assert.equal(itemRc(makeItem('laser', 1, 3)), RARITY[3].color);
});

test('beams and fire events carry vis/rc; a heavy gun kicks its own ship back', () => {
  const w = createWorld(4);
  const g = hullShip(4);
  put(g, { x: 0, y: -1, z: 2, t: 'laser', r: 3, item: makeItem('laser', 3, 3) });
  put(g, { x: 0, y: -1, z: 1, t: 'railgun', r: 3, item: makeItem('railgun', 1, 0) });
  const P = addBody(w, createBody(g, { kind: 'ship', team: 'player' })); w.player = P;
  P.grace = 0;
  const target = { x: 0, y: -60, z: 1.5 };
  let beam = null, fires = [], kicked = false;
  for (let i = 0; i < 240 && !(beam && kicked); i++) {
    P.input = { thrust: { x: 0, y: 0, z: 0 }, aimDir: null, roll: 0, fire: true, aimPoint: target, aimBody: null };
    P.vel = { x: 0, y: 0, z: 0 };
    step(w);
    if (w.beams.length) beam = w.beams[0];
    for (const e of w.events) if (e.type === 'fire') { fires.push(e); if (e.kind === 'railgun' && vlen(P.vel) > 0) kicked = P.vel.y > 0; }
    w.events.length = 0;
  }
  assert.ok(beam, 'the laser fired');
  assert.equal(beam.vis, 2 + 3); assert.equal(beam.rc, RARITY[3].color); assert.equal(beam.shield, false);
  assert.ok(fires.some(e => e.kind === 'laser' && e.vis === 5 && e.dir));
  assert.ok(kicked, 'the railgun shoved its own ship away from the shot');
});
