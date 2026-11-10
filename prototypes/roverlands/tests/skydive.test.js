// Expansion 1 M9: fall damage (js/game/health.js), the jump plane + free fall + canopy (js/game/sky.js) and the
// Skydiving job's referee (js/game/jobs/skydive.js) inside a real room core on a pretend clock — two friends on one
// plane, both paid, a far one not, the level ladder, the upgrades changing the play.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHealth, fallDamage, HP_MAX, FALL } from '../js/game/health.js';
import { planFlight, flightPose, flightPhase, greenLight, holdLocal, clampHold, RAMP_END, fallRules, fallStep, openCanopy, landingScore, landingMeets, gliderDef, PLANE } from '../js/game/sky.js';
import { skydiveReferee, airportVehicles, skyTargets, plateauOf, onPlateau, BOARD_RANGE } from '../js/game/jobs/skydive.js';
// the job referee (js/net/jobs-core.js) arrives with M6 Farming; until it is in the tree the room tests are skipped
const JC = await import('../js/net/jobs-core.js').catch(() => null);
const REFEREES = JC?.REFEREES || {};
const ROOM = { skip: !REFEREES.skydive && 'needs js/net/jobs-core.js (M6)' };
import { createRoomCore, memoryProfiles } from '../js/net/room-core.js';
import { validate } from '../js/net/protocol.js';

const JOBS = JSON.parse(readFileSync(new URL('../data/jobs.json', import.meta.url), 'utf8'));
const ACH = JSON.parse(readFileSync(new URL('../data/achievements.json', import.meta.url), 'utf8'));
const SKY = JOBS.jobs.find(j => j.id === 'skydive');
const JP = { x: 350, z: 1036, y: 44, yaw: 0, r: 6 };
const SITES = {
  home: { x: -700, z: 900, r: 12 }, flags: [], pads: [{ x: -700, z: 910, yaw: 0, vehicle: 'trail_jeep' }],
  airport: { y: 44, apron: { x0: 100, z0: 1040, x1: 430, z1: 1120, y: 44 }, jumpPoint: JP },
  skyTargets: [{ id: 'a', name: 'Ring A', x: 120, z: 820, y: 40, r: 30 }, { id: 'b', name: 'Ring B', x: -60, z: 140, y: 30, r: 30 }],
  plateau: { name: 'Highgate Plateau', x: 160, z: -940, r: 280, y: 176 },
};
const VEHICLES = [{ id: 'trail_jeep', seats: [{}, {}] }, { id: 'cargo_plane', seats: [{}, {}, {}, {}, {}, {}] }, { id: 'glider', seats: [{}] }];
const Q = [0, 0, 0, 1];

// ------------------------------------------------------------------------------------------------- health
test('fall damage: nothing to 9 m/s, (v-9)*8 above, knocked down above 22 m/s', () => {
  assert.deepEqual(fallDamage(5), { dmg: 0, knock: false });
  assert.deepEqual(fallDamage(9), { dmg: 0, knock: false });
  assert.deepEqual(fallDamage(12), { dmg: 24, knock: false });
  assert.deepEqual(fallDamage(-12), { dmg: 24, knock: false }, 'the sign of the speed does not matter');
  assert.deepEqual(fallDamage(22), { dmg: 104, knock: false });
  assert.equal(fallDamage(22.5).knock, true);
  assert.equal(FALL.downSecs, 3); assert.equal(FALL.outSecs, 4); assert.equal(HP_MAX, 100);
});

