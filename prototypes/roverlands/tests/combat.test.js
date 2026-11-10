// Expansion 1 M8 Rustwild: the pure combat rules (js/game/combat.js + combat-data.js) and the Rustwild Raids referee
// (js/game/jobs/combat.js) inside a real room core (js/net/room-core.js + jobs-core.js) on a pretend clock. The sites
// are the real seed-7 Rustwild copied in (tests/rustwild-sites.js), so these tests do not build the world.
//   - data: the gun seats match vehicles.json; the zone; hit points; the guns; crash damage
//   - balance: a tank clears the small camp alone; a jeep's driver has no gun; moving dodges the raiders' slow shots
//   - the raiders: turrets turn and wind up before firing, buggies chase and go home on a leash, drones circle
//   - the referee: a clear pays everyone who hit it, their passengers and anyone near the kill (each the whole amount),
//     not a far player; hits refused from a seat with no gun / too far / too fast / a wreck; vehicles lose hp only in the
//     zone and are whole again outside it; a wreck; foot players hurt; camps come back (never in front of you);
//     the level chain; every upgrade changes the play
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inZone, inPoly, groundAt, vehicleMaxHp, weaponFor, gunKind, gunRate, isMountGun, crashDamage, createCamps, resetCamp, stepCamp, stepShots, segSphere,
  damageFoe, campCleared, campPay, goalMet, goalText } from '../js/game/combat.js';
import { WEAPONS, COMBAT_VEHICLES, FOES, CAMP_LAYOUTS, RESPAWN_MS, WRECK_PATCH_MS } from '../js/game/combat-data.js';
import { combatReferee, garageVehicles } from '../js/game/jobs/combat.js';
import { REFEREES } from '../js/net/jobs-core.js';
import { createRoomCore, memoryProfiles } from '../js/net/room-core.js';
import { jobTable } from '../js/game/jobs/registry.js';
import { validate } from '../js/net/protocol.js';
import { RUST_SITES } from './rustwild-sites.js';

const JOBS = JSON.parse(readFileSync(new URL('../data/jobs.json', import.meta.url), 'utf8'));
const ACH = JSON.parse(readFileSync(new URL('../data/achievements.json', import.meta.url), 'utf8'));
const VDATA = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url), 'utf8')).vehicles;
const SHOP = JSON.parse(readFileSync(new URL('../data/shop.json', import.meta.url), 'utf8'));
const COMBAT = jobTable(JOBS).get('combat');
const VEHICLES = VDATA.filter(v => ['tank', 'hover_tank', 'trail_jeep', 'raider_buggy', 'sedan'].includes(v.id));
const Q = [0, 0, 0, 1];
const REDCUT = RUST_SITES.rustwild.camps[0];

// ------------------------------------------------------------------------------------------------------- pure rules
test('data: the combat table matches vehicles.json (gun seats and kinds); the Scrapper Buggy is a real, buyable vehicle', () => {
  for (const [kind, row] of Object.entries(COMBAT_VEHICLES)) {
    const def = VDATA.find(v => v.id === kind);
    assert.ok(def, `${kind} is in vehicles.json`);
    const guns = Object.fromEntries(def.seats.map((s, i) => [i, s.gun?.kind]).filter(([, k]) => k));
    assert.deepEqual(Object.fromEntries(Object.entries(row.guns).map(([i, k]) => [i, k])), guns, `${kind}'s gun seats`);
    for (const k of Object.values(row.guns)) assert.ok(WEAPONS[k], `${k} is a weapon`);
  }
  assert.ok(SHOP.vehicles.some(v => v.id === 'raider_buggy' && v.price > 0), 'the Dealer sells the Scrapper Buggy');
  const next = JSON.parse(readFileSync(new URL('../data/vehicles-next.json', import.meta.url), 'utf8')).vehicles;
  assert.ok(!next.some(v => v.id === 'raider_buggy'), 'moved out of vehicles-next.json');
  for (const c of RUST_SITES.rustwild.camps) assert.ok(CAMP_LAYOUTS[c.id], `${c.id} has a layout`);
  assert.equal(Object.values(CAMP_LAYOUTS).filter(L => L.fortress).length, 1, 'one fortress');
});

