// Expansion 1 M7: the emergency + haul jobs — fire, ambulance, patrol, tow, haul — their pure rules
// (js/game/jobs/<job>.js) and their referees in the room (js/net/jobs-core.js inside js/net/room-core.js), on a pretend
// clock. The sites are the real Wayfare County (seed 7) copied into tests/m7-sites.json, so these tests do not build
// the world (tests/job-spots.test.js checks the generator gives them).
// For every job: the call, the real steps, pay to the driver AND a passenger / helper (each the whole amount), nothing
// for a player far away, the impossible steps refused (spraying from the wrong vehicle, a fire claimed out with no
// water, a patient dropped anywhere but a hospital, a wreck dropped unhooked or away from a yard, a delivery in the
// wrong town), the level chain, and every upgrade changing the play.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRoomCore, memoryProfiles } from '../js/net/room-core.js';
import { REFEREES } from '../js/net/jobs-core.js';
import { validate } from '../js/net/protocol.js';
import { fireRules, createFire, growFire, douse, firePay, fireMeets, fireSites, hydrants, sevOf, HEAT_PER_SEV, GROW_SECS, TANK } from '../js/game/jobs/fire.js';
import { ambRules, ambPay, ambMeets, patientSpots, BUMP } from '../js/game/jobs/ambulance.js';
import { patrolRules, patrolPay, patrolMeets, addHit, chaseFor, HIT_MAX } from '../js/game/jobs/patrol.js';
import { towRules, towPay, towMeets, wreckKind, WINCH_FORCE, HEAVY_CRAWL } from '../js/game/jobs/tow.js';
import { haulRules, haulPay, haulMeets, cargoFor, destFor, knock, depots, JOLT_LOSS, STOPS } from '../js/game/jobs/haul.js';
import { stationSigns, inYard } from '../js/game/jobs/calls.js';
import { jobTable } from '../js/game/jobs/registry.js';

const json = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const SITES = JSON.parse(readFileSync(new URL('./m7-sites.json', import.meta.url), 'utf8'));
const JOBS = json('jobs.json'), T = jobTable(JOBS), VEHICLES = json('vehicles.json'), ACH = json('achievements.json');
const Q = [0, 0, 0, 1];
const place = id => SITES.places.find(p => p.id === id);

function room(opts = {}) {
  let t = 1_000_000;
  const inbox = new Map(), profiles = memoryProfiles();
  const core = createRoomCore({ code: 'JOBS', mode: 'county', seed: 7, now: () => t, sites: SITES, vehicles: VEHICLES, shop: {}, jobs: JOBS, achievements: ACH, profiles,
    send: (pid, m) => { if (!inbox.has(pid)) inbox.set(pid, []); inbox.get(pid).push(m); }, ...opts });
  const R = {
    core, advance: ms => { t += ms; core.tick(); }, get now() { return t; },
    msgs: (pid, type, k) => (inbox.get(pid) || []).filter(m => (!type || m.t === type) && (!k || m.k === k)),
    last: (pid, type, k) => { const L = R.msgs(pid, type, k); return L[L.length - 1] || null; },
    deny: pid => R.last(pid, 'deny')?.why || '',
    join(name) { const pid = core.join({ token: 'tok-' + name + '-0000000000000', name, look: { race: 'human', seed: 1 }, profileKey: 'dev:' + name }).pid; return pid; },
    gold: pid => core.players.get(pid).profile.gold,
    prof: pid => core.players.get(pid).profile,
    on: (pid, x, z, y = 30) => core.message(pid, { t: 'pos', me: { p: [x, y, z], yaw: 0 } }),
    /** pid sits in seat `seat` of vehicle `id` (walks up to it first) */
    sit(pid, id, seat = 0) { const e = core.ents.get(id), p = e.pose?.p || [(opts.sites || SITES).pads[e.pad].x, 30, (opts.sites || SITES).pads[e.pad].z]; R.on(pid, p[0] + 1, p[2], p[1] ?? 30); core.message(pid, { t: 'seat', id, seat }); },
    /** the driver of `id` reports it (and `extra` bodies it owns) at x, z */
    drive(pid, id, x, z, y = 30, extra = []) {
      core.message(pid, { t: 'pos', me: { p: [x, y, z], yaw: 0, seat: [id, 0] }, ents: [{ id, p: [x, y, z], q: Q, v: [0, 0, 0], w: [0, 0, 0] }, ...extra.map(([k, ex, ez]) => ({ id: k, p: [ex, y, ez], q: Q, v: [0, 0, 0], w: [0, 0, 0] }))] });
    },
    job: (pid, id, step, extra = {}) => core.message(pid, { t: 'job', id, step, ...extra }),
    ref: id => core.jobs.get(id),
    ent: kind => [...core.ents.values()].filter(e => e.kind === kind),
    unlock(pid, job, upTo) { const p = R.prof(pid); p.jobs ||= {}; p.jobs[job] = { level: upTo + 1, done: Array.from({ length: upTo }, (_, k) => k + 1), upgrades: p.jobs[job]?.upgrades || [] }; core.jobs.profileChanged(pid); },
    upgrade(pid, job, id) { const p = R.prof(pid); p.jobs ||= {}; p.jobs[job] ||= { level: 1, done: [], upgrades: [] }; p.jobs[job].upgrades.push(id); core.jobs.profileChanged(pid); },
    done: (pid, job) => R.prof(pid).jobs?.[job]?.done || [],
  };
  return R;
}
function setup(n = 4) {
  const R = room(); const ids = ['Ann', 'Bo', 'Cy', 'Di'].slice(0, n).map(R.join);
  R.core.message(ids[0], { t: 'start' });
  ids.forEach((pid, k) => R.on(pid, SITES.home.x + 3 * k, SITES.home.z, 29));
  return { R, ids };
}