test('health: hurt, knocked down for 3 s, knocked out at 0 then up after 4 s with full health', () => {
  const h = createHealth();
  assert.equal(h.shown, false, 'the bar only shows after damage');
  assert.equal(h.land(6), null);
  const a = h.land(14);
  assert.deepEqual(a, { dmg: 40, knock: false, out: false });
  assert.equal(h.hp, 60); assert.equal(h.state, 'ok'); assert.equal(h.shown, true);
  // a slow fall after a while: still hurt, the bar stays while hp < 100
  for (let i = 0; i < 600; i++) h.tick(1 / 60);
  assert.equal(h.shown, true);
  // 50 m/s = knocked out (60 hp - 328): 0, out, no movement for 4 s, then full health
  const b = h.land(50);
  assert.equal(b.out, true); assert.equal(h.hp, 0); assert.equal(h.state, 'out'); assert.equal(h.down, true);
  assert.equal(h.land(30), null, 'out cold: no more damage');
  let up = null, t = 0;
  while (!up && t < 10) { up = h.tick(0.05); t += 0.05; }
  assert.equal(up, 'up'); assert.ok(Math.abs(t - 4) < 0.11, `stood up after ${t.toFixed(2)} s`);
  assert.equal(h.hp, 100); assert.equal(h.state, 'ok');
  // over 22 m/s is always at least 104 damage, so from full health a knock-down is a knock-out
  const c = h.land(23);
  assert.equal(c.knock, true); assert.equal(c.out, true); assert.equal(h.state, 'out');
});

test('health: a knock-down with hit points left keeps you down 3 s, then up with what is left', () => {
  const h = createHealth();
  h.hp = 1000;                           // (a sturdier body than ours: the rule on its own)
  const r = h.land(23);
  assert.equal(r.knock, true); assert.equal(r.out, false); assert.equal(h.state, 'down'); assert.equal(h.hp, 1000 - 112);
  let t = 0, up = null; while (!up && t < 10) { up = h.tick(0.05); t += 0.05; }
  assert.ok(Math.abs(t - 3) < 0.11); assert.equal(h.hp, 888);
});

// ------------------------------------------------------------------------------------------------- the plane
test('a flight: boarding then the ramp open then gone; over the target leadMs after opening; stays inside the map', () => {
  const tgt = { x: 120, z: 820, y: 40 };
  const f = planFlight({ fid: 1, now: 1000, from: JP, target: tgt });
  assert.equal(flightPhase(f, 1000), 'boarding');
  assert.equal(flightPhase(f, f.openAt + 1), 'open');
  assert.equal(flightPhase(f, f.endAt + 1), 'gone');
  const over = flightPose(f, f.overAt);
  assert.ok(Math.hypot(over.p[0] - tgt.x, over.p[2] - tgt.z) < 0.5, 'passes over the target');
  assert.equal(over.p[1], PLANE.alt);
  for (const t of [f.t0, f.endAt]) { const p = flightPose(f, t).p; assert.ok(Math.abs(p[0]) < 1536 && Math.abs(p[2]) < 1536, `inside the map at ${t}: ${p}`); }
  // velocity matches the line
  const a = flightPose(f, 5000).p, b = flightPose(f, 6000).p;
  assert.ok(Math.abs(Math.hypot(b[0] - a[0], b[2] - a[2]) - PLANE.speed) < 0.01);
  assert.equal(greenLight(f, f.t0), false, 'red while boarding');
  assert.equal(greenLight(f, f.overAt), true, 'green over the target');
  assert.equal(greenLight(f, f.endAt - 10), false, 'red again well past it');
  // the same inputs make the same flight (every machine draws the same line)
  assert.deepEqual(planFlight({ fid: 1, now: 1000, from: JP, target: tgt }), f);
});

test('the hold: flat floor, the ramp slopes down when open, out past its end; walls and a shut ramp hold you in', () => {
  assert.equal(holdLocal(2), 0);
  assert.ok(holdLocal(-7) < -0.4 && holdLocal(-7) > -1.2);
  assert.equal(holdLocal(RAMP_END - 0.1), null);
  assert.equal(holdLocal(-8, false), 0);
  assert.deepEqual(clampHold(3, 9, true), [1.3, 5]);
  assert.ok(clampHold(0, -9, false)[1] > -5.75, 'shut ramp: you cannot walk onto it');
  assert.equal(clampHold(0, -9, true)[1], -9);
});