test('the zone: the camps are inside the Rustwild, the gate garage just outside it', () => {
  for (const c of RUST_SITES.rustwild.camps) assert.ok(inZone(RUST_SITES, c.x, c.z), c.id);
  const g = RUST_SITES.rustwild.garage;
  assert.equal(inZone(RUST_SITES, g.x, g.z), false);
  assert.equal(inZone(RUST_SITES, -1010, 930), false, 'the farm belt is not');
  assert.equal(inZone({}, 800, -600), false, 'no Rustwild in the old world');
  assert.equal(inPoly([[0, 0], [10, 0], [10, 10]], 8, 2), true);
  const grid = { x0: 0, z0: 0, step: 10, nx: 2, nz: 2, h: [0, 10, 20, 30] };
  assert.equal(groundAt(grid, 5, 5), 15); assert.equal(groundAt(grid, -1, 5, 7), 7); assert.equal(groundAt(null, 1, 1, 3), 3);
});

test('hit points, guns and crashes: armour, the second gun mount, the quick loader', () => {
  assert.equal(vehicleMaxHp('tank'), 600); assert.equal(vehicleMaxHp('tank', ['combat_armour']), 900);
  assert.equal(vehicleMaxHp('sedan'), 160, 'anything else that drives in has the default');
  assert.equal(weaponFor('tank', 0).kind, 'shell'); assert.equal(weaponFor('hover_tank', 0).kind, 'bolt');
  assert.equal(weaponFor('trail_jeep', 2).kind, 'pellet'); assert.equal(weaponFor('raider_buggy', 2).kind, 'pellet');
  assert.equal(weaponFor('trail_jeep', 0), null, 'the jeep driver has no gun of their own');
  assert.equal(weaponFor('trail_jeep', 1), null, 'nor the passenger');
  assert.equal(gunKind('trail_jeep', 0, ['combat_twin_gun']), 'pellet', 'the Second gun mount gives the driver a forward gun');
  assert.ok(isMountGun('trail_jeep', 0, ['combat_twin_gun'])); assert.ok(!isMountGun('tank', 0, ['combat_twin_gun']), 'the tank driver has the main gun already');
  assert.equal(gunKind('sedan', 0, ['combat_twin_gun']), null, 'only combat vehicles take a gun mount');
  assert.equal(gunRate('trail_jeep', 2), 6); assert.equal(gunRate('trail_jeep', 2, ['combat_fast_guns']), 9);
  assert.equal(crashDamage(8), 0); assert.equal(crashDamage(19), 70); assert.equal(crashDamage(60), 90, 'capped');
});

test('balance: a tank clears the small camp alone long before its turrets could wreck it; a jeep needs a gunner', () => {
  const camp = createCamps(RUST_SITES)[0];
  assert.equal(camp.id, 'camp_redcut');
  const hp = camp.foes.reduce((a, f) => a + f.max, 0);
  const shells = camp.foes.reduce((a, f) => a + Math.ceil(f.max / WEAPONS.shell.dmg), 0);
  const tankSecs = shells / WEAPONS.shell.rate;
  const turrets = camp.foes.filter(f => f.type === 'turret').length, dps = turrets * FOES.turret.dmg / FOES.turret.every;
  const wreckSecs = vehicleMaxHp('tank') / dps;
  assert.ok(tankSecs < 15, `tank firing time ${tankSecs.toFixed(1)} s (${shells} shells, ${hp} hp)`);
  assert.ok(wreckSecs > tankSecs * 2.5, `standing still the turrets need ${wreckSecs.toFixed(0)} s`);
  // a jeep with a gunner: ~14 s of fire, and the jeep is far softer — it has to keep moving (dodging) to win
  const jeepSecs = hp / (WEAPONS.pellet.dmg * WEAPONS.pellet.rate), jeepWreck = vehicleMaxHp('trail_jeep') / dps;
  assert.ok(jeepSecs < 20 && jeepWreck < jeepSecs, `jeep: ${jeepSecs.toFixed(1)} s to clear, ${jeepWreck.toFixed(1)} s to be wrecked standing still`);
  assert.equal(weaponFor('trail_jeep', 0), null, 'alone in a jeep you cannot shoot');
  // the fortress pays more than the small camp
  const all = createCamps(RUST_SITES);
  assert.ok(campPay(COMBAT, all[3]) > campPay(COMBAT, all[0]) * 2);
  assert.equal(campPay(COMBAT, all[0]), 120 + 25 * 2);
});