// ----------------------------------------------------------------------------------------------------- the plumbing
test('protocol and wiring: every M7 job has a referee; job steps fit the wire; the old world gets none of them', () => {
  for (const id of ['fire', 'ambulance', 'patrol', 'tow', 'haul']) assert.ok(REFEREES[id], id);
  assert.equal(validate({ t: 'job', id: 'fire', step: 'spray', veh: 3, p: [1, 2, 3], n: 25 }), null);
  assert.equal(validate({ t: 'job', id: 'ambulance', step: 'jolt', veh: 3, n: 240 }), null);
  const { R } = setup(1);
  for (const id of ['fire', 'ambulance', 'patrol', 'tow', 'haul']) assert.ok(R.ref(id), id + ' referee in the County');
  // sites without jobSpots (the old world, the farm-only test sites) -> no M7 referee, no M7 fixtures
  const S = room({ sites: { home: { x: 0, z: 0, r: 20 }, flags: [], pads: [], places: SITES.places } });
  const s = S.join('Sam'); S.core.message(s, { t: 'start' });
  for (const id of ['fire', 'ambulance', 'patrol', 'tow', 'haul']) assert.equal(S.ref(id), null, id);
  assert.deepEqual([...S.core.ents.values()].filter(e => ['fire_truck', 'ambulance', 'tow_truck', 'delivery_van', 'trailer_tanker', 'trailer_flatbed'].includes(e.kind)), []);
});

test('fixtures: each job\'s vehicles wait at its stations, inside the yards', () => {
  const { R } = setup(1);
  const count = k => R.ent(k).length;
  assert.equal(count('fire_truck'), 2); assert.equal(count('ambulance'), 2); assert.equal(count('helicopter'), 1);
  assert.equal(count('police_car'), 2); assert.equal(count('tow_truck'), 3); assert.equal(count('delivery_van'), 4);
  assert.equal(count('trailer_tanker'), 1); assert.equal(count('trailer_flatbed'), 2);
  const inSome = (e, kind) => SITES.places.some(p => p.kind === kind && inYard(p, e.pose.p, 0));
  for (const e of R.ent('fire_truck')) assert.ok(inSome(e, 'fire_station'), 'fire truck in a fire station yard');
  for (const e of R.ent('ambulance')) assert.ok(inSome(e, 'hospital'));
  for (const e of R.ent('tow_truck')) assert.ok(inSome(e, 'tow_yard'));
  for (const e of R.ent('delivery_van')) assert.ok(inSome(e, 'depot'));
  for (const e of R.ent('police_car')) assert.ok(inSome(e, 'garage'));
  // a station sign per station
  assert.equal(stationSigns(SITES, 'fire').length, 2); assert.equal(stationSigns(SITES, 'tow').length, 3); assert.equal(stationSigns(SITES, 'haul').length, 4);
});