// ------------------------------------------------------------------------------------------------- free fall + canopy
function fallFrom(h, R, { open = null, brakeLast = 0 } = {}) {
  const st = { p: [0, h, 0], v: [45, 0, 0], yaw: 0, mode: 'fall' };
  let t = 0, maxV = 0;
  while (st.p[1] > 0 && t < 900) {
    if (open != null && st.mode === 'fall' && st.p[1] < open) openCanopy(st);
    const brake = brakeLast && st.mode === 'canopy' && st.p[1] < brakeLast ? 1 : 0;
    fallStep(st, { mx: 0, my: 0, brake, camYaw: 0 }, 1 / 60, R);
    maxV = Math.max(maxV, -st.v[1]); t += 1 / 60;
  }
  return { st, t, maxV, landV: -st.v[1] };
}
test('free fall reaches ~54 m/s and the plane\'s forward speed bleeds away; a canopy lands at ~5 m/s, a flare softer', () => {
  const R = fallRules([]);
  const a = fallFrom(1100, R);
  assert.ok(a.maxV > 50 && a.maxV < 56, `terminal ${a.maxV}`);
  assert.ok(Math.abs(a.st.v[0]) < 3, 'the throw from the plane is gone by the ground');
  assert.ok(fallDamage(a.landV).dmg >= 100, 'hitting the ground in free fall knocks you out');
  const b = fallFrom(1100, R, { open: 600 });
  assert.ok(b.landV > 4 && b.landV < 6, `canopy landing ${b.landV}`);
  assert.equal(fallDamage(b.landV).dmg, 0);
  const c = fallFrom(1100, R, { open: 600, brakeLast: 4 });
  assert.ok(c.landV < b.landV * 0.6, `flared ${c.landV} vs ${b.landV}`);
  // canopy opening slows from free fall within the opening time + a little
  const st = { p: [0, 900, 0], v: [0, -54, 0], yaw: 0, mode: 'fall' };
  openCanopy(st);
  for (let i = 0; i < 60 * 4; i++) fallStep(st, { brake: 0 }, 1 / 60, R);
  assert.ok(-st.v[1] < 7, `slowed to ${-st.v[1]}`);
  assert.equal(openCanopy(st), false, 'opening twice does nothing');
});

test('upgrades change the play: the Sport parachute turns faster and lands softer; the long wing glides further', () => {
  const R = fallRules([]), S = fallRules(['sky_steer_chute']);
  assert.ok(S.turn > R.turn * 1.5 && S.sink < R.sink && S.flare > R.flare && S.fwd > R.fwd);
  const turned = rules => { const st = { p: [0, 500, 0], v: [0, -5, 8], yaw: 0, mode: 'canopy', open: 5, flare: 1 }; for (let i = 0; i < 120; i++) fallStep(st, { mx: 1 }, 1 / 60, rules); return Math.abs(st.yaw); };
  assert.ok(turned(S) > turned(R) * 1.5);
  assert.ok(fallFrom(800, S, { open: 400 }).landV < fallFrom(800, R, { open: 400 }).landV);
  const def = { id: 'glider', aero: { glidePath: -0.085, cd0: 0.035, area: 15 } };
  const g = gliderDef(def, ['sky_long_wing']);
  assert.ok(g.aero.glidePath > def.aero.glidePath && g.aero.cd0 < def.aero.cd0 && g.aero.area > def.aero.area);
  assert.equal(def.aero.glidePath, -0.085, 'the shared definition is never changed');
  assert.equal(gliderDef(def, []), def);
});