test('the raiders: a turret turns, winds up, then fires slow shots; moving dodges most of them', () => {
  const run = moving => {
    const camp = createCamps(RUST_SITES)[0];
    const shots = []; let hits = 0, fired = 0, first = null;
    const tgt = { key: 'v1', p: [REDCUT.x, 31, REDCUT.z + 60], r: 2.4 };
    for (let k = 0; k < 600; k++) {
      const dt = 0.05;
      if (moving) tgt.p = [REDCUT.x + Math.sin(k * dt * 0.4) * 40, 31, REDCUT.z + 60];
      for (const s of stepCamp(camp, dt, [tgt], { rand: () => 0.5 })) { shots.push({ ...s, life: 3.6 }); fired++; if (first == null) first = k * dt; }
      hits += stepShots(shots, dt, [tgt]).filter(h => h.target).length;
    }
    return { hits, fired, first };
  };
  const still = run(false), dodge = run(true);
  assert.ok(still.first >= FOES.turret.wind - 0.05, `no shot before the wind-up (${still.first})`);
  assert.ok(still.fired >= 18 && still.fired <= 30, `two turrets fire about every ${FOES.turret.every} s: ${still.fired}`);
  assert.ok(still.hits >= still.fired * 0.8, `a target standing still is hit: ${still.hits}/${still.fired}`);
  assert.ok(dodge.hits < still.hits * 0.6, `moving dodges: ${dodge.hits} vs ${still.hits}`);
  assert.ok(FOES.turret.speed <= 40 && FOES.drone.speed <= 40 && FOES.buggy.speed <= 60, 'every raider shot is slow enough to see');
});

test('the raiders: buggies chase to a distance, then circle; led too far they go home; drones circle overhead', () => {
  const camps = createCamps(RUST_SITES), hollow = camps[1];
  const bug = hollow.foes.find(f => f.type === 'buggy'), home = bug.home.slice();
  const tgt = { key: 'v1', p: [hollow.x + 90, 80, hollow.z], r: 2.4 };
  for (let k = 0; k < 200; k++) stepCamp(hollow, 0.05, [tgt], { rand: () => 0.5 });
  const d = Math.hypot(bug.p[0] - tgt.p[0], bug.p[2] - tgt.p[2]);
  assert.ok(d < 50, `the buggy closed in: ${d.toFixed(1)} m`);
  // the target runs off past the leash: the buggy turns for home
  tgt.p = [hollow.x + 600, 80, hollow.z];
  for (let k = 0; k < 600; k++) stepCamp(hollow, 0.05, [tgt], { rand: () => 0.5 });
  assert.ok(Math.hypot(bug.p[0] - home[0], bug.p[2] - home[2]) < 8, 'back home');
  const yard = camps[2], drone = yard.foes.find(f => f.type === 'drone');
  const near = { key: 'p2', p: [yard.x + 30, 62, yard.z + 30], r: 1 };
  for (let k = 0; k < 400; k++) stepCamp(yard, 0.05, [near], { rand: () => 0.5 });
  const dd = Math.hypot(drone.p[0] - near.p[0], drone.p[2] - near.p[2]);
  assert.ok(dd > FOES.drone.orbit - 8 && dd < FOES.drone.orbit + 8, `the drone circles at ${dd.toFixed(1)} m`);
  assert.ok(drone.p[1] > near.p[1] + 6, 'up in the air');
});

test('segment vs sphere, foes dying, a camp cleared and put back', () => {
  assert.equal(segSphere([0, 0, -5], [0, 0, 5], [0, 0, 0], 1), 0.4);
  assert.equal(segSphere([0, 3, -5], [0, 3, 5], [0, 0, 0], 1), null);
  assert.equal(segSphere([0, 0, 0.2], [0, 0, 5], [0, 0, 0], 1), 0, 'starting inside');
  const camp = createCamps(RUST_SITES)[0];
  for (const f of camp.foes) assert.equal(damageFoe(camp, f, 9999), 0);
  assert.ok(campCleared(camp));
  resetCamp(camp);
  assert.ok(camp.foes.every(f => !f.dead && f.hp === f.max) && camp.state === 'held' && camp.hold === 2);
});