// ------------------------------------------------------------------------------------------------------------- fire
test('fire rules: severity climbs while left alone, holds while sprayed, grass spreads; water puts it out; upgrades change the play', () => {
  const site = { id: 'x', kind: 'grass', x: 0, z: 0, y: 0, r: 16 };
  const f = createFire({ id: 1, site, by: 1, now: 0 });
  assert.equal(sevOf(f), 2);
  growFire(f, GROW_SECS, 10_000); assert.equal(sevOf(f), 3, 'one step every GROW_SECS');
  assert.ok(f.r > 16, 'a grass fire spreads');
  const r0 = f.r; f.wetAt = 20_000; growFire(f, 1, 21_000); assert.equal(f.r, r0, 'held while sprayed');
  const heat = f.heat;
  assert.equal(douse(f, 100, fireRules(), 22_000), false); assert.equal(f.heat, heat - 25);
  const foam = createFire({ id: 2, site, by: 1, now: 0 }); douse(foam, 100, fireRules(['fire_foam']), 1); assert.equal(foam.heat, 2 * HEAT_PER_SEV - 50, 'foam: twice as fast');
  assert.equal(douse(f, 10_000, fireRules(), 23_000), true); assert.ok(f.out);
  assert.deepEqual([fireRules().reach, fireRules(['fire_long_hose']).reach], [30, 42]);
  assert.deepEqual([fireRules().tank, fireRules(['fire_big_tank']).tank], [TANK, TANK * 2]);
  assert.equal(firePay({ base: 60, per_km: 40, per_severity: 25 }, 1.5, 4), 60 + 60 + 100);
  assert.equal(fireMeets({ kind: 'grass', maxR: 40 }, { out: true, kind: 'grass', r: 39, peak: 3 }), true);
  assert.equal(fireMeets({ kind: 'grass', maxR: 40 }, { out: true, kind: 'grass', r: 41, peak: 3 }), false, 'spread too far');
  assert.equal(fireMeets({ minSev: 8 }, { out: true, kind: 'house', r: 10, peak: 7 }), false);
  assert.equal(fireMeets({ kind: 'hay' }, { out: false, kind: 'hay' }), false, 'still burning');
  assert.ok(fireSites(SITES).some(s => s.kind === 'warehouse') && fireSites(SITES).some(s => s.kind === 'hay'));
  assert.ok(hydrants(SITES).length >= 10, 'a hydrant at every town gate + the stations');
});

/** Ann starts a fire call; returns the fire and the two trucks (the one at Marrow Flats first). */
function fireCall(R, a) {
  R.job(a, 'fire', 'start');
  const call = R.last(a, 'job', 'call'); assert.ok(call, 'a call came in');
  const f = R.ref('fire').fires.get(call.fire.id);
  const [t1, t2] = R.ent('fire_truck').sort((p, q) => p.pose.p[0] - q.pose.p[0]);
  return { f, t1: t1.id, t2: t2.id };
}
const sprayAt = (R, pid, truck, f, n = 50) => R.job(pid, 'fire', 'spray', { veh: truck, p: [f.x + 1, f.y, f.z], n });

test('fire: drive there and spray it out — the crew, a second truck that helped and a bystander paid, a far player not', () => {
  const { R, ids: [a, b, c, d] } = setup();
  const { f, t1, t2 } = fireCall(R, a);
  assert.equal(f.kind, 'hay', 'level 1 is a hay fire');
  assert.match(R.last(a, 'job', 'prog').text, /hay stack — Hay fire at Marrow Barn/);
  R.sit(a, t1, 0); R.sit(b, t1, 2);                     // Ann drives, Bo on the cannon
  R.sit(c, t2, 0);
  R.drive(a, t1, f.x + 20, f.z, f.y);
  R.drive(c, t2, f.x - 26, f.z, f.y);                   // the other side, 26 m off (outside the 30 m bystander range)
  R.on(d, 900, -900);
  const g0 = [a, b, c, d].map(R.gold);
  // Bo sprays from the gunner seat; Cy helps from his truck; it goes out
  for (let k = 0; k < 30 && !f.out; k++) { sprayAt(R, b, t1, f, 40); sprayAt(R, c, t2, f, 40); R.advance(400); }
  assert.ok(f.out, 'out');
  assert.equal(R.ref('fire').fires.size, 0);
  const out = R.last(d, 'job', 'out'); assert.ok(out, 'everyone in the county hears it went out');
  const gold = out.gold;
  assert.ok(gold > 60);
  assert.deepEqual([a, b, c, d].map(R.gold).map((g, k) => g - g0[k]).map(x => x >= gold), [true, true, true, false]);
  assert.equal(R.gold(d), g0[3], 'the far player: nothing');
  // level 1 done for Ann and Bo (both had it open) -> level 2's call is a barn
  assert.deepEqual(R.done(a, 'fire'), [1]); assert.deepEqual(R.done(b, 'fire'), [1]);
  R.advance(6000);
  const n2 = fireCall(R, a).f; assert.equal(n2.kind, 'barn');
});