test('scoring: the ring is 30 m, a bullseye within 5 m pays half again; the level goals', () => {
  assert.deepEqual(landingScore(40, SKY.pay), { onTarget: false, bullseye: false, bonus: 0 });
  const near = landingScore(3, SKY.pay), mid = landingScore(20, SKY.pay);
  assert.ok(near.bullseye && near.bonus > mid.bonus && mid.onTarget && mid.bonus > 0);
  const lv = n => SKY.levels.find(l => l.n === n).need;
  assert.ok(landingMeets(lv(1), { safe: true, d: 500 }));
  assert.ok(!landingMeets(lv(1), { safe: false, d: 0 }));
  assert.ok(landingMeets(lv(2), { safe: true, d: 25 }) && !landingMeets(lv(2), { safe: true, d: 31 }));
  assert.ok(landingMeets(lv(3), { safe: true, glider: true, onPlateau: true }) && !landingMeets(lv(3), { safe: true, glider: true, onPlateau: false }));
  assert.ok(landingMeets(lv(4), { safe: true, d: 4 }) && !landingMeets(lv(4), { safe: true, d: 6 }));
});

test('sites: airport machines on the apron, the rings, the plateau', () => {
  const v = airportVehicles(SITES);
  assert.deepEqual(v.map(x => x.kind), ['cargo_plane', 'glider', 'glider']);
  for (const x of v) assert.ok(x.x >= 100 && x.x <= 440 && x.z >= 1030 && x.z <= 1125, `${x.kind} at ${x.x},${x.z} on the apron`);
  assert.equal(skyTargets(SITES).length, 2);
  assert.ok(onPlateau(plateauOf(SITES), [160, 177, -900]) && !onPlateau(plateauOf(SITES), [160, 60, -900]));
  assert.equal(skydiveReferee({ job: SKY, sites: { home: {} }, seed: 1, now: () => 0 }), null, 'no airport (the old world): no referee');
  if (JC) assert.equal(typeof REFEREES.skydive, 'function');
  assert.equal(validate({ t: 'job', id: 'skydive', step: 'land', p: [1, 2, 3], n: 52, veh: 4 }), null);
});

// ------------------------------------------------------------------------------------------------- the referee in a room
function room() {
  let t = 1_000_000;
  const inbox = new Map(), profiles = memoryProfiles();
  const core = createRoomCore({ code: 'SKYD', mode: 'county', seed: 7, now: () => t, sites: SITES, vehicles: VEHICLES, shop: {}, jobs: JOBS, achievements: ACH, profiles,
    send: (pid, m) => { if (!inbox.has(pid)) inbox.set(pid, []); inbox.get(pid).push(m); } });
  const R = {
    core, advance: ms => { t += ms; }, get now() { return t; },
    msgs: (pid, type, k) => (inbox.get(pid) || []).filter(m => (!type || m.t === type) && (!k || m.k === k)),
    last: (pid, type, k) => { const L = R.msgs(pid, type, k); return L[L.length - 1] || null; },
    join: name => core.join({ token: 'tok-' + name + '-0000000000000', name, look: { race: 'human', seed: 1 }, profileKey: 'dev:' + name }).pid,
    gold: pid => core.players.get(pid).profile.gold,
    prof: pid => core.players.get(pid).profile,
    at: (pid, p) => core.message(pid, { t: 'pos', me: { p, yaw: 0 } }),
    job: (pid, step, extra = {}) => core.message(pid, { t: 'job', id: 'skydive', step, ...extra }),
  };
  return R;
}
const sky = R => R.core.jobs.get('skydive');
/** board at the Jump Point, wait for the ramp, jump; -> the flight */
function boardAndJump(R, pids, { glider = false, wait = 0 } = {}) {
  for (const pid of pids) { R.at(pid, [JP.x + 2, 44, JP.z]); R.job(pid, 'board', glider ? { on: true } : {}); R.advance(wait); }
  const f = R.last(pids[0], 'job', 'flight').flight;
  R.advance(f.openAt - R.now + PLANE.leadMs - 3000);
  for (const pid of pids) { const p = flightPose(f, R.now).p; R.at(pid, p); R.job(pid, 'jump', { p }); }
  return f;
}
function landAt(R, pid, f, p, speed, extra = {}) {
  R.advance(Math.ceil((f.alt - p[1]) / 75 * 1000) + 500);
  R.at(pid, p); R.job(pid, 'land', { p, n: Math.round(speed * 10), ...extra });
  return R.last(pid, 'job', 'landed');
}