test('level goals: clears, a clean clear, the fortress, all five in one run', () => {
  const L = COMBAT.levels.map(l => l.need), now = 10_000_000;
  const r = { clears: [] };
  assert.equal(goalMet(L[0], r, now), false);
  r.clears.push({ camp: 'camp_redcut', at: now - 1000, clean: false });
  assert.ok(goalMet(L[0], r, now)); assert.equal(goalMet(L[1], r, now), false, 'wrecked in that fight');
  r.clears.push({ camp: 'camp_saltpan', at: now - 500, clean: true });
  assert.ok(goalMet(L[1], r, now));
  assert.equal(goalMet(L[2], r, now), false); assert.match(goalText(L[2], r, now), /2 \/ 3/);
  r.clears.push({ camp: 'camp_redcut', at: now, clean: true });
  assert.ok(goalMet(L[2], r, now)); assert.equal(goalMet(L[2], r, now + 1900_000), false, 'only the last 30 minutes count');
  assert.equal(goalMet(L[3], r, now), false);
  r.clears.push({ camp: 'camp_ironbluff', at: now, clean: true });
  assert.ok(goalMet(L[3], r, now));
  assert.equal(goalMet(L[4], r, now), false); assert.match(goalText(L[4], r, now), /3 \/ 5/);
  r.clears.push({ camp: 'camp_dustjaw', at: now, clean: false }, { camp: 'camp_scrapper', at: now, clean: true });
  assert.ok(goalMet(L[4], r, now));
  assert.equal(COMBAT.levels.length, 5); assert.ok(COMBAT.levels.every(l => l.pay > 0 && l.need));
  assert.deepEqual(COMBAT.upgrades.map(u => u.id), ['combat_armour', 'combat_fast_guns', 'combat_twin_gun', 'combat_repair']);
});

test('protocol: the combat job messages pass; the referee is registered', () => {
  assert.equal(validate({ t: 'job', id: 'combat', step: 'hit', veh: 5, to: 17 }), null);
  assert.equal(validate({ t: 'job', id: 'combat', step: 'hit', veh: 5, to: 17, n: 1 }), null);
  assert.equal(validate({ t: 'job', id: 'combat', step: 'crash', veh: 5, n: 200 }), null);
  assert.equal(validate({ t: 'job', id: 'combat', step: 'repair', veh: 5 }), null);
  assert.equal(validate({ t: 'job', id: 'combat', step: 'hit', dmg: 999 }), 'extra:dmg');
  assert.equal(REFEREES.combat, combatReferee);
  assert.equal(garageVehicles(RUST_SITES).length, 3);
  assert.deepEqual(garageVehicles({}), []);
});

// ------------------------------------------------------------------------------------------------------- the referee
function room(opts = {}) {
  let t = 1_000_000;
  const inbox = new Map(), profiles = memoryProfiles();
  const core = createRoomCore({ code: 'RUST', mode: 'county', seed: 7, now: () => t, sites: RUST_SITES, vehicles: VEHICLES, shop: SHOP, jobs: JOBS, achievements: ACH, profiles,
    send: (pid, m) => { if (!inbox.has(pid)) inbox.set(pid, []); inbox.get(pid).push(m); }, ...opts });
  const R = {
    core, get now() { return t; },
    /** time passes in room ticks (20 a second, like the server) */
    run(ms) { const end = t + ms; while (t < end) { t += 50; core.tick(); } },
    msgs: (pid, type, k) => (inbox.get(pid) || []).filter(m => (!type || m.t === type) && (!k || m.k === k)),
    last: (pid, type, k) => { const L = R.msgs(pid, type, k); return L[L.length - 1] || null; },
    flush: () => inbox.clear(),
    join: name => core.join({ token: 'tok-' + name + '-0000000000000', name, look: { race: 'human', seed: 1 }, profileKey: 'dev:' + name }).pid,
    prof: pid => core.players.get(pid).profile,
    gold: pid => core.players.get(pid).profile.gold,
    on: (pid, x, z, y = 31) => core.message(pid, { t: 'pos', me: { p: [x, y, z], yaw: 0 } }),
    drive(pid, id, x, z, y = 31) { core.message(pid, { t: 'pos', me: { p: [x, y, z], yaw: 0, seat: [id, 0] }, ents: [{ id, p: [x, y, z], q: Q, v: [0, 0, 0], w: [0, 0, 0] }] }); },
    sit(pid, id, seat = 0) { const e = core.ents.get(id); R.on(pid, e.pose.p[0] + 1, e.pose.p[2]); core.message(pid, { t: 'seat', id, seat }); assert.equal(core.players.get(pid).seat?.[0], id, 'seated'); },
    job: (pid, step, extra = {}) => core.message(pid, { t: 'job', id: 'combat', step, ...extra }),
    ref: () => core.jobs.get('combat'),
    /** give a player a vehicle and call it to (x, z) */
    tank(pid, x, z, kind = 'tank') {
      if (!R.prof(pid).owned.vehicles.includes(kind)) R.prof(pid).owned.vehicles.push(kind);
      R.on(pid, x + 3, z);
      core.message(pid, { t: 'summon', vehicle: kind, p: [x, 31, z], yaw: 0 });
      const id = R.last(pid, 'summoned').id;
      R.sit(pid, id, 0);
      R.drive(pid, id, x, z);
      return id;
    },
    upgrade(pid, id) { const p = R.prof(pid); p.jobs.combat ||= { level: 1, done: [], upgrades: [], best: null }; p.jobs.combat.upgrades ||= []; p.jobs.combat.upgrades.push(id); core.jobs.profileChanged(pid); },
    /** fire at every raider of camp i from the seat until it is down (time passing between shots, the raiders shooting back) */
    clear(pid, veh, i, { step = 1000, max = 200 } = {}) {
      const camp = R.ref().camps[i];
      for (let n = 0; n < max && camp.state === 'held'; n++) {
        const f = camp.foes.find(x => !x.dead);
        R.job(pid, 'hit', { veh, to: f.id });
        R.run(step);
      }
      return camp;
    },
  };
  return R;
}
const denies = (R, pid) => R.msgs(pid, 'deny').filter(m => m.what === 'job').map(m => m.why);

