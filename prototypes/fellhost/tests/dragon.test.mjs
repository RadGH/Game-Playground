// Fellhost dragon (M2): telegraphed passes over the densest formation, fire that burns, landing at half health.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBattle, SIDE_PLAYER, SIDE_FOE } from '../js/sim/battle.js';
import { createDragon } from '../js/sim/dragon.js';

const TROOPS = Object.fromEntries(Object.entries(JSON.parse(readFileSync(new URL('../data/troops.json', import.meta.url))).troops).map(([id, t]) => [id, { id, ...t }]));
function field(seed = 2) {
  const b = createBattle({ seed, troops: TROOPS, groups: [
    { side: SIDE_PLAYER, troop: 'spearman', count: 120, x: -20, z: -20, facing: 0, order: 'line' },
    { side: SIDE_PLAYER, troop: 'bowman', count: 60, x: 30, z: -30, facing: 0, order: 'hold' },
  ], hero: { x: 0, z: -40, hp: 400 } });
  return { b, d: createDragon(b, { seed, z: 140 }) };
}
const run = (b, d, secs, onEv) => { for (let k = 0; k < secs * 20; k++) { b.step(); d.step(); for (const e of d.drain()) onEv?.(e); b.drain(); } };

test('every breath is warned first, along the same line, and the warning lasts before the fire', () => {
  const { b, d } = field();
  const warns = [], breaths = [];
  run(b, d, 60, e => { if (e.k === 'warn') warns.push({ ...e, t: b.time }); if (e.k === 'breath') breaths.push({ ...e, t: b.time }); });
  assert.ok(breaths.length >= 2, 'several passes in a minute: ' + breaths.length);
  for (const br of breaths) {
    const w = warns.filter(x => x.t <= br.t).at(-1);
    assert.ok(w, 'a warning came first');
    assert.ok(br.t - w.t >= w.seconds - 0.06, 'the mark shows for its full time');
    assert.equal(w.dir, br.dir); assert.equal(w.x, br.x); assert.equal(w.z, br.z);
  }
});

test('a pass runs over the densest formation and sets many soldiers on fire', () => {
  const { b, d } = field();
  let best = 0;
  run(b, d, 40, e => { if (e.k === 'breath') best = Math.max(best, e.hit); });
  assert.ok(best >= 20, 'one breath catches a stretch of the spear line: ' + best);
  assert.ok(b.soldiers.some(s => !s.alive), 'fire kills');
});

test('arrows mostly glance off in the air; at half health it lands and swipes; it can be brought down', () => {
  const { b, d } = field();
  let air = 0; for (let k = 0; k < 200; k++) air += d.hurt(10, 'arrow') ? 1 : 0;
  assert.ok(air < 120, 'most arrows miss a flying dragon: ' + air + ' of 200 landed');
  d.hurt(d.max * 1.2, 'lightning');   // armour takes about half
  let landed = false, swipes = 0;
  run(b, d, 40, e => { if (e.k === 'land') landed = true; if (e.k === 'swipe') swipes++; });
  assert.ok(landed, 'it lands below half health');
  assert.ok(swipes >= 2, 'and fights on the ground');
  d.hurt(1e6, 'lightning');
  assert.equal(d.state, 'dead');
});

test('same seed → same dragon', () => {
  const a = field(5), c = field(5);
  run(a.b, a.d, 30); run(c.b, c.d, 30);
  assert.equal(a.b.hash(), c.b.hash());
  assert.equal(Math.round(a.d.x * 100), Math.round(c.d.x * 100));
});
