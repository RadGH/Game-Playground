// Expansion 1 M12: Moon Work — the pure rules (js/game/jobs/moon.js) and the referee in the room (js/net/jobs-core.js
// inside js/net/room-core.js), on a pretend clock. The County's sites are tests/m7-sites.json and the Moon's job sites
// tests/moon-sites.json (moonJobSites of the seed-7 Moon; the last test checks the generator still gives them).
// Sample runs, crater jumps and supply runs: the real steps, pay to the driver AND a passenger (each the whole
// amount), nothing for a player far away, the impossible steps refused (dropping samples never collected, a grab out of
// reach, a jump that was never off a ramp, a landing that does not add up, crates delivered to the wrong yard), the
// hidden job refused before the rocket launch, the level chain, and every upgrade changing the play.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRoomCore, memoryProfiles } from '../js/net/room-core.js';
import { REFEREES } from '../js/net/jobs-core.js';
import { validate } from '../js/net/protocol.js';
import { arrival, moonParking } from '../js/game/space.js';
import { moonRules, moonJobSites, moonSurveyGrid, sampleRocks, samplePay, jumpPay, cratePay, moonMeets, inRing, jumpPossible, rilleAt, flat,
  ROCKS, BIN, BIG_BIN, REACH, LAMP_REACH, RACK, BIG_RACK, JOLT, RACK_JOLT, REGROW_MS, AIR_SPEED, BOOST_SPEED } from '../js/game/jobs/moon.js';
import { jobTable } from '../js/game/jobs/registry.js';

const json = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const COUNTY = JSON.parse(readFileSync(new URL('./m7-sites.json', import.meta.url), 'utf8'));
const MOON = JSON.parse(readFileSync(new URL('./moon-sites.json', import.meta.url), 'utf8'));
const SITES = { ...COUNTY, moon: MOON };
const JOBS = json('jobs.json'), T = jobTable(JOBS), JOB = T.get('moon'), VEHICLES = json('vehicles.json'), ACH = json('achievements.json');
const Q = [0, 0, 0, 1];
const LAUNCHED = { launch_rocket: 1, orbit: 1 };

function room(opts = {}) {
  let t = 1_000_000;
  const inbox = new Map(), profiles = memoryProfiles();
  const core = createRoomCore({ code: 'MOON', mode: 'county', seed: 7, now: () => t, sites: opts.sites || SITES, vehicles: VEHICLES, shop: {}, jobs: JOBS, achievements: ACH, profiles,
    send: (pid, m) => { if (!inbox.has(pid)) inbox.set(pid, []); inbox.get(pid).push(m); } });
  const R = {
    core, advance: ms => { t += ms; core.tick(); }, get now() { return t; },
    msgs: (pid, type, k) => (inbox.get(pid) || []).filter(m => (!type || m.t === type) && (!k || m.k === k)),
    last: (pid, type, k) => { const L = R.msgs(pid, type, k); return L[L.length - 1] || null; },
    deny: pid => R.last(pid, 'deny')?.why || '',
    clearDeny: pid => { const L = inbox.get(pid) || []; for (let i = L.length - 1; i >= 0; i--) if (L[i].t === 'deny') L.splice(i, 1); },
    join(name) { return core.join({ token: 'tok-' + name + '-0000000000000', name, look: { race: 'human', seed: 1 }, profileKey: 'dev:' + name }).pid; },
    gold: pid => core.players.get(pid).profile.gold,
    prof: pid => core.players.get(pid).profile,
    /** to the Moon the M11 way (in orbit, then `go`), with the rocket's achievement as the real launch gives it */
    toMoon(pid, k = 0, launched = true) {
      if (launched) Object.assign(R.prof(pid).ach ||= {}, LAUNCHED);
      core.launch(pid);
      core.message(pid, { t: 'go', place: 'moon', at: arrival('moon', k).map(v => v ?? 0) });
      assert.equal(core.players.get(pid).place, 'moon');
    },
    on: (pid, x, z, y = 5) => core.message(pid, { t: 'pos', me: { p: [x, y, z], yaw: 0 } }),
    rovers: () => [...core.ents.values()].filter(e => e.kind === 'moon_rover' && e.place === 'moon').map(e => e.id),
    sit(pid, id, seat = 0) { const e = core.ents.get(id), p = e.pose.p; R.on(pid, p[0] + 1, p[2]); core.message(pid, { t: 'seat', id, seat }); assert.equal(e.seats[seat], pid, 'seated'); },
    drive(pid, id, x, z, y = 5) { core.message(pid, { t: 'pos', me: { p: [x, y, z], yaw: 0, seat: [id, 0] }, ents: [{ id, p: [x, y, z], q: Q, v: [0, 0, 0], w: [0, 0, 0] }] }); },
    job: (pid, step, extra = {}) => core.message(pid, { t: 'job', id: 'moon', step, ...extra }),
    ref: () => core.jobs.get('moon'),
    unlock(pid, upTo) { const p = R.prof(pid); p.jobs ||= {}; p.jobs.moon = { level: upTo + 1, done: Array.from({ length: upTo }, (_, k) => k + 1), upgrades: p.jobs.moon?.upgrades || [] }; core.jobs.profileChanged(pid); },
    upgrade(pid, id) { const p = R.prof(pid); p.jobs ||= {}; p.jobs.moon ||= { level: 1, done: [], upgrades: [] }; p.jobs.moon.upgrades.push(id); core.jobs.profileChanged(pid); },
    done: pid => R.prof(pid).jobs?.moon?.done || [],
    ach: pid => Object.keys(R.prof(pid).ach || {}),
  };
  return R;
}
function setup(names = ['Ann', 'Bo']) {
  const R = room(); const ids = names.map(R.join);
  R.core.message(ids[0], { t: 'start' });
  ids.forEach((pid, k) => R.toMoon(pid, k));
  return { R, ids, rover: R.rovers()[0], rover2: R.rovers()[1] };
}
const rocksAt = siteId => sampleRocks(MOON, 7).filter(r => MOON.samples[r.site].id === siteId);
/** Drive the rover beside a rock and grab it with the arm. */
function grabRock(R, pid, veh, rock, off = 2) { R.drive(pid, veh, rock.x + off, rock.z); R.job(pid, 'grab', { veh, n: rock.id }); }
function atDrop(R, pid, veh) { R.drive(pid, veh, MOON.drop.x + 3, MOON.drop.z); R.job(pid, 'drop', { veh }); }
const yard = id => MOON.yards.find(y => y.id === id);