test('the gate garage parks two Scrapper Buggies and a Trail Jeep; a new player hears the camps and their goal', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  const kinds = [...R.core.ents.values()].filter(e => e.fixture).map(e => e.kind);
  assert.deepEqual(kinds, ['raider_buggy', 'raider_buggy', 'trail_jeep']);
  const camps = R.last(a, 'job', 'camps');
  assert.equal(camps.list.length, 5); assert.ok(camps.list.every(c => c.state === 'held'));
  assert.equal(R.last(a, 'job', 'prog').text, 'Clear any raider camp');
  // the old world: no Rustwild, no referee, no fixtures
  const S = room({ mode: 'sandbox', sites: { home: { x: 0, z: 0, r: 20 }, flags: [], pads: [] } }); const s = S.join('Sam'); S.core.message(s, { t: 'start' });
  assert.equal(S.core.jobs.get('combat'), null); assert.equal(S.msgs(s, 'job').length, 0);
});

test('a tank clears Redcut Camp alone: everyone in it and near the kill paid the whole amount, a far player nothing; level 1 done', () => {
  const R = room(); const a = R.join('Ann'), b = R.join('Bo'), c = R.join('Cy'), d = R.join('Di');
  R.core.message(a, { t: 'start' });
  const tank = R.tank(a, REDCUT.x, REDCUT.z + 55);
  R.sit(b, tank, 1);
  R.on(c, -500, 500);                             // far away
  R.drive(a, tank, REDCUT.x, REDCUT.z + 55);
  R.run(300);
  assert.equal(R.ref().hpOf(tank).max, 600, 'the tank has hp in the Rustwild');
  const gen = R.ref().camps[0].foes[0];
  R.on(d, gen.p[0] + 12, gen.p[2]);               // walking beside the generator (near the last kill)
  const g0 = [a, b, c, d].map(R.gold);
  const camp = R.clear(a, tank, 0);
  assert.equal(camp.state, 'cleared');
  const pay = campPay(COMBAT, camp), lvl = COMBAT.levels[0].pay;
  const got = [a, b, c, d].map((p, k) => R.gold(p) - g0[k]);
  assert.equal(got[0], pay + lvl, 'the tank driver: the clear + level 1'); assert.equal(got[1], pay + lvl, 'the passenger the same');
  assert.equal(got[2], 0, 'the far player nothing'); assert.ok(got[3] >= pay, 'the helper near the kill the whole amount');
  assert.ok(R.ref().hpOf(tank).hp > 300, `the tank came through: ${R.ref().hpOf(tank).hp} hp`);
  assert.ok(R.msgs(a, 'job', 'shot').length > 0 && R.msgs(a, 'job', 'boom').some(m => m.hit), 'the turrets shot back and hit');
  assert.equal(R.last(a, 'job', 'cleared').level, 1);
  assert.equal(R.last(a, 'job', 'prog').text, 'Clear a camp without your vehicle being wrecked');
  assert.deepEqual(R.prof(a).jobs.combat.done, [1]);
  assert.equal(R.last(c, 'job', 'camps').list[0].state, 'cleared', 'everyone hears the camp is cleared');
});