test('room: the airport machines are parked (County), friends at the jump point share one plane, ride order = hold slots', ROOM, () => {
  const R = room(); const a = R.join('Ann'), b = R.join('Bo'), c = R.join('Cy');
  R.core.message(a, { t: 'start' });
  const kinds = [...R.core.ents.values()].map(e => e.kind);
  assert.ok(kinds.includes('cargo_plane') && kinds.filter(k => k === 'glider').length === 2);
  R.at(a, [JP.x, 44, JP.z]); R.job(a, 'board');
  R.advance(2000);
  R.at(b, [JP.x + 5, 44, JP.z + 3]); R.job(b, 'board');
  const fa = R.last(a, 'job', 'flight'), fb = R.last(b, 'job', 'flight');
  assert.equal(fa.flight.fid, fb.flight.fid, 'one plane for both');
  assert.deepEqual([fa.slot, fb.slot], [0, 1]);
  // everyone in the county sees the plane
  assert.ok(R.last(c, 'job', 'flights').list.some(f => f.fid === fa.flight.fid));
  // too far from the jump point: refused
  R.at(c, [JP.x + BOARD_RANGE + 20, 44, JP.z]); R.job(c, 'board');
  assert.match(R.last(c, 'deny').why, /Jump Point/);
  // past the boarding window: the next one gets a new plane
  R.advance(PLANE.boardMs);
  R.at(c, [JP.x, 44, JP.z]); R.job(c, 'board');
  assert.notEqual(R.last(c, 'job', 'flight').flight.fid, fa.flight.fid);
});

test('room: a safe landing pays both friends (each the whole amount), a far one nothing; levels go in order', ROOM, () => {
  const R = room(); const a = R.join('Ann'), b = R.join('Bo'), c = R.join('Cy');
  R.core.message(a, { t: 'start' });
  R.at(c, [-600, 30, 900]);
  const f = boardAndJump(R, [a, b], { wait: 1000 });
  const g0 = [R.gold(a), R.gold(b), R.gold(c)];
  const tg = f.target;
  // Ann lands 20 m from the target, slowly (level 1 needs a safe landing); Bo is beside her
  R.at(b, [tg.x + 22, tg.y, tg.z]);
  const L = landAt(R, a, f, [tg.x + 20, tg.y, tg.z], 4.5);
  assert.ok(L.safe && L.onTarget && L.gold > SKY.pay.base, JSON.stringify(L));
  assert.equal(L.level, 1);
  const paidA = R.gold(a) - g0[0], paidB = R.gold(b) - g0[1];
  assert.ok(paidA >= L.gold + 120, `Ann got the landing + level 1 (${paidA})`);
  assert.ok(paidB >= L.gold, `Bo, within 30 m, got the same landing pay (${paidB})`);
  assert.equal(R.gold(c), g0[2], 'far away: nothing');
  assert.deepEqual(R.prof(a).jobs.skydive.done, [1]);
  // a long canopy ride outlasts the plane's list (the referee forgets flights 2 minutes after the line ends)
  // (checked below with Bo's late landing)
  // landing twice from one jump pays once
  const before = R.gold(a); R.job(a, 'land', { p: [tg.x, tg.y, tg.z], n: 30 }); assert.equal(R.gold(a), before);
  // Bo lands too hard: no landing pay, no level
  const gb = R.gold(b);
  R.advance(240000); sky(R).tick?.(); R.core.tick();
  assert.equal(sky(R).flights.some(x => x.fid === f.fid), false, 'the plane has been forgotten');
  const LB = landAt(R, b, f, [tg.x + 3, tg.y, tg.z], 30);
  assert.equal(LB.safe, false); assert.equal(LB.gold, 0); assert.equal(R.gold(b), gb);
  // next jump on target -> level 2
  const f2 = boardAndJump(R, [a]);
  const L2 = landAt(R, a, f2, [f2.target.x + 12, f2.target.y, f2.target.z], 4);
  assert.equal(L2.level, 2);
  // level 3 needs the glider: a parachute bullseye does not skip it (level 4 waits)
  const f3 = boardAndJump(R, [a]);
  const L3 = landAt(R, a, f3, [f3.target.x + 1, f3.target.y, f3.target.z], 4);
  assert.ok(L3.bullseye); assert.equal(L3.level, null);
  assert.deepEqual(R.prof(a).jobs.skydive.done, [1, 2]);
});

