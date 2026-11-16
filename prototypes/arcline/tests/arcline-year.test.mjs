// One game year of a founded city, everything running together the way main.js will: the city tick (people moving in
// on their own), passing ships answered automatically (strikes bought and fired at the big swarm, supply crates
// landing), nests and the wilds sending creatures into a
// real citykit horde that flocks along the path map and chews the walls, turrets shooting back, damage synced into the
// region. Then the player leaves and the city keeps earning.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startCity, freshTuning } from './arcline-setup.mjs';
import { T } from '../js/sim/tuning.js';
import { lineTiles, rectTiles, buildRoad, paintZone, place, buildLine, buildWall, buildTurret, ZONE } from '../js/sim/build.js';
import { tick } from '../js/sim/city.js';
import { shipsTick, answer, ensureShips, useStrike, strikeImpact } from '../js/sim/ships.js';
import { nestsTick, makeField, syncField, ensureThreat } from '../js/sim/nests.js';
import { awayTick, awaySummary } from '../js/sim/away.js';
import { Horde } from '../../../citykit/js/world/horde.js';
import { Defence } from '../../../citykit/js/world/defence.js';

test('a year in a founded city: people move in, supplies land, the calm holds, swarms are announced, nests spread, walls get chewed, away earns', () => {
  freshTuning();
  T.shipEveryMin = 3;            // ~30 game days between ships so a year sees plenty (the knob, moved for the test)
  const { r, x0, z0 } = startCity({ comms: true });
  // a small city, the same shape city.test.mjs grows
  for (const sx of [x0 + 10, x0 + 20, x0 + 28]) assert.ok(buildRoad(r, lineTiles(sx, z0 + 4, sx, z0 + 30)).ok);
  assert.ok(paintZone(r, rectTiles(x0 + 11, z0 + 6, x0 + 14, z0 + 28), ZONE.R).ok);
  assert.ok(paintZone(r, rectTiles(x0 + 6, z0 + 8, x0 + 9, z0 + 28), ZONE.R).ok);
  assert.ok(paintZone(r, rectTiles(x0 + 16, z0 + 5, x0 + 19, z0 + 20), ZONE.C).ok);
  assert.ok(paintZone(r, rectTiles(x0 + 21, z0 + 5, x0 + 26, z0 + 20), ZONE.I).ok);
  r.ter.water[(z0 + 5) * r.size + x0 + 30] = 1;
  assert.ok(place(r, 'svc-water', x0 + 30, z0 + 6).ok);
  assert.ok(buildLine(r, lineTiles(x0 + 30, z0 + 8, x0 + 6, z0 + 8), 'pipe').ok);
  assert.ok(place(r, 'svc-power', x0 + 30, z0 + 11).ok);
  // a wall ring with a gate where the main road leaves, and a nest out to the south-east
  const a = x0 - 2, b = z0 - 2, c = x0 + 33, d = z0 + 33;
  r.money += 50000;
  const ring = [...lineTiles(a, b, c, b), ...lineTiles(c, b, c, d), ...lineTiles(c, d, a, d), ...lineTiles(a, d, a, b)].filter(([x, z]) => !r.ter.water[z * r.size + x] && !(x === c && z === z0 + 3));
  assert.ok(buildWall(r, ring).ok);
  assert.ok(buildWall(r, [[c, z0 + 3]], 'gate').ok);
  r.nests = r.nests.filter(n => !(n.x >= a && n.x <= c && n.z >= b && n.z <= d));   // the ring encloses only the city
  r.nests.push({ x: x0 + 37, z: z0 + 37, size: 1, hp: 1, angry: 0 });
  // pulse guns every ~9 tiles just inside the wall (wildlife comes from every side: it hits where defence is thin)
  r.money += 30000;
  let built = 0;
  for (let k = 0; k <= 4; k++) {
    const u = Math.round(a + 1 + k * (c - a - 2) / 4), v = Math.round(b + 1 + k * (d - b - 2) / 4);
    for (const [tx, tz] of [[u, b + 1], [u, d - 1], [a + 1, v], [c - 1, v]]) for (const [ox, oz] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0]]) { if (buildTurret(r, 'tur-pulse', tx + ox, tz + oz).ok) { built++; break; } }
  }
  assert.ok(built >= 14, `turrets: ${built}`);
  // and a few inside, on unzoned strips between the zones: anything that slips through a breach is met
  for (const [tx, tz, id] of [[15, 9, 'tur-pulse'], [15, 19, 'tur-pulse'], [15, 29, 'tur-pulse'], [27, 9, 'tur-pulse'], [27, 23, 'tur-pulse'], [5, 13, 'tur-pulse'], [5, 25, 'tur-pulse'], [22, 25, 'tur-pulse']])
    assert.ok(buildTurret(r, id, x0 + tx, z0 + tz).ok, `inner turret ${tx},${tz}`);
  r.money = Math.max(r.money, 60000); r.stock.crystal = 300;

  let g = makeField(r);
  const horde = new Horde(g), def = new Defence(horde);
  for (const t of r.turrets) def.add(t.kind, t.x, t.z);

  const log = { firstSpawnDay: null, supplies: 0, warnings: [], swarms: [], swarmSpawnsBeforeWarning: 0, spreads: 0, minWallHp: Infinity, wallsBroken: 0, strikes: 0, strikeKills: 0, spawned: 0 };
  const DT = 1 / 30, days = DT / T.dayLengthSec, wallMax = 220;
  const pendingStrikes = [];
  for (let step = 0; r.day < 360; step++) {
    tick(r, days);
    // ships: buy a strike charge when we can; refuse merchants; count the free supply crates
    for (const e of shipsTick(r, days)) {
      if (e.type === 'landing' && e.supply) { log.supplies++; continue; }
      if (e.type !== 'ship-arrived') continue;
      const s = e.ship;
      assert.notEqual(s.kind, 'settlers', 'no ship brings people');
      if (s.kind === 'warship' && s.choices[0].ok) assert.ok(answer(r, s.id, 1).ok);
      else answer(r, s.id, 'refuse');
    }
    // the threat
    const o = nestsTick(r, days, { field: g, alive: horde.list.length });
    for (const e of o.events) {
      if (e.type === 'swarm-warning') log.warnings.push({ day: r.day, ...e });
      if (e.type === 'swarm') {
        log.swarms.push({ day: r.day, ...e });
        const st = useStrike(r, e.x + 0.5, e.z + 0.5);
        if (st.ok) pendingStrikes.push({ at: step + Math.round(st.strike.fallSec / DT), strike: st.strike });
      }
      if (e.type === 'nest-spread') log.spreads++;
    }
    for (const s of o.spawns) {
      if (log.firstSpawnDay == null) log.firstSpawnDay = r.day;
      if (s.swarm && !log.warnings.length) log.swarmSpawnsBeforeWarning++;
      horde.spawn(s.kind, s.x, s.z); log.spawned++;
    }
    for (const p of pendingStrikes.filter(p => p.at <= step)) { const hit = strikeImpact(r, horde, p.strike); log.strikes++; log.strikeKills += hit.killed; pendingStrikes.splice(pendingStrikes.indexOf(p), 1); }
    horde.step(DT); def.step(DT);
    // damage back into the region every second; rebuild the path map when something broke
    if (step % 30 === 0) {
      const res = syncField(r, g);
      log.wallsBroken += res.events.filter(e => e.type === 'wall-broken').length;
      for (let i = 0; i < r.tiles.wall.length; i++) if (r.tiles.wall[i] && r.tiles.wall[i] !== 9 && r.tiles.wallHp[i] < log.minWallHp) log.minWallHp = r.tiles.wallHp[i];
      for (const e of res.events) if (e.type === 'turret-wrecked') def.turrets = def.turrets.filter(t => !(t.x === e.x && t.z === e.z));
      // the player patches broken wall tiles every few days (wall repair itself is defence.js's job, later)
      if (step % Math.round(5 * T.dayLengthSec / DT) === 0) { const fix = ring.filter(([x, z]) => !r.tiles.wall[z * r.size + x]); if (fix.length && buildWall(r, fix).ok) res.changed = true; if (!r.tiles.wall[(z0 + 3) * r.size + c] && buildWall(r, [[c, z0 + 3]], 'gate').ok) res.changed = true; }
      if (res.changed) { g = makeField(r); horde.grid = g; }
    }
  }

  // people move in on their own (immigration), and supply crates came down
  assert.ok(r.people.moved > 0, 'newcomers moved in');
  assert.ok(r.people.total > T.foundingSettlers * 2, `living here: ${r.people.total}`);
  assert.ok(log.supplies >= 360 / T.supplyEveryDays * 0.6, `supply crates: ${log.supplies}`);
  // creatures, but none in the calm
  assert.ok(log.spawned > 50, `creatures came: ${log.spawned}`);
  assert.ok(log.firstSpawnDay >= T.calmDays, `first creature on day ${log.firstSpawnDay}`);
  // big swarms are announced first, by the warning time
  assert.ok(log.warnings.length >= 5 && log.swarms.length >= 5, `swarms ${log.swarms.length}`);
  assert.equal(log.swarmSpawnsBeforeWarning, 0);
  for (let k = 0; k < log.swarms.length; k++) {
    const lead = (log.swarms[k].day - log.warnings[k].day) * T.dayLengthSec;
    assert.ok(lead >= T.swarmWarnSec - DT * 2, `swarm ${k} warned ${lead.toFixed(1)} s ahead`);
    assert.equal(log.swarms[k].dir, log.warnings[k].dir);
  }
  // nests spread; walls took the punishment
  assert.ok(log.spreads >= 3, `spread ${log.spreads}`);
  assert.ok(log.minWallHp < wallMax || log.wallsBroken > 0, `walls chewed: lowest ${log.minWallHp}, broken ${log.wallsBroken}`);
  assert.ok(ensureThreat(r).spawned === log.spawned);
  // a strike charge bought from a warship was fired at a swarm (when one came and money allowed)
  if (ensureShips(r).history.some(h => h.kind === 'warship' && h.how !== 'missed' && h.how !== 'refused')) assert.ok(log.strikes > 0);

  // away: the city earns at its last rates, nothing grows
  const m0 = r.money, lots = r.lots.length, people = r.people.total, rate = r.rates.money;
  awayTick(r, 30);
  const want = rate > 0 ? rate * 30 * T.awayShare : Math.max(rate * 30, Math.min(0, T.debtShutdown - m0));
  assert.ok(Math.abs(r.money - m0 - want) < 1e-6, `away money ${r.money - m0} vs ${want}`);
  assert.equal(r.lots.length, lots); assert.equal(r.people.total, people);
  assert.ok(awaySummary(r).lines.length >= 3);
  console.log(`year: ${r.people.moved} moved in, ${log.supplies} supply crates, ${r.people.total} living here, ${log.spawned} creatures, ${log.swarms.length} swarms, ${log.spreads} new nests (${r.nests.length} now), ${log.wallsBroken} wall tiles broken, lowest wall ${Math.round(log.minWallHp)} hp, ${log.strikes} strikes (${log.strikeKills} killed), ${r.lots.length} lots`);
});