test('refused: a seat with no gun, too far away, faster than the gun fires, outside the zone, a wreck', () => {
  const R = room(); const a = R.join('Ann'), b = R.join('Bo');
  R.core.message(a, { t: 'start' });
  const jeep = R.tank(a, REDCUT.x, REDCUT.z + 50, 'trail_jeep');
  const turret = R.ref().camps[0].foes[1];
  R.job(a, 'hit', { veh: jeep, to: turret.id });
  assert.ok(denies(R, a).includes('That seat has no gun.'), 'alone in a jeep: no gun');
  assert.equal(turret.hp, turret.max);
  // a friend on the gun does it
  R.sit(b, jeep, 2);
  R.job(b, 'hit', { veh: jeep, to: turret.id });
  assert.equal(turret.hp, turret.max - WEAPONS.pellet.dmg);
  // faster than a machine gun fires: the burst (3) and then the rate
  for (let k = 0; k < 20; k++) R.job(b, 'hit', { veh: jeep, to: turret.id });
  assert.ok(turret.max - turret.hp <= WEAPONS.pellet.dmg * 4, `spam is dropped: ${turret.max - turret.hp}`);
  // too far: drive 300 m off (still in the zone)
  R.drive(a, jeep, REDCUT.x + 300, REDCUT.z - 100);
  const hp0 = turret.hp;
  R.run(1000); R.job(b, 'hit', { veh: jeep, to: turret.id });
  assert.ok(denies(R, b).includes('Too far away to hit that.')); assert.equal(turret.hp, hp0);
  // a camp you were never near: Cy shooting at Saltpan from Redcut
  const salt = R.ref().camps[4].foes[1]; R.drive(a, jeep, REDCUT.x, REDCUT.z + 50); R.run(4000);
  R.job(b, 'hit', { veh: jeep, to: salt.id }); assert.equal(salt.hp, salt.max, 'a camp across the badlands');
  // outside the zone
  const g = RUST_SITES.rustwild.garage; R.drive(a, jeep, g.x, g.z); R.run(4000);
  R.job(b, 'hit', { veh: jeep, to: turret.id });
  assert.ok(denies(R, b).includes('Raiders only fight inside the Rustwild.'));
  assert.equal(R.ref().hpOf(jeep), null, 'out of the zone the jeep has no hp to lose');
});

test('raider fire wrecks a vehicle standing still: it stops counting, its gun is refused, the clear is not clean; empty, it is patched', () => {
  const R = room(); const a = R.join('Ann'), b = R.join('Bo');
  R.core.message(a, { t: 'start' });
  const jeep = R.tank(a, REDCUT.x, REDCUT.z + 30, 'trail_jeep');
  R.sit(b, jeep, 2);
  let n = 0;
  while (!R.ref().hpOf(jeep)?.wreck && n++ < 120) { R.drive(a, jeep, REDCUT.x, REDCUT.z + 30); R.run(500); }
  const H = R.ref().hpOf(jeep);
  assert.ok(H.wreck && H.hp === 0, 'wrecked');
  assert.ok(R.msgs(b, 'job', 'vhp').some(m => m.veh === jeep && m.wreck), 'everyone is told');
  R.job(b, 'hit', { veh: jeep, to: R.ref().camps[0].foes[1].id });
  assert.ok(denies(R, b).some(w => /wrecked/.test(w)));
  const shotsAtWreck = R.ref().shots.length; R.run(5000);
  assert.ok(!R.ref().camps[0].foes.some(f => f.target === 'v' + jeep), 'the raiders stop shooting a wreck');
  assert.ok(R.ref().rec(a).wreckAt > 0 && R.ref().rec(b).wreckAt > 0, 'both riders were in it');
  // both get out (the room hands them out of their seats); after a while nobody in it, it is patched
  R.core.message(a, { t: 'unseat' }); R.core.message(b, { t: 'unseat' }); R.on(a, RUST_SITES.rustwild.garage.x, RUST_SITES.rustwild.garage.z); R.on(b, RUST_SITES.rustwild.garage.x, RUST_SITES.rustwild.garage.z);
  R.run(WRECK_PATCH_MS + 1000);
  assert.equal(R.ref().hpOf(jeep), null, 'patched');
  assert.ok(shotsAtWreck >= 0);
});

