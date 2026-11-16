// The threat: calm after founding, then steady creatures (bolder at night, more as nests get angry), big swarms
// announced before they come, nests spreading (never onto water, buildings or near the core), nests stirred by
// building and mining, cleared by strikes and turrets; the path map built from the region and damage synced back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startCity, freshTuning } from './arcline-setup.mjs';
import { T } from '../js/sim/tuning.js';
import { place, buildWall, lineTiles, buildRoad, GATE } from '../js/sim/build.js';
import { nestsTick, ensureThreat, spawnRate, dayNight, calmLeft, makeField, syncField, damageNests, siegeNests, nestSpotOk,
  nestView, threatView, where, SRC } from '../js/sim/nests.js';
import { T as K } from '../../../citykit/js/world/field.js';
import { Horde } from '../../../citykit/js/world/horde.js';
import { hasLongDecimal } from '../../../shared/format.js';

/** A city with one nest placed at a known spot ~30 tiles east of the core. */
function cityWithNest(opts) {
  const c = startCity(opts); const { r, x0, z0 } = c;
  r.nests = [{ x: x0 + 34, z: z0 + 30, size: 1, hp: 1, angry: 0 }];
  return c;
}
function run(r, days, step = 0.1) { const out = { spawns: [], events: [] }; for (let t = 0; t < days; t += step) { r.day += step; const o = nestsTick(r, step); out.spawns.push(...o.spawns); out.events.push(...o.events); } return out; }

test('calm days after founding: no creatures, then the wildlife notices', () => {
  freshTuning();
  const { r } = cityWithNest();
  assert.ok(calmLeft(r) > 0);
  const calm = run(r, T.calmDays - 0.2);
  assert.equal(calm.spawns.length, 0, 'nothing during the calm');
  const after = run(r, 20);   // a gentle trickle: give it a few game days
  assert.ok(after.events.some(e => e.type === 'calm-over'));
  assert.ok(after.spawns.length > 0, 'creatures come once the calm is over');
  for (const s of after.spawns) { assert.ok(['swarmer', 'breaker', 'sapper', 'brute'].includes(s.kind)); assert.ok(Math.hypot(s.x - r.nests[0].x, s.z - r.nests[0].z) < 4, 'from the nest'); }
});

test('creatures are bolder at night, with more people and with angrier nests', () => {
  freshTuning();
  const { r } = cityWithNest();
  const cyc = T.dayNightDays;
  r.day = cyc * 0.25; assert.equal(dayNight(r).isNight, false); const noon = spawnRate(r);
  r.day = cyc * 0.75; assert.ok(dayNight(r).night > 0.99); const midnight = spawnRate(r);
  assert.ok(Math.abs(midnight / noon - T.nightBoldness) < 1e-6, `night ×${midnight / noon}`);
  r.day = cyc * 0.25;
  r.people.total = 2000; assert.ok(spawnRate(r) > noon * 2);
  r.people.total = 0; r.nests[0].angry = 2; const angry = spawnRate(r); assert.ok(angry > noon * 1.5, 'angrier nests send more');
  r.nests[0].angry = 50; assert.ok(spawnRate(r) <= noon * 3 + 1e-9, 'but never more than three times as many');
  T.pressure = 0; assert.equal(spawnRate(r), 0); freshTuning();
});

test('building and mining near a nest make it angry; leaving it alone calms it', () => {
  freshTuning();
  const { r, x0, z0 } = cityWithNest();
  ensureThreat(r); r.day = T.calmDays + 1;
  run(r, 5, 0.5); const calm = r.nests[0].angry;
  assert.ok(calm < 0.05, `quiet: ${calm}`);
  buildRoad(r, lineTiles(x0 + 24, z0 + 26, x0 + 39, z0 + 26));
  r.ter.deposit[(z0 + 28) * r.size + x0 + 26] = 1; r.ter.amount[(z0 + 28) * r.size + x0 + 26] = 500;
  assert.ok(place(r, 'out-metal', x0 + 26, z0 + 28).ok);
  run(r, 20, 0.5);
  assert.ok(r.nests[0].angry > 0.5, `angry: ${r.nests[0].angry}`);
  assert.equal(nestView(r)[0].mood !== 'calm', true);
});