// ----------------------------------------------------------------------------------------------------- pure rules
test('pure rules: rarity by kind and depth, pay by distance and rarity, jump score, crates, level needs, ring, rille', () => {
  const by = Object.fromEntries(MOON.samples.map(s => [s.id, s.rarity]));
  assert.equal(by.orrin_floor, 'rare', 'the floor of the steep Orrin Crater');
  assert.equal(by.vandry_floor, 'rare');
  assert.equal(by.scatterstone, 'common');
  assert.equal(by.rille_bend, 'uncommon');
  assert.equal(MOON.samples.filter(s => s.deep).length, 2);
  const pay = JOB.pay;
  assert.ok(samplePay(pay, { km: 1, rarity: 'rare' }) > samplePay(pay, { km: 1, rarity: 'common' }) * 2, 'a deep crater sample is worth much more');
  assert.ok(samplePay(pay, { km: 1.4, rarity: 'common' }) > samplePay(pay, { km: 0.4, rarity: 'common' }), 'further pays more');
  assert.equal(jumpPay(pay, { air: 4, dist: 40, upright: true, ring: false }), Math.round((10 + 32 + 20) * 1.5));
  assert.ok(jumpPay(pay, { air: 4, dist: 40, upright: true, ring: true }) > jumpPay(pay, { air: 4, dist: 40, upright: true }), 'the ring pays');
  assert.ok(jumpPay(pay, { air: 4, dist: 40, upright: false, ring: true }) < jumpPay(pay, { air: 4, dist: 40, upright: true }), 'upside down: no bonus, no ring');
  assert.equal(jumpPay(pay, { air: 4, dist: 40, upright: true, repeat: true }), Math.round(jumpPay(pay, { air: 4, dist: 40, upright: true }) / 2));
  assert.equal(cratePay(pay, { km: 1.5, n: 3 }), 3 * cratePay(pay, { km: 1.5, n: 1 }));
  assert.ok(moonMeets({ samples: 3 }, { samples: 3 }) && !moonMeets({ samples: 3 }, { samples: 2 }));
  assert.ok(moonMeets({ jump: 40 }, { jump: 41 }) && !moonMeets({ jump: 40 }, { jump: 39 }));
  assert.ok(moonMeets({ crates: 1, to: 'farside' }, { crates: 1, to: 'farside' }) && !moonMeets({ crates: 1, to: 'farside' }, { crates: 1, to: 'greywatch' }));
  assert.ok(!moonMeets({ crates: 1, to: 'greywatch', round: true }, { crates: 1, to: 'greywatch', round: false }));
  assert.ok(!moonMeets({}, { samples: 9 }), 'an empty need is never met by accident');
  const r = MOON.ramps.find(q => q.crater);
  assert.ok(inRing(r, [r.ring.x + 1, 0, r.ring.z]) && !inRing(r, [r.ring.x + r.ring.r + 2, 0, r.ring.z]));
  assert.ok(jumpPossible(40, 4) && !jumpPossible(400, 4) && !jumpPossible(10, 0.1) && !jumpPossible(10, 30));
  const p0 = MOON.rille.pts[0], pN = MOON.rille.pts[MOON.rille.pts.length - 1];
  assert.equal(rilleAt(MOON.rille, [p0[0], 0, p0[1]]), 0);
  assert.equal(rilleAt(MOON.rille, [pN[0], 0, pN[1]]), 1);
  assert.equal(rilleAt(MOON.rille, [MOON.drop.x, 0, MOON.drop.z]), null);
  assert.equal(sampleRocks(MOON, 7).length, MOON.samples.length * ROCKS);
  assert.deepEqual(sampleRocks(MOON, 7), sampleRocks(MOON, 7), 'same seed, same rocks');
  for (const k of sampleRocks(MOON, 7)) assert.ok(flat(k, MOON.samples[k.site]) <= MOON.samples[k.site].r, 'each rock inside its site');
});