test('people on foot in the zone are shot at (and hurt) unless knocked down; outside it they are left alone', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  R.on(a, REDCUT.x, REDCUT.z + 40);
  for (let k = 0; k < 16; k++) { R.on(a, REDCUT.x, REDCUT.z + 40); R.run(500); }
  assert.ok(R.msgs(a, 'job', 'hurt').length > 0, 'hurt on foot');
  assert.ok(R.last(a, 'job', 'hurt').dmg === FOES.turret.dmg);
  R.core.message(a, { t: 'pos', me: { p: [REDCUT.x, 31, REDCUT.z + 40], yaw: 0, a: 'down' } }); R.run(4000); R.flush();
  for (let k = 0; k < 12; k++) { R.core.message(a, { t: 'pos', me: { p: [REDCUT.x, 31, REDCUT.z + 40], yaw: 0, a: 'down' } }); R.run(500); }
  assert.equal(R.msgs(a, 'job', 'hurt').length, 0, 'a knocked-down player is not shot');
});

test('a cleared camp comes back after a few minutes — not while someone is standing in it', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  const tank = R.tank(a, REDCUT.x, REDCUT.z + 55);
  const camp = R.clear(a, tank, 0);
  assert.equal(camp.state, 'cleared');
  const row = R.last(a, 'job', 'camps').list[0];
  assert.equal(row.back, R.now - (R.now - camp.backAt), 'the camps list says when it is back');
  R.drive(a, tank, REDCUT.x, REDCUT.z + 20);
  R.run(RESPAWN_MS + 2000);
  assert.equal(camp.state, 'cleared', 'not back in front of you');
  R.drive(a, tank, REDCUT.x, REDCUT.z + 200);
  R.run(1000);
  assert.equal(camp.state, 'held'); assert.ok(camp.foes.every(f => !f.dead && f.hp === f.max));
  assert.equal(R.last(a, 'job', 'camps').list[0].state, 'held');
});

test('leaving the zone makes a vehicle whole again; a hard crash in the zone costs hp', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  const tank = R.tank(a, REDCUT.x + 200, REDCUT.z + 150);
  R.run(300);
  R.job(a, 'crash', { veh: tank, n: 190 });
  assert.equal(R.ref().hpOf(tank).hp, 600 - crashDamage(19));
  R.job(a, 'crash', { veh: tank, n: 50 });
  assert.equal(R.ref().hpOf(tank).hp, 600 - crashDamage(19), 'a soft bump costs nothing');
  const g = RUST_SITES.rustwild.garage; R.drive(a, tank, g.x, g.z); R.run(400);
  assert.equal(R.ref().hpOf(tank), null);
  assert.deepEqual(R.last(a, 'job', 'vhp'), { t: 'job', id: 'combat', k: 'vhp', veh: tank, hp: null });
  R.job(a, 'crash', { veh: tank, n: 300 }); assert.equal(R.ref().hpOf(tank), null, 'no crash damage outside');
});

test('the level chain: Redcut -> a clean clear -> three camps in 30 minutes -> the fortress -> all five', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  // shelling each camp from 250 m — past the turrets' reach and the raiders' notice (the main gun reaches 330 m)
  const order = [0, 4, 2, 3, 1];
  const hit = [];
  let tank = null;
  for (const i of order) {
    const c = RUST_SITES.rustwild.camps[i], x = c.x + (i === 2 ? -250 : 0), z = c.z + (i === 2 ? 0 : 250);
    if (tank == null) tank = R.tank(a, x, z); else R.drive(a, tank, x, z);
    R.run(600);
    R.clear(a, tank, i, { step: 900, max: 400 });
    hit.push(R.ref().camps[i].state);
    assert.ok(!R.ref().hpOf(tank)?.wreck);
  }
  assert.deepEqual(hit, Array(5).fill('cleared'));
  assert.deepEqual(R.prof(a).jobs.combat.done, [1, 2, 3, 4, 5], 'every level, in order');
  assert.match(R.last(a, 'job', 'prog').text, /Every level done/);
});