test('fire: refused — spraying from the wrong vehicle, from out of reach, with an empty tank; only water puts a fire out', () => {
  const { R, ids: [a] } = setup(1);
  const { f, t1 } = fireCall(R, a);
  const jeep = R.core.ents.get(R.ent('police_car')[0].id);
  R.sit(a, jeep.id, 0);
  sprayAt(R, a, jeep.id, f); assert.match(R.deny(a), /fire truck/);
  R.sit(a, t1, 0);
  R.drive(a, t1, f.x + 60, f.z, f.y);
  sprayAt(R, a, t1, f); assert.match(R.deny(a), /cannon reaches 30 m/);
  // claiming the fire is out: not a step at all
  R.job(a, 'fire', 'out', { p: [f.x, f.y, f.z] }); R.job(a, 'fire', 'done');
  assert.equal(f.out, false);
  // Long-reach cannon: 40 m away now works
  R.upgrade(a, 'fire', 'fire_long_hose'); R.drive(a, t1, f.x + 40, f.z, f.y); R.advance(6000);
  const h = f.heat; sprayAt(R, a, t1, f, 4); assert.ok(f.heat < h, 'the longer cannon reaches');
  // the tank: empty it, then a hydrant fills it (and not away from one)
  R.ref('fire').tanks.get(t1).water = 0;
  R.advance(6000); sprayAt(R, a, t1, f); assert.match(R.deny(a), /tank is empty/);
  R.advance(6000); R.job(a, 'fire', 'refill', { veh: t1 }); assert.match(R.deny(a), /hydrant/);
  const hy = hydrants(SITES)[0]; R.drive(a, t1, hy.x, hy.z, f.y); R.job(a, 'fire', 'refill', { veh: t1 });
  assert.equal(R.ref('fire').tanks.get(t1).water, TANK);
  R.upgrade(a, 'fire', 'fire_big_tank'); R.job(a, 'fire', 'refill', { veh: t1 });
  assert.equal(R.ref('fire').tanks.get(t1).water, TANK * 2, 'Bigger water tank: twice the water');
});

test('fire: the level chain — grass before 40 m, a house, then a severity 8 fire; unattended fires grow', () => {
  const { R, ids: [a] } = setup(1);
  R.unlock(a, 'fire', 2);
  const { f, t1 } = fireCall(R, a);
  assert.equal(f.kind, 'grass');
  const sev0 = sevOf(f);
  for (let k = 0; k < 50; k++) R.advance(1000);
  assert.ok(sevOf(f) > sev0, 'left alone it got worse');
  R.sit(a, t1, 0); R.drive(a, t1, f.x + 15, f.z, f.y);
  for (let k = 0; k < 60 && !f.out; k++) { sprayAt(R, a, t1, f, 60); R.advance(500); }
  assert.ok(f.out); assert.ok(f.r <= 40);
  assert.deepEqual(R.done(a, 'fire'), [1, 2, 3]);
  R.unlock(a, 'fire', 4); R.advance(6000);
  const big = fireCall(R, a).f; assert.equal(sevOf(big), 8, 'level 5 starts at severity 8');
});

// -------------------------------------------------------------------------------------------------------- ambulance
test('ambulance rules: quick + gentle bonuses, beds and soft ride from the upgrades, the goals', () => {
  const pay = { base: 50, per_km: 45, gentle_bonus: 0.5 };
  const calm = ambPay(pay, { km: 2, secs: 150, bumps: 0 }), rough = ambPay(pay, { km: 2, secs: 150, bumps: 3 }), slow = ambPay(pay, { km: 2, secs: 900, bumps: 0 });
  assert.ok(calm.quick && !slow.quick); assert.ok(calm.gold > rough.gold && rough.gold > 0 && calm.gold > slow.gold);
  assert.equal(rough.gentle, 0, 'three hard bumps: no gentle bonus (and never less than the base)');
  assert.deepEqual([ambRules().bump, ambRules(['amb_soft_ride']).bump], [BUMP, BUMP * 1.5]);
  assert.deepEqual([ambRules().beds, ambRules(['amb_two_beds']).beds], [1, 2]);
  assert.equal(ambMeets({ gentle: 0 }, { delivered: true, bumps: 1 }), false);
  assert.equal(ambMeets({ spot: 'gorge', by: 'helicopter' }, { delivered: true, spot: 'gorge', by: 'ambulance' }), false, 'the gorge by road does not count');
  const S = patientSpots(SITES); for (const k of ['crash', 'farm', 'hiker', 'gorge']) assert.ok(S[k].length, k);
});

test('ambulance: load beside the patient, drive gently to hospital — driver + passenger paid, far player not; wrong place refused', () => {
  const { R, ids: [a, b, c] } = setup(3);
  R.job(a, 'ambulance', 'start');
  const p = R.ref('ambulance').patients.get(R.last(a, 'job', 'call').patient.id);
  assert.ok(['crash', 'farm'].includes(p.spot));
  const amb = R.ent('ambulance')[0].id;
  R.sit(a, amb, 0); R.sit(b, amb, 1);
  R.drive(a, amb, p.x + 40, p.z, p.y);
  R.job(a, 'ambulance', 'load', { veh: amb }); assert.match(R.deny(a), /right beside/);
  R.drive(a, amb, p.x + 6, p.z, p.y);
  R.job(a, 'ambulance', 'load', { veh: amb }); assert.equal(p.state, 'aboard');
  // a dropped-off claim anywhere but a hospital
  R.drive(a, amb, p.x + 200, p.z, p.y); R.job(a, 'ambulance', 'drop', { veh: amb }); assert.match(R.deny(a), /hospital/);
  const h = place('port_lindell_hospital');
  R.on(c, 900, 900);
  const g0 = [a, b, c].map(R.gold);
  R.drive(a, amb, h.x, h.z, h.y); R.job(a, 'ambulance', 'drop', { veh: amb });
  const d = R.last(c, 'job', 'delivered'); assert.ok(d && d.gold > 50 && d.gentle > 0);
  assert.deepEqual([a, b, c].map(R.gold).map((g, k) => g - g0[k] >= d.gold), [true, true, false]);
  assert.deepEqual(R.done(a, 'ambulance'), [1]); assert.deepEqual(R.done(b, 'ambulance'), [1]);
  assert.equal(R.ref('ambulance').patients.size, 0);
});