test('every upgrade changes the play (moonRules)', () => {
  const base = moonRules([]);
  assert.equal(base.bin, BIN); assert.equal(moonRules(['moon_bin']).bin, BIG_BIN);
  assert.equal(base.reach, REACH); assert.equal(moonRules(['moon_motor']).reach, LAMP_REACH);
  assert.ok(moonRules(['moon_motor']).motor.force > 1 && moonRules(['moon_motor']).motor.top > 1 && moonRules(['moon_motor']).lamp && !base.lamp);
  assert.ok(moonRules(['moon_big_wheels']).grip > base.grip);
  assert.ok(moonRules(['moon_thrusters']).booster && !base.booster);
  assert.equal(base.airSpeed, AIR_SPEED); assert.equal(moonRules(['moon_thrusters']).airSpeed, BOOST_SPEED);
  assert.equal(base.rack, RACK); assert.equal(moonRules(['moon_rack']).rack, BIG_RACK);
  assert.equal(base.jolt, JOLT); assert.equal(moonRules(['moon_rack']).jolt, RACK_JOLT);
  // every upgrade in jobs.json is one of these, and the job's needs are all ones moonMeets knows
  for (const u of JOB.upgrades) assert.notDeepEqual(moonRules([u.id]), base, u.id + ' changes nothing');
  for (const l of JOB.levels) assert.ok(l.need && Object.keys(l.need).length, 'level ' + l.n + ' has a need');
});

// ----------------------------------------------------------------------------------------------------- the referee
test('wiring: the referee exists in the County room, job steps fit the wire, the old world has none', () => {
  assert.ok(REFEREES.moon);
  assert.equal(validate({ t: 'job', id: 'moon', step: 'grab', veh: 3, n: 4 }), null);
  assert.equal(validate({ t: 'job', id: 'moon', step: 'land', veh: 3, p: [1, 2, 3], on: true }), null);
  const { R } = setup(['Ann']);
  assert.ok(R.ref());
  assert.equal(R.rovers().length, moonParking().length);
  const S = room({ sites: { home: { x: 0, z: 0, r: 20 }, flags: [], pads: [] } });
  const s = S.join('Sam'); S.core.message(s, { t: 'start' });
  assert.equal(S.ref(), null, 'no Moon to go to from the old world');
});