test('a big swarm is announced with its direction before it sets out', () => {
  freshTuning();
  const { r } = cityWithNest();
  const o = run(r, T.calmDays + T.swarmEveryDays * 1.4, 0.05);
  const warn = o.events.find(e => e.type === 'swarm-warning'), go = o.events.find(e => e.type === 'swarm');
  assert.ok(warn && go, 'warned and launched');
  assert.ok(o.events.indexOf(warn) < o.events.indexOf(go));
  assert.equal(warn.inSec, T.swarmWarnSec); assert.equal(warn.dir, 'south-east');
  assert.match(warn.text, /from the south-east in 10 s/); assert.ok(!hasLongDecimal(warn.text));
  assert.equal(o.spawns.filter(s => s.swarm).length >= warn.count, true);
  // threat panel shows it while pending
  const r2 = cityWithNest().r; let seen = null;
  for (let t = 0; t < T.calmDays + T.swarmEveryDays * 1.4 && !seen; t += 0.05) { r2.day += 0.05; nestsTick(r2, 0.05); if (threatView(r2).swarm) seen = threatView(r2).swarm; }
  assert.ok(seen && seen.inSec > 0 && seen.dir === 'south-east');
});

test('nests spread — onto open land only, never near the core, never past the cap', () => {
  freshTuning();
  const { r, x0, z0 } = cityWithNest();
  buildWall(r, lineTiles(x0 + 30, z0 + 36, x0 + 38, z0 + 36));
  const o = run(r, T.calmDays + T.nestSpreadDays * 6, 0.5);
  const spread = o.events.filter(e => e.type === 'nest-spread');
  assert.ok(spread.length >= 3, `spread ${spread.length}`);
  const N = r.size;
  for (const n of r.nests.slice(1)) {
    assert.equal(r.ter.water[n.z * N + n.x], 0, 'not on water');
    assert.ok(r.tiles.lot[n.z * N + n.x] < 0 && !r.tiles.wall[n.z * N + n.x] && !r.tiles.road[n.z * N + n.x], 'not on buildings');
    assert.ok(Math.hypot(n.x - (r.core.x + 1.5), n.z - (r.core.z + 1.5)) >= T.nestCoreClear, 'not near the core');
  }
  assert.equal(nestSpotOk(r, r.core.x + 3, r.core.z + 3), false);
  T.nestCap = 1; const before = r.nests.length; run(r, T.nestSpreadDays * 3, 0.5); assert.equal(r.nests.length, before); freshTuning();
});

test('directions read on the map: north is up (−z), east is +x', () => {
  freshTuning();
  const { r } = startCity(); const c = { x: r.core.x + 1.5, z: r.core.z + 1.5 };
  assert.equal(where(r, c.x + 20, c.z).dir, 'east'); assert.equal(where(r, c.x, c.z - 20).dir, 'north');
  assert.equal(where(r, c.x - 20, c.z + 20).dir, 'south-west');
});

test('clearing nests: strikes and turrets in range wear them down; a cleared nest frees its land', () => {
  freshTuning();
  const { r, x0, z0 } = cityWithNest();
  const n = r.nests[0];
  const hit = damageNests(r, n.x + 0.5, n.z + 0.5, 3, 100);
  assert.equal(hit.hit, 1); assert.ok(n.hp < 1 && n.angry > 0, 'hurt and angry');
  // a powered rail turret within reach
  r.turrets.push({ id: 'tur-rail', kind: 'rail', x: n.x - 6, z: n.z, powered: 1 });
  let cleared = []; for (let d = 0; d < 60 && !cleared.length; d++) cleared = siegeNests(r, 0.5).cleared;
  assert.equal(cleared.length, 1); assert.equal(r.nests.length, 0);
  assert.equal(ensureThreat(r).cleared, 1);
  assert.ok(r.log.some(e => /cleared/.test(e.text)));
  // an unpowered turret does nothing
  r.nests.push({ x: x0 + 34, z: z0 + 30, size: 1, hp: 1, angry: 0 }); r.turrets[0].powered = 0;
  siegeNests(r, 10); assert.equal(r.nests[0].hp, 1);
});