test('ambulance: a hard bump spoils level 2 (soft suspension forgives it); on foot you load by standing beside them; beds', () => {
  const { R, ids: [a, b] } = setup(2);
  R.unlock(a, 'ambulance', 1);
  const amb = R.ent('ambulance')[0].id, h = place('port_lindell_hospital');
  const run = (bump) => {
    R.advance(6000); R.job(a, 'ambulance', 'start');
    const p = R.ref('ambulance').patients.get(R.last(a, 'job', 'call').patient.id);
    R.sit(a, amb, 0); R.drive(a, amb, p.x + 6, p.z, p.y); R.job(a, 'ambulance', 'load', { veh: amb });
    R.job(a, 'ambulance', 'jolt', { veh: amb, n: bump * 10 }); R.advance(1000);
    R.drive(a, amb, h.x, h.z, h.y); R.job(a, 'ambulance', 'drop', { veh: amb });
    return p;
  };
  assert.equal(run(25).bumps, 1); assert.deepEqual(R.done(a, 'ambulance'), [1], 'a hard bump: level 2 not done');
  R.upgrade(a, 'ambulance', 'amb_soft_ride');
  assert.equal(run(25).bumps, 0, 'the same bump is not hard on soft suspension'); assert.deepEqual(R.done(a, 'ambulance'), [1, 2]);
  // level 3: the hiker on the switchbacks; Bo walks up and loads on foot, beside them
  R.advance(6000); R.job(a, 'ambulance', 'start');
  const p = R.ref('ambulance').patients.get(R.last(a, 'job', 'call').patient.id); assert.equal(p.spot, 'hiker');
  R.drive(a, amb, p.x + 10, p.z, p.y);
  R.on(b, p.x + 30, p.z, p.y); R.job(b, 'ambulance', 'load', { veh: amb }); assert.match(R.deny(b), /Stand beside/);
  R.on(b, p.x + 2, p.z, p.y); R.job(b, 'ambulance', 'load', { veh: amb }); assert.equal(p.state, 'aboard');
  assert.ok(p.helpers.includes(b), 'whoever loaded is paid at the hospital too');
  // one stretcher: a second patient cannot go in until the Second stretcher
  R.job(b, 'ambulance', 'start'); const q = R.ref('ambulance').patients.get(R.last(b, 'job', 'call').patient.id);
  R.drive(a, amb, q.x + 5, q.z, q.y); R.job(a, 'ambulance', 'load', { veh: amb }); assert.match(R.deny(a), /stretcher is taken/);
  R.upgrade(a, 'ambulance', 'amb_two_beds'); R.advance(6000); R.job(a, 'ambulance', 'load', { veh: amb }); assert.equal(q.state, 'aboard');
});

// ----------------------------------------------------------------------------------------------------------- patrol
test('patrol rules: hits fill the meter (capped), pay falls with time, the routes per level, upgrades', () => {
  const r = { meter: 0, stopped: false };
  assert.equal(addHit(r, 500), false); assert.equal(r.meter, HIT_MAX, 'one hit is capped');
  addHit(r, 30); addHit(r, 30); assert.equal(addHit(r, 30), true); assert.ok(r.stopped);
  assert.ok(patrolPay({ base: 80, per_speed: 4 }, 30) > patrolPay({ base: 80, per_speed: 4 }, 100));
  assert.equal(patrolPay({ base: 80, per_speed: 4 }, 500), 80, 'never less than the base');
  const routes = SITES.jobSpots.chase;
  assert.equal(chaseFor(T.get('patrol').levels[1], routes, 7, 0).route, 'mountain');
  assert.equal(chaseFor(T.get('patrol').levels[2], routes, 7, 0).cars, 2);
  assert.ok(chaseFor(T.get('patrol').levels[3], routes, 7, 0).fast);
  assert.notEqual(chaseFor(T.get('patrol').levels[0], routes, 7, 0).route, 'mountain', 'level 1 is not the switchbacks');
  assert.deepEqual([patrolRules().topScale, patrolRules(['patrol_engine']).topScale], [1, 1.25]);
  assert.deepEqual([patrolRules().spikes, patrolRules(['patrol_spikes']).spikes], [false, true]);
  assert.equal(patrolMeets({ convoy: 2 }, { stopped: true, cars: 1 }), false);
});