test('hidden: no Moon Work before the rocket launch; the County never reaches the referee', () => {
  const R = room(); const a = R.join('Ann'); R.core.message(a, { t: 'start' });
  // in the County: the job is for the Moon only (the referee never hears it)
  R.job(a, 'start');
  assert.equal(R.msgs(a, 'job').filter(m => m.id === 'moon').length, 0);
  // on the Moon without the launch achievement (a test door): refused with the lock text
  R.toMoon(a, 0, false);
  const rv = R.rovers()[0]; R.sit(a, rv);
  const rock = rocksAt('rille_bend')[0];
  grabRock(R, a, rv, rock);
  assert.match(R.deny(a), /launch the rocket/);
  assert.equal(R.ref().bins.get(rv)?.samples.length || 0, 0);
  // the launch reveals it (as the real launch does): the same grab works
  Object.assign(R.prof(a).ach, LAUNCHED); R.advance(5000);
  grabRock(R, a, rv, rock);
  assert.equal(R.ref().bins.get(rv).samples.length, 1);
});

test('sample run: grab three with the arm, hand them in: driver + passenger each paid in full, a far friend not; level 1 for both', () => {
  const { R, ids: [a, b, c], rover } = setup(['Ann', 'Bo', 'Cy']);
  R.sit(a, rover, 0); R.sit(b, rover, 1);
  R.on(c, -900, -900);                                     // far away on the Moon
  // nothing collected: nothing to drop
  atDrop(R, a, rover);
  assert.match(R.deny(a), /Nothing in the bin/);
  const rocks = [...rocksAt('rille_bend').slice(0, 2), rocksAt('bright_pit')[0]];
  for (const k of rocks) { grabRock(R, a, rover, k); R.advance(1100); }
  assert.equal(R.ref().bins.get(rover).samples.length, 3);
  assert.equal(R.last(a, 'job', 'bins').list[0].samples.length, 3, 'everyone sees the bin');
  // a taken rock is gone for everyone until it grows back
  grabRock(R, a, rover, rocks[0]);
  assert.match(R.deny(a), /already took|full/);
  const g0 = [a, b, c].map(R.gold);
  // the drop: away from it refused, at it paid
  R.advance(5000);
  R.drive(a, rover, MOON.drop.x + 200, MOON.drop.z); R.job(a, 'drop', { veh: rover });
  assert.match(R.deny(a), /Sample Drop/);
  R.advance(5000);
  atDrop(R, a, rover);
  const d = R.last(a, 'job', 'delivered');
  assert.equal(d.what, 'samples'); assert.equal(d.n, 3);
  const expect = rocks.reduce((s, k) => s + samplePay(JOB.pay, { km: flat(MOON.samples[k.site], MOON.drop) / 1000, rarity: MOON.samples[k.site].rarity }), 0);
  assert.equal(d.gold, expect);
  const lvl = JOB.levels[0].pay;
  assert.equal(R.gold(a) - g0[0], expect + lvl, 'driver: samples + level 1');
  assert.equal(R.gold(b) - g0[1], expect + lvl, 'passenger: the whole amount too');
  assert.equal(R.gold(c), g0[2], 'a friend across the Moon gets nothing');
  assert.deepEqual(R.done(a), [1]); assert.deepEqual(R.done(b), [1]);
  assert.ok(R.ach(a).includes('moon_sample') && R.ach(b).includes('moon_sample'));
  assert.equal(R.ref().bins.get(rover).samples.length, 0);
  // the rock grows back
  R.advance(REGROW_MS + 1000);
  assert.equal(R.last(a, 'job', 'rocks').list.find(([id]) => id === rocks[0].id)[1], 1);
});

test('grabbing: out of reach refused; on foot beside it with a rover close; a full bin; the Crater lamp reaches further', () => {
  const { R, ids: [a], rover } = setup(['Ann']);
  R.sit(a, rover);
  const k = rocksAt('scatterstone')[0];
  grabRock(R, a, rover, k, REACH + 2);
  assert.match(R.deny(a), /arm reaches/);
  // on foot: beside it, but the rover is far off -> refused; parked close -> into that rover's bin
  R.drive(a, rover, k.x + 60, k.z); R.core.message(a, { t: 'unseat' });
  R.on(a, k.x + 1, k.z); R.advance(1100);
  R.job(a, 'grab', { veh: rover, n: k.id });
  assert.match(R.deny(a), /Crater Crawler close/, 'the rover is 60 m away');
  R.sit(a, rover); R.drive(a, rover, k.x + 8, k.z); R.core.message(a, { t: 'unseat' });
  R.on(a, k.x + 1, k.z); R.advance(1100);
  R.job(a, 'grab', { veh: rover, n: k.id });
  assert.equal(R.ref().bins.get(rover).samples.length, 1, 'on foot, into the rover beside');
  // the lamp: grab from 9 m
  R.upgrade(a, 'moon_motor');
  R.sit(a, rover);
  const k2 = rocksAt('scatterstone')[1];
  R.advance(1100); grabRock(R, a, rover, k2, LAMP_REACH - 2);
  assert.equal(R.ref().bins.get(rover).samples.length, 2, 'the longer arm');
  // full bin at three; the Big sample bin takes six
  const k3 = rocksAt('scatterstone')[2]; R.advance(1100); grabRock(R, a, rover, k3);
  const k4 = rocksAt('lumen_foot')[0]; R.advance(1100); R.advance(5000); grabRock(R, a, rover, k4);
  assert.match(R.deny(a), /bin is full \(3\)/);
  R.upgrade(a, 'moon_bin'); R.advance(5000); grabRock(R, a, rover, k4);
  assert.equal(R.ref().bins.get(rover).samples.length, 4);
});