test('every upgrade changes the play: armour = more hp, quick loader = more hits through, second gun = the driver fires, repair kit once per camp', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  // armour plating
  const tank = R.tank(a, REDCUT.x + 150, REDCUT.z + 150); R.run(300);
  assert.equal(R.ref().hpOf(tank).max, 600);
  R.upgrade(a, 'combat_armour'); R.run(300);
  assert.equal(R.ref().hpOf(tank).max, 900, 'plating: half as much hp again');
  // second gun mount: a jeep driver alone can now shoot
  const R2 = room(); const b = R2.join('Bo'); R2.core.message(b, { t: 'start' });
  const jeep = R2.tank(b, REDCUT.x, REDCUT.z + 50, 'trail_jeep');
  const tur = R2.ref().camps[0].foes[1];
  R2.job(b, 'hit', { veh: jeep, to: tur.id }); assert.equal(tur.hp, tur.max, 'no gun yet');
  R2.upgrade(b, 'combat_twin_gun');
  R2.job(b, 'hit', { veh: jeep, to: tur.id }); assert.equal(tur.hp, tur.max - WEAPONS.pellet.dmg, 'the forward gun hits');
  // quick loader: over 3 seconds of holding fire, more hits get through
  const through = ups => {
    const R3 = room(); const c = R3.join('Cy'); R3.core.message(c, { t: 'start' });
    for (const u of ups) R3.upgrade(c, u);
    const j = R3.tank(c, REDCUT.x, REDCUT.z + 50, 'trail_jeep');
    const f = R3.ref().camps[0].foes[0];
    for (let k = 0; k < 60; k++) { R3.job(c, 'hit', { veh: j, to: f.id }); R3.run(50); }
    return f.max - f.hp;
  };
  const slow = through(['combat_twin_gun']), fast = through(['combat_twin_gun', 'combat_fast_guns']);
  assert.ok(fast > slow * 1.3, `the quick loader: ${fast} vs ${slow}`);
  // field repair kit: refused without it; with it, back to 60% (even a wreck), once per camp
  const R4 = room(); const d = R4.join('Di'); R4.core.message(d, { t: 'start' });
  const j4 = R4.tank(d, REDCUT.x, REDCUT.z + 30, 'trail_jeep');
  let n = 0; while (!R4.ref().hpOf(j4)?.wreck && n++ < 120) { R4.drive(d, j4, REDCUT.x, REDCUT.z + 30); R4.run(500); }
  assert.ok(R4.ref().hpOf(j4).wreck);
  R4.job(d, 'repair', { veh: j4 }); assert.ok(denies(R4, d).some(w => /Field repair kit/.test(w))); assert.ok(R4.ref().hpOf(j4).wreck);
  R4.upgrade(d, 'combat_repair');
  R4.job(d, 'repair', { veh: j4 });
  assert.equal(R4.ref().hpOf(j4).wreck, false); assert.equal(R4.ref().hpOf(j4).hp, Math.round(vehicleMaxHp('trail_jeep') * 0.6));
  assert.equal(R4.last(d, 'job', 'repaired').camp, 'Redcut Camp');
  R4.run(4000);
  R4.job(d, 'repair', { veh: j4 });
  assert.ok(denies(R4, d).some(w => /spent at Redcut Camp/.test(w)), 'once per camp');
});

test('a shack between a raider and you stops the shot (ctx.cover)', async () => {
  const { stepShots, segBox } = await import('../js/game/combat.js');
  const box = { x: 10, z: 0, hx: 2, hz: 2, y0: 0, y1: 4 };
  assert.equal(segBox([0, 1, 0], [20, 1, 0], box), 0.4);
  assert.equal(segBox([0, 6, 0], [20, 6, 0], box), null);          // over the roof
  const target = { p: [20, 1, 0], r: 1 };
  const shots = [{ p: [0, 1, 0], d: [1, 0, 0], speed: 40, dmg: 5, life: 5 }];
  const hit = stepShots(shots, 1, [target], { cover: [box] });
  assert.equal(hit.length, 1);
  assert.equal(hit[0].target, null);
  assert.ok(Math.abs(hit[0].at[0] - 8) < 1e-6);
  const open = [{ p: [0, 1, 0], d: [1, 0, 0], speed: 40, dmg: 5, life: 5 }];
  assert.equal(stepShots(open, 1, [target], {})[0].target, target);
});