test('the path map: water blocks, bridges cross, walls carry their hp, the city is the goal', () => {
  freshTuning();
  const { r, x0, z0 } = cityWithNest();
  const N = r.size;
  // a river across the patch with one bridge
  for (let x = x0; x < x0 + 40; x++) r.ter.water[(z0 + 20) * N + x] = 1;
  buildRoad(r, [[x0 + 12, z0 + 19], [x0 + 12, z0 + 20], [x0 + 12, z0 + 21]]);
  assert.ok(buildWall(r, lineTiles(x0 + 20, z0 + 15, x0 + 26, z0 + 15)).ok);
  r.tiles.wallHp[(z0 + 15) * N + x0 + 22] = 50;
  const g = makeField(r);
  assert.equal(g.at(x0 + 5, z0 + 20), K.WATER);
  assert.equal(g.at(x0 + 12, z0 + 20), K.BRIDGE);
  assert.equal(g.at(x0 + 22, z0 + 15), K.WALL); assert.equal(g.hp[(z0 + 15) * N + x0 + 22], 50);
  assert.equal(g.at(r.core.x, r.core.z), K.BUILDING); assert.equal(g.dist[r.core.z * N + r.core.x], 0);
  // from south of the river the way in is over the bridge
  let x = x0 + 30.5, z = z0 + 30.5, crossed = false;
  for (let s = 0; s < 400; s++) { const [fx, fz] = g.flow(x, z); if (!fx && !fz) break; x += fx * 0.5; z += fz * 0.5; if (Math.floor(z) === z0 + 20) { crossed = true; assert.equal(Math.floor(x), x0 + 12, 'over the bridge'); } }
  assert.ok(crossed, 'the path crossed the river');
});

test('chewed walls and wrecked buildings sync back into the region', () => {
  freshTuning();
  const { r, x0, z0 } = cityWithNest();
  const N = r.size;
  assert.ok(buildWall(r, lineTiles(x0 + 20, z0 + 15, x0 + 26, z0 + 15)).ok);
  assert.ok(place(r, 'svc-park', x0 + 10, z0 + 10).ok);
  const g = makeField(r);
  const wi = (z0 + 15) * N + x0 + 21, wj = (z0 + 15) * N + x0 + 22;
  g.hp[wi] = 77;                          // chewed
  g.kind[wj] = K.LAND; g.hp[wj] = 0;      // broken
  const pi = (z0 + 10) * N + x0 + 10; g.kind[pi] = K.LAND;
  const ci = r.core.z * N + r.core.x; g.kind[ci] = K.LAND;
  const lots = r.lots.length;
  const res = syncField(r, g);
  assert.ok(res.changed);
  assert.equal(r.tiles.wallHp[wi], 77);
  assert.equal(r.tiles.wall[wj], 0);
  assert.ok(res.events.some(e => e.type === 'wall-broken' && e.x === x0 + 22));
  const wreck = res.events.find(e => e.type === 'building-wrecked'); assert.equal(wreck.id, 'svc-park'); assert.ok(wreck.name.length > 2 && !/svc-/.test(wreck.name), 'a player name, not an id');
  assert.equal(r.lots.length, lots - 1); assert.equal(r.tiles.lot[pi], -1);
  assert.ok(r.lots.some(l => l.id === 'col-core'), 'the core is never removed');
  assert.ok(res.events.some(e => e.type === 'core-hit'));
  assert.equal(g.kind[ci], K.BUILDING);
  assert.ok(ensureThreat(r).lastBreach != null);
  assert.equal(syncField(r, g).changed, false, 'nothing new the second time');
});

test('creatures from the spawner walk the path map to the wall and chew it (citykit horde)', () => {
  freshTuning();
  const { r, x0, z0 } = cityWithNest();
  // a wall ring around the core patch
  const a = x0 - 2, b = z0 - 2, c = x0 + 16, d = z0 + 14;
  const ring = [...lineTiles(a, b, c, b), ...lineTiles(c, b, c, d), ...lineTiles(c, d, a, d), ...lineTiles(a, d, a, b)];
  assert.ok(buildWall(r, ring).ok);
  assert.equal(r.tiles.wall[(z0 + 3) * r.size + c], GATE, 'a wall drawn across the road leaves a gate where the road leaves');
  let g = makeField(r);
  const h = new Horde(g);
  r.day = T.calmDays;
  let chewed = false;
  for (let s = 0; s < 3000 && !chewed; s++) {
    const dt = 1 / 15, days = dt / T.dayLengthSec; r.day += days;
    for (const sp of nestsTick(r, days).spawns) h.spawn(sp.kind, sp.x, sp.z);
    h.step(dt);
    if (s % 30 === 0) { syncField(r, g); for (const i of ring.map(([x, z]) => z * r.size + x)) if (r.tiles.wall[i] && r.tiles.wallHp[i] < 220) chewed = true; }
  }
  assert.ok(h.list.length > 0, 'creatures out');
  assert.ok(chewed, 'a wall is being chewed');
});