test('a rare sample (steep crater floor) pays more and opens "Deep find"; the level chain runs in order', () => {
  const { R, ids: [a], rover } = setup(['Ann']);
  R.unlock(a, 4);                                    // levels 1-4 done: next is 5, Deep find
  R.sit(a, rover);
  const k = rocksAt('orrin_floor')[0];
  grabRock(R, a, rover, k);
  R.advance(2000); atDrop(R, a, rover);
  const d = R.last(a, 'job', 'delivered');
  assert.equal(d.rare, 1);
  assert.equal(d.gold, samplePay(JOB.pay, { km: flat(MOON.samples[0], MOON.drop) / 1000, rarity: 'rare' }));
  assert.ok(d.gold > 300, 'Orrin is far and deep: ' + d.gold);
  assert.deepEqual(R.done(a), [1, 2, 3, 4, 5]);
  assert.ok(R.ach(a).includes('moon_rare'));
  // a common sample would not have done level 5 (fresh player at level 5)
  const { R: R2, ids: [b], rover: rv2 } = setup(['Bo']);
  R2.unlock(b, 4); R2.sit(b, rv2);
  grabRock(R2, b, rv2, rocksAt('scatterstone')[0]); R2.advance(2000); atDrop(R2, b, rv2);
  assert.deepEqual(R2.done(b), [1, 2, 3, 4]);
});

test('crater jumps: off a ramp, timed by the room, distance from the lip; upright + ring bonus; refusals', () => {
  const { R, ids: [a, b], rover } = setup(['Ann', 'Bo']);
  R.unlock(a, 1); R.unlock(b, 1);                    // next: level 2, a 40 m jump
  R.sit(a, rover, 0); R.sit(b, rover, 1);
  const ramp = MOON.ramps.find(r => r.crater);
  // a landing with no launch: refused
  R.drive(a, rover, ramp.lip.x, ramp.lip.z + 40); R.job(a, 'land', { veh: rover, p: [ramp.lip.x, 0, ramp.lip.z + 40], on: true });
  assert.match(R.deny(a), /not off a ramp/);
  // a launch far from any ramp: refused
  R.advance(5000);
  R.drive(a, rover, ramp.lip.x + 100, ramp.lip.z); R.job(a, 'launch', { veh: rover, n: ramp.i });
  assert.match(R.deny(a), /off a ramp/);
  // the real thing: off the lip, 4.5 s in the air, down in the ring
  R.advance(5000);
  R.drive(a, rover, ramp.lip.x, ramp.lip.z); R.job(a, 'launch', { veh: rover, n: ramp.i });
  R.advance(4500);
  const p = [ramp.ring.x + 1, 0, ramp.ring.z + 1];
  R.drive(a, rover, p[0], p[2]); R.job(a, 'land', { veh: rover, p, on: true });
  const j = R.last(a, 'job', 'jump');
  assert.ok(j && j.ring && j.upright, JSON.stringify(j));
  const dist = flat(ramp.lip, p);
  assert.equal(j.dist, Math.round(dist));
  assert.ok(Math.abs(j.air - 4.5) < 0.3);
  assert.equal(j.gold, jumpPay(JOB.pay, { air: (R.now - (R.now - 4500)) / 1000, dist, upright: true, ring: true }));
  assert.deepEqual(j.by.sort(), [a, b].sort(), 'the passenger flew too');
  if (dist >= 40) { assert.ok(R.done(a).includes(2) && R.done(b).includes(2)); assert.ok(R.ach(a).includes('moon_jump')); }
  assert.ok(R.ach(a).includes('moon_ring'));
  // a landing that does not add up (100 m in half a second)
  R.advance(70000);
  R.drive(a, rover, ramp.lip.x, ramp.lip.z); R.job(a, 'launch', { veh: rover, n: ramp.i });
  R.advance(500);
  const far = [ramp.lip.x + 100, 0, ramp.lip.z];
  R.drive(a, rover, far[0], far[2]); R.job(a, 'land', { veh: rover, p: far, on: true });
  assert.match(R.deny(a), /did not add up/);
  // a slow page: its game-time air (n, tenths) is shorter than the room's clock — the shorter one counts; a page can
  // never claim MORE air than really passed
  R.advance(70000);
  R.drive(a, rover, ramp.lip.x, ramp.lip.z); R.job(a, 'launch', { veh: rover, n: ramp.i });
  R.advance(9000);
  R.drive(a, rover, p[0], p[2]); R.job(a, 'land', { veh: rover, p, on: true, n: 41 });
  assert.equal(R.last(a, 'job', 'jump').air, 4.1, 'the page\'s game time');
  R.advance(70000);
  R.drive(a, rover, ramp.lip.x, ramp.lip.z); R.job(a, 'launch', { veh: rover, n: ramp.i });
  R.advance(3000);
  R.drive(a, rover, p[0], p[2]); R.job(a, 'land', { veh: rover, p, on: true, n: 90 });
  assert.equal(R.last(a, 'job', 'jump').air, 3, 'claiming 9 s after 3 s gets 3 s');
  // the passenger cannot claim the driver's jump
  R.advance(5000);
  R.drive(a, rover, ramp.lip.x, ramp.lip.z); R.job(b, 'launch', { veh: rover, n: ramp.i });
  assert.equal(R.ref().flights.has(rover), false);
});