test('room: too quick to be real is refused; the glider needs owning; a glider on the plateau does level 3', ROOM, () => {
  const R = room(); const a = R.join('Ann');
  R.core.message(a, { t: 'start' });
  const f = boardAndJump(R, [a]);
  R.advance(2000);
  const g = R.gold(a);
  R.at(a, [f.target.x, 40, f.target.z]); R.job(a, 'land', { p: [f.target.x, 40, f.target.z], n: 40 });
  assert.equal(R.gold(a), g); assert.match(R.last(a, 'deny').why, /too quick/);
  // a 'jump' far off the plane's line is refused (and a landing after it pays nothing)
  const b = R.join('Bo'); R.at(b, [JP.x, 44, JP.z]); R.job(b, 'board'); R.advance(PLANE.boardMs + 1000);
  R.job(b, 'jump', { p: [JP.x, 1200, JP.z + 900] });
  assert.match(R.last(b, 'deny').why, /not in the plane/);
  // glider without owning one
  R.advance(120000);
  R.at(a, [JP.x, 44, JP.z]); R.job(a, 'board', { on: true });
  assert.match(R.last(a, 'deny').why, /Soarwing Glider/);
  // own it, levels 1 + 2 done: the glider flight goes to the plateau, lower
  const P = R.prof(a); P.owned.vehicles.push('glider'); P.jobs.skydive = { level: 3, done: [1, 2], upgrades: [] };
  R.advance(10000);
  const fg = boardAndJump(R, [a], { glider: true });
  assert.equal(fg.glider, true); assert.equal(fg.target.id, 'plateau');
  assert.ok(fg.alt < PLANE.alt && fg.alt > SITES.plateau.y + 100);
  // a glider summoned beside her, she drives it
  R.core.message(a, { t: 'summon', vehicle: 'glider', p: flightPose(fg, R.now).p });
  const gid = R.last(a, 'summoned').id;
  R.core.message(a, { t: 'seat', id: gid, seat: 0 });
  const land = [SITES.plateau.x + 40, 178, SITES.plateau.z];
  R.advance(60000);
  R.core.message(a, { t: 'pos', me: { p: land, yaw: 0, seat: [gid, 0] }, ents: [{ id: gid, p: land, q: Q, v: [0, 0, 0], w: [0, 0, 0] }] });
  R.job(a, 'land', { p: land, n: 15, veh: gid });
  const L = R.last(a, 'job', 'landed');
  assert.ok(L.glider && L.plateau && L.safe, JSON.stringify(L)); assert.equal(L.level, 3);
});

test('room: High drop flies twice as high; the goal line goes to the phone', ROOM, () => {
  const R = room(); const a = R.join('Ann');
  R.core.message(a, { t: 'start' });
  R.prof(a).gold = 5000;
  R.core.message(a, { t: 'upgrade', id: 'sky_high_drop' });
  assert.ok(R.prof(a).jobs.skydive.upgrades.includes('sky_high_drop'));
  R.at(a, [JP.x, 44, JP.z]); R.job(a, 'board');
  assert.equal(R.last(a, 'job', 'flight').flight.alt, PLANE.alt * 2);
  assert.match(R.last(a, 'job', 'prog').text, /land safely/i);
});