test('patrol: a runaway nobody may drive; hits only count with the siren on; the crew paid, a far player not', () => {
  const { R, ids: [a, b, c] } = setup(3);
  R.job(a, 'patrol', 'start');
  const call = R.last(a, 'job', 'call'); assert.equal(call.list.length, 1);
  const run = R.ref('patrol').runs.get(call.list[0].id), car = R.core.ents.get(run.ent);
  assert.equal(car.kind, 'sedan'); assert.equal(car.owner, a, 'the one who took the call simulates it first');
  R.on(b, car.pose.p[0] + 1, car.pose.p[2]); R.core.message(b, { t: 'seat', id: car.id, seat: 0 }); assert.match(R.deny(b), /broken down|tow/i);
  const cop = R.ent('police_car')[0].id;
  R.sit(a, cop, 0); R.sit(b, cop, 1);
  const [x, , z] = car.pose.p;
  R.drive(a, cop, x + 4, z, car.pose.p[1]);
  R.job(a, 'patrol', 'hit', { veh: car.id, to: cop, n: 30 }); assert.match(R.deny(a), /Siren on first/);
  assert.equal(run.meter, 0);
  R.core.message(a, { t: 'act', id: cop, what: 'siren', on: true });
  R.on(c, 1300, -1300);
  const g0 = [a, b, c].map(R.gold);
  for (let k = 0; k < 6 && !run.stopped; k++) { R.job(a, 'patrol', 'hit', { veh: car.id, to: cop, n: 30 }); R.advance(300); }
  assert.ok(run.stopped);
  const st = R.last(c, 'job', 'stopped'); assert.ok(st.gold > 80);
  assert.deepEqual([a, b, c].map(R.gold).map((g, k) => g - g0[k] >= st.gold), [true, true, false]);
  assert.deepEqual(R.done(a, 'patrol'), [1]);
  // a hit from a patrol car far from the runaway is not believed
  R.advance(31_000);
  assert.equal(R.core.ents.has(car.id), false, 'a stopped runaway is taken away after a while');
});

test('patrol: the convoy needs both cars; the stinger strip needs its upgrade and slows the runaway', () => {
  const { R, ids: [a] } = setup(1);
  R.unlock(a, 'patrol', 2);
  R.job(a, 'patrol', 'start');
  const list = R.last(a, 'job', 'call').list; assert.equal(list.length, 2, 'two runaways');
  const cop = R.ent('police_car')[0].id; R.sit(a, cop, 0); R.core.message(a, { t: 'act', id: cop, what: 'siren', on: true });
  const r1 = R.ref('patrol').runs.get(list[0].id), r2 = R.ref('patrol').runs.get(list[1].id);
  const e1 = R.core.ents.get(r1.ent);
  R.drive(a, cop, e1.pose.p[0] + 3, e1.pose.p[2], e1.pose.p[1]);
  for (let k = 0; k < 6; k++) { R.job(a, 'patrol', 'hit', { veh: r1.ent, to: cop, n: 30 }); R.advance(300); }
  assert.ok(r1.stopped); assert.deepEqual(R.done(a, 'patrol'), [1, 2], 'one of two stopped: level 3 not yet');
  // the stinger strip: refused without the upgrade, then dropped where the second runaway drives over it
  const e2 = R.core.ents.get(r2.ent);
  R.drive(a, cop, e2.pose.p[0] + 3, e2.pose.p[2], e2.pose.p[1]);
  R.job(a, 'patrol', 'spike', { p: [e2.pose.p[0] + 3, e2.pose.p[1], e2.pose.p[2]] }); assert.match(R.deny(a), /Stinger strip upgrade/);
  R.upgrade(a, 'patrol', 'patrol_spikes'); R.advance(6000);
  R.job(a, 'patrol', 'spike', { p: [e2.pose.p[0] + 3, e2.pose.p[1], e2.pose.p[2]] });
  assert.equal(R.ref('patrol').spikes.length, 1);
  R.job(a, 'patrol', 'spiked', { veh: r2.ent });
  assert.ok(r2.slow); assert.equal(r2.meter, 35);
  for (let k = 0; k < 4 && !r2.stopped; k++) { R.job(a, 'patrol', 'hit', { veh: r2.ent, to: cop, n: 30 }); R.advance(300); }
  assert.deepEqual(R.done(a, 'patrol'), [1, 2, 3], 'both stopped: the convoy level');
});