test('jump booster: a longer jump adds up; same ramp again within a minute pays half; 5 s hang time', () => {
  const { R, ids: [a], rover } = setup(['Ann']);
  R.sit(a, rover);
  const ramp = MOON.ramps[0];
  const jump = (secs, dist) => { R.drive(a, rover, ramp.lip.x, ramp.lip.z); R.job(a, 'launch', { veh: rover, n: ramp.i }); R.advance(secs * 1000);
    const p = [ramp.lip.x, 0, ramp.lip.z - dist]; R.drive(a, rover, p[0], p[2]); R.job(a, 'land', { veh: rover, p, on: true }); return R.last(a, 'job', 'jump'); };
  const n0 = R.msgs(a, 'job', 'jump').length;
  jump(3, AIR_SPEED * 3 + 20);
  assert.equal(R.msgs(a, 'job', 'jump').length, n0, 'too far for a plain rover');
  R.upgrade(a, 'moon_thrusters'); R.advance(2000);
  const j1 = jump(3, AIR_SPEED * 3 + 20);
  assert.ok(j1, 'the booster carries it');
  R.advance(2000);
  const j2 = jump(7.2, 60);
  assert.ok(j2.repeat, 'same ramp again'); assert.ok(R.ach(a).includes('moon_air'));
  R.advance(61000);
  assert.equal(jump(4, 40).repeat, false);
});

test('supply run: load at Greywatch, a jolt bounces a crate out, pick it up again, deliver at Farside; round trip back', () => {
  const { R, ids: [a, b], rover } = setup(['Ann', 'Bo']);
  R.unlock(a, 2); R.unlock(b, 2);                    // next: level 3, the supply run
  R.sit(a, rover, 0); R.sit(b, rover, 1);
  const G = yard('greywatch'), F = yard('farside');
  // load anywhere else: refused
  R.drive(a, rover, G.x + 200, G.z); R.job(a, 'load', { veh: rover });
  assert.match(R.deny(a), /supply yard/);
  R.advance(3000);
  R.drive(a, rover, G.x + 3, G.z); R.job(a, 'load', { veh: rover });
  let bin = R.ref().bins.get(rover);
  assert.equal(bin.crates, RACK); assert.equal(bin.to, 'farside');
  // a gentle bump: nothing; a hard landing: the crate bounces out
  R.drive(a, rover, 0, 0); R.job(a, 'jolt', { veh: rover, n: (JOLT - 5) * 10 });
  assert.equal(bin.crates, 1);
  R.advance(1500);
  R.job(a, 'jolt', { veh: rover, n: (JOLT + 20) * 10 });
  assert.equal(bin.crates, 0); assert.equal(bin.clean, false);
  const lc = [...R.ref().loose.values()][0];
  assert.ok(lc, 'a crate lies on the ground');
  // delivering with nothing aboard: refused; pick it up again (too far first)
  R.drive(a, rover, F.x, F.z); R.job(a, 'drop', { veh: rover });
  assert.match(R.deny(a), /Nothing in the bin/);
  R.advance(5000);
  R.drive(a, rover, lc.x + 30, lc.z); R.job(a, 'pick', { veh: rover, n: lc.id });
  assert.match(R.deny(a), /beside the crate/);
  R.drive(a, rover, lc.x + 2, lc.z); R.job(a, 'pick', { veh: rover, n: lc.id });
  assert.equal(bin.crates, 1); assert.equal(R.ref().loose.size, 0);
  // the wrong yard: refused
  R.advance(5000);
  R.drive(a, rover, G.x, G.z); R.job(a, 'drop', { veh: rover });
  assert.match(R.deny(a), /Farside Depot/);
  const g0 = [a, b].map(R.gold);
  R.advance(5000);
  R.drive(a, rover, F.x + 2, F.z); R.job(a, 'drop', { veh: rover });
  const d = R.last(a, 'job', 'delivered');
  assert.equal(d.what, 'crates'); assert.equal(d.to, 'farside'); assert.equal(d.clean, false);
  const km = flat(G, F) / 1000;
  assert.equal(d.gold, cratePay(JOB.pay, { km, n: 1 }));
  for (const [i, pid] of [a, b].entries()) assert.equal(R.gold(pid) - g0[i], d.gold + JOB.levels[2].pay, 'both paid in full, both get level 3');
  assert.ok(R.done(a).includes(3) && R.done(b).includes(3));
  assert.ok(R.ach(a).includes('moon_farside'));
  // round trip (level 7): not with a dropped crate on the way out
  R.unlock(a, 6);
  R.advance(3000);
  R.drive(a, rover, F.x, F.z); R.job(a, 'load', { veh: rover });
  assert.equal(R.ref().bins.get(rover).to, 'greywatch');
  assert.equal(R.ref().bins.get(rover).trip, null, 'the way out was not clean');
  R.advance(3000); R.drive(a, rover, G.x, G.z); R.job(a, 'drop', { veh: rover });
  assert.ok(!R.done(a).includes(7));
  // a clean one: Greywatch -> Farside -> Greywatch
  R.advance(3000); R.drive(a, rover, G.x, G.z); R.job(a, 'load', { veh: rover });
  R.advance(3000); R.drive(a, rover, F.x, F.z); R.job(a, 'drop', { veh: rover });
  R.advance(3000); R.job(a, 'load', { veh: rover });
  assert.equal(R.ref().bins.get(rover).trip, 'round');
  R.advance(3000); R.drive(a, rover, G.x, G.z); R.job(a, 'drop', { veh: rover });
  assert.ok(R.last(a, 'job', 'delivered').round);
  assert.ok(R.done(a).includes(7)); assert.ok(R.ach(a).includes('moon_round'));
});

test('crate rack: three crates, strapped down (a jolt that throws a plain crate out keeps them)', () => {
  const { R, ids: [a], rover } = setup(['Ann']);
  R.upgrade(a, 'moon_rack'); R.sit(a, rover);
  const G = yard('greywatch');
  R.drive(a, rover, G.x, G.z); R.job(a, 'load', { veh: rover });
  const bin = R.ref().bins.get(rover);
  assert.equal(bin.crates, BIG_RACK);
  R.job(a, 'jolt', { veh: rover, n: (JOLT + 20) * 10 });
  assert.equal(bin.crates, BIG_RACK, 'strapped');
  R.advance(1500); R.job(a, 'jolt', { veh: rover, n: (RACK_JOLT + 10) * 10 });
  assert.equal(bin.crates, BIG_RACK - 1, 'a real crash still throws one');
});