// -------------------------------------------------------------------------------------------------------------- tow
test('tow rules: the winch and the heavy hitch change the play; pay by distance', () => {
  assert.deepEqual([towRules().winch, towRules(['tow_winch']).winch], [WINCH_FORCE, WINCH_FORCE * 2]);
  assert.deepEqual([towRules().heavyTop, towRules(['tow_heavy']).heavyTop], [HEAVY_CRAWL, null]);
  assert.equal(wreckKind('heavy'), 'semi_truck'); assert.equal(wreckKind('ditch'), 'sedan');
  assert.ok(towPay({ base: 40, per_km: 50 }, 2) > towPay({ base: 40, per_km: 50 }, 1));
  assert.equal(towMeets({ spot: 'cliff' }, { towed: true, spot: 'ditch' }), false);
});

test('tow: hook the wreck, bring it to the yard — driver + passenger paid, far player not; unhooked / wrong place refused', () => {
  const { R, ids: [a, b, c] } = setup(3);
  R.job(a, 'tow', 'start');
  const w = R.ref('tow').wrecks.get(R.last(a, 'job', 'call').wreck.id), car = R.core.ents.get(w.ent);
  assert.equal(w.spot, 'shoulder'); assert.equal(car.kind, 'sedan');
  R.on(b, car.pose.p[0] + 1, car.pose.p[2]); R.core.message(b, { t: 'seat', id: car.id, seat: 0 }); assert.match(R.deny(b), /tow truck/);
  const truck = R.ent('tow_truck')[0].id;
  R.sit(a, truck, 0); R.sit(b, truck, 1);
  const [x, , z] = car.pose.p;
  R.drive(a, truck, x + 50, z); R.job(a, 'tow', 'hook', { veh: car.id, to: truck }); assert.match(R.deny(a), /right up to it/);
  R.drive(a, truck, x + 5, z);
  R.job(a, 'tow', 'drop', { veh: car.id, to: truck }); assert.match(R.deny(a), /Hook it up first/);
  R.job(a, 'tow', 'hook', { veh: car.id, to: truck }); assert.equal(w.hooked, truck);
  // the truck's machine now owns the wreck (the hitch asked for it) and reports both
  R.core.message(a, { t: 'own', id: car.id });
  R.drive(a, truck, x + 300, z, 30, [[car.id, x + 306, z]]);
  R.job(a, 'tow', 'drop', { veh: car.id, to: truck }); assert.match(R.deny(a), /tow yard/);
  const y = place('port_lindell_tow_yard');
  R.on(c, 1200, 1200);
  const g0 = [a, b, c].map(R.gold);
  R.drive(a, truck, y.x, y.z, 36, [[car.id, y.x + 6, y.z]]);
  R.job(a, 'tow', 'drop', { veh: car.id, to: truck });
  const tw = R.last(c, 'job', 'towed'); assert.ok(tw && tw.gold > 40);
  assert.deepEqual([a, b, c].map(R.gold).map((g, k) => g - g0[k] >= tw.gold), [true, true, false]);
  assert.equal(R.core.ents.has(car.id), false, 'the wreck is gone from the room');
  assert.deepEqual(R.done(a, 'tow'), [1]);
  R.advance(6000); R.job(a, 'tow', 'start');
  assert.equal(R.ref('tow').wrecks.get(R.last(a, 'job', 'call').wreck.id).spot, 'ditch', 'level 2: in a ditch');
});

// ------------------------------------------------------------------------------------------------------------- haul
test('haul rules: the cargo by rig, where it goes, condition trims (never removes) the pay, upgrades change the play', () => {
  assert.equal(cargoFor('delivery_van'), 'parcels'); assert.equal(cargoFor('semi_truck', 'trailer_box'), 'box');
  assert.equal(cargoFor('semi_truck', 'trailer_tanker'), 'tanker'); assert.equal(cargoFor('semi_truck', 'trailer_flatbed', 5), 'rocket');
  assert.equal(cargoFor('semi_truck', null), null, 'a semi with no trailer carries nothing');
  const D = depots(SITES), pl = D.find(d => d.city === 'port_lindell');
  assert.equal(destFor('tanker', pl, SITES).place.city, 'highgate');
  const other = D.filter(d => d.city !== 'port_lindell').sort((p, q) => Math.hypot(p.x - pl.x, p.z - pl.z) - Math.hypot(q.x - pl.x, q.z - pl.z));
  assert.equal(destFor('box', pl, SITES).place.city, other[0].city, 'the nearest other town');
  assert.equal(destFor('box', pl, SITES, haulRules(['haul_sleeper'])).place.city, 'copperton', 'Long-haul cab: the farthest');
  assert.equal(destFor('parcels', pl, SITES).list.length, STOPS); assert.equal(destFor('parcels', pl, SITES, haulRules(['haul_sleeper'])).list.length, 5);
  assert.equal(destFor('machine', pl, SITES).kind, 'launch');
  const l = { cond: 100 }; knock(l); assert.equal(l.cond, 100 - JOLT_LOSS);
  const m = { cond: 100 }; knock(m, haulRules(['haul_air_ride'])); assert.equal(m.cond, 100 - JOLT_LOSS / 2, 'air ride: half the knock');
  const pay = { base: 40, per_km: 35, per_tonne: 15 };
  assert.ok(haulPay(pay, { km: 1, tonnes: 12, cond: 100 }) > haulPay(pay, { km: 1, tonnes: 12, cond: 0 }));
  assert.ok(haulPay(pay, { km: 1, tonnes: 12, cond: 0 }) > 0, 'a battered load still pays');
  assert.equal(haulMeets({ cargo: 'tanker' }, { delivered: true, cargo: 'box' }), false);
});

test('haul: parcels around town stop by stop — driver + passenger paid each stop, a far player not; loading away from a depot refused', () => {
  const { R, ids: [a, b, c] } = setup(3);
  R.job(a, 'haul', 'start'); assert.match(R.last(a, 'job', 'order').text, /Parcel Van/);
  const pl = place('port_lindell_depot');
  const van = R.ent('delivery_van').find(e => inYard(pl, e.pose.p, 0)).id;
  R.sit(a, van, 0); R.sit(b, van, 1);
  R.drive(a, van, pl.x + 200, pl.z, 36); R.job(a, 'haul', 'load', { veh: van }); assert.match(R.deny(a), /depot yard/);
  R.drive(a, van, pl.x, pl.z, 36); R.job(a, 'haul', 'load', { veh: van });
  const L = R.ref('haul').loads.get(van); assert.equal(L.cargo, 'parcels'); assert.equal(L.dest.list.length, STOPS);
  R.on(c, -1300, 1300);
  const g0 = [a, b, c].map(R.gold);
  for (const s of L.dest.list.slice()) { R.drive(a, van, s.x, s.z, 36); R.job(a, 'haul', 'drop', { veh: van }); R.advance(500); }
  assert.equal(R.ref('haul').loads.size, 0);
  assert.ok(R.gold(a) > g0[0] && R.gold(b) - g0[1] === R.gold(a) - g0[0], 'driver and passenger paid the same');
  assert.equal(R.gold(c), g0[2]);
  assert.deepEqual(R.done(a, 'haul'), [1]);
});

test('haul: a semi + box trailer — wrong town refused, right town paid less for a battered load', () => {
  // the test sites have no pads (no parked semis): park one + a box trailer the way the depot pads do
  const pl = place('port_lindell_depot');
  const sites = { ...SITES, pads: [{ x: pl.x - 20, z: pl.z, y: 36.4, yaw: 0, vehicle: 'semi_truck', area: 'port_lindell_depot' }, { x: pl.x + 20, z: pl.z, y: 36.4, yaw: 0, vehicle: 'trailer_box', area: 'port_lindell_depot' }] };
  const R = room({ sites }); const a = R.join('Ann'); R.core.message(a, { t: 'start' }); R.on(a, pl.x, pl.z, 36);
  R.unlock(a, 'haul', 1);
  const semi = R.ent('semi_truck')[0].id, box = R.ent('trailer_box')[0].id;
  R.sit(a, semi, 0); R.core.message(a, { t: 'own', id: box });
  R.drive(a, semi, pl.x, pl.z, 36, [[box, pl.x, pl.z + 8]]);
  R.job(a, 'haul', 'load', { veh: semi }); assert.match(R.deny(a), /Hitch a trailer/);
  R.advance(6000); R.job(a, 'haul', 'load', { veh: semi, to: box });
  const L = R.ref('haul').loads.get(box); assert.equal(L.cargo, 'box'); assert.notEqual(L.dest.place.city, 'port_lindell');
  for (let k = 0; k < 4; k++) { R.job(a, 'haul', 'jolt', { veh: semi, to: box, n: 300 }); R.advance(1000); }
  assert.equal(L.cond, 100 - 4 * JOLT_LOSS);
  const cu = place('copperton_depot'); assert.notEqual(L.dest.place.city, 'copperton');
  R.drive(a, semi, cu.x, cu.z, 56, [[box, cu.x, cu.z + 8]]);
  R.job(a, 'haul', 'drop', { veh: semi, to: box }); assert.match(R.deny(a), new RegExp('goes to ' + L.dest.place.name));
  const mf = L.dest.place, g0 = R.gold(a);
  R.drive(a, semi, mf.x, mf.z, mf.y, [[box, mf.x, mf.z + 8]]);
  R.job(a, 'haul', 'drop', { veh: semi, to: box });
  const d = R.last(a, 'job', 'delivered'), full = haulPay(T.get('haul').pay, { km: Math.hypot(pl.x - mf.x, pl.z - mf.z) / 1000, tonnes: 12, cond: 100 });
  assert.ok(d.gold < full && d.gold > full * 0.6, 'battered: a bit less, never nothing');
  assert.equal(R.gold(a) - g0 >= d.gold, true);
  assert.deepEqual(R.done(a, 'haul'), [1, 2]);
});