test('only the driver loads; the rille driven end to end earns its achievement (the driver, not the passenger)', () => {
  const { R, ids: [a, b], rover } = setup(['Ann', 'Bo']);
  R.sit(a, rover, 0); R.sit(b, rover, 1);
  const G = yard('greywatch');
  R.drive(a, rover, G.x, G.z); R.job(b, 'load', { veh: rover });
  assert.match(R.deny(b), /Drive a Crater Crawler/);
  // the rille: in at one end, along it, out the other -> achievement
  const pts = MOON.rille.pts, at = f => pts[Math.round(f * (pts.length - 1))];
  for (const f of [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1]) { const p = at(f); R.drive(a, rover, p[0], p[1]); R.advance(600); }
  assert.ok(R.ach(a).includes('moon_rille'), 'drove it end to end');
  assert.ok(!R.ach(b).includes('moon_rille'), 'the passenger did not drive it');
});

test('the Moon\'s job sites come from the generator (seed 7) as the fixture has them', async () => {
  const { generateWorld } = await import('../js/world/worldgen.js');
  const M = moonJobSites(generateWorld({ seed: 7, map: 'moon' }), { grid: false });
  assert.equal(JSON.stringify(M), JSON.stringify(MOON), 'tests/moon-sites.json is stale: rebuild it from moonJobSites');
  assert.equal(M.samples.length, 7); assert.equal(M.ramps.length, 6); assert.equal(M.survey.length, 4);
  assert.ok(flat(M.yards[0], M.yards[1]) > 1200, 'Farside is a real drive');
});

test('Moon survey: M10\'s kits on the Moon\'s grid — spawn, set up a Seismic Probe on Hush Flat, report at Greywatch: paid, level 4, Moon science', async () => {
  const { generateWorld } = await import('../js/world/worldgen.js');
  const grid = moonSurveyGrid(generateWorld({ seed: 7, map: 'moon' }));
  const R = room({ sites: { ...COUNTY, moon: { ...MOON, surveyGrid: grid } } });
  const [a, b] = ['Ann', 'Bo'].map(R.join);
  R.core.message(a, { t: 'start' });
  [a, b].forEach((pid, k) => R.toMoon(pid, k));
  R.prof(a).owned.kits = ['seismic_probe', 'weather_mast'];
  R.unlock(a, 3);                                         // next: level 4, Moon survey
  const flat0 = MOON.survey.find(s => s.id === 'hush_flat');
  // the page's survey glue speaks as 'survey'; on the Moon jobs-core hands it to the Moon referee's kit machine
  R.on(a, flat0.x, flat0.z, flat0.y);
  R.core.message(a, { t: 'job', id: 'survey', step: 'spawn', kit: 'seismic_probe', p: [flat0.x + 1, null, flat0.z] });
  const crate = [...R.core.ents.values()].find(e => e.kind === 'kit_crate');
  assert.ok(crate, 'a kit crate on the Moon'); assert.equal(crate.place, 'moon');
  assert.ok(R.msgs(a, 'job').some(m => m.id === 'survey' && m.k === 'crates'), 'answered as survey');
  // a bad spot first: the Weather Mast down on the flat sea is refused with the reason
  R.core.message(a, { t: 'job', id: 'survey', step: 'begin', to: crate.id });
  R.advance(9000);
  R.core.message(a, { t: 'job', id: 'survey', step: 'setup', to: crate.id });
  const sites = R.prof(a).sites || [];
  assert.equal(sites.length, 1, R.deny(a)); assert.equal(sites[0].place, 'moon'); assert.equal(sites[0].kit, 'seismic_probe');
  // report at Greywatch (the Moon's office): paid, level 4, the achievement; Bo there too gets the kit's pay
  const g0 = [a, b].map(R.gold);
  R.on(a, MOON.drop.x, MOON.drop.z, MOON.drop.y); R.on(b, MOON.drop.x + 3, MOON.drop.z, MOON.drop.y);
  R.advance(3000);
  R.core.message(a, { t: 'job', id: 'survey', step: 'report' });
  assert.ok(R.gold(a) > g0[0] + JOB.levels[3].pay, 'kit pay + level 4');
  assert.ok(R.gold(b) > g0[1], 'Bo, standing there, shares the kit pay');
  assert.ok(R.done(a).includes(4)); assert.ok(R.ach(a).includes('moon_kit'));
  // the kit stands on the Moon for everyone there (the Moon's kit machine lists it, place 'moon')
  assert.equal(R.ref().bench.sites().length, 1);
  assert.ok(R.msgs(b, 'job').some(m => m.id === 'survey' && m.k === 'sites' && m.list.length === 1), 'Bo sees it');
});
