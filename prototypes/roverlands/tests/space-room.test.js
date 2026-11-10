// Expansion 1 M11 in the referee (js/net/room-core.js), on a pretend clock, two players: buy the rocket (the pod comes
// with it), call it only onto the Skyreach pad, ride it together, the launch counts only at orbit height, both are in
// orbit at once, the Moon / the station are refused until then, both dock at Lantern Station together, the trip home is
// a landing pod in the room with you in its seat, touchdown / bail / lap earn their achievements, and the Moon's rovers
// are seen only by someone on the Moon. Same pattern as tests/room-coop.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRoomCore, memoryProfiles } from '../js/net/room-core.js';
import { SPACE, moonParking, arrival } from '../js/game/space.js';

const json = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url)));
const LAUNCH = { x: 1290, z: 1250, y: 40, pad: { x: 1290, z: 1250, r: 18 } };
const SITES = { home: { x: 0, z: 0, r: 20 }, flags: [], pads: [{ x: 5, z: 0, yaw: 0, vehicle: 'trail_jeep' }], launch: LAUNCH };
const Q = [0, 0, 0, 1];

function room() {
  let t = 1_000_000;
  const inbox = new Map(), profiles = memoryProfiles();
  const core = createRoomCore({ code: 'ROCK', mode: 'county', seed: 7, now: () => t, sites: SITES, vehicles: json('vehicles.json'), shop: json('shop.json'), achievements: json('achievements.json'), jobs: json('jobs.json'), profiles,
    send: (pid, m) => { if (!inbox.has(pid)) inbox.set(pid, []); inbox.get(pid).push(m); } });
  const R = {
    core, profiles, advance: ms => { t += ms; },
    msgs: (pid, type) => (inbox.get(pid) || []).filter(m => !type || m.t === type),
    last: (pid, type) => { const L = R.msgs(pid, type); return L[L.length - 1] || null; },
    join: name => core.join({ token: 'tok-' + name + '-0000000000000', name, look: { race: 'human', seed: 1 }, profileKey: 'dev:' + name }).pid,
    at: (pid, x, z, y = 40) => core.message(pid, { t: 'pos', me: { p: [x, y, z], yaw: 0 } }),
    fly: (pid, id, y) => core.message(pid, { t: 'pos', me: { p: [LAUNCH.x, y, LAUNCH.z], yaw: 0, seat: [id, 0] }, ents: [{ id, p: [LAUNCH.x, y, LAUNCH.z], q: Q, v: [0, 120, 0], w: [0, 0, 0] }] }),
    ent: kind => [...core.ents.values()].find(e => e.kind === kind),
    p: pid => core.players.get(pid),
    ach: pid => Object.keys(R.p(pid).profile.ach),
  };
  return R;
}

test('two friends: buy, call it to the pad, ride it, orbit together, dock together; the Moon only after the launch', () => {
  const R = room();
  const a = R.join('Ann'), b = R.join('Bo');
  R.core.message(a, { t: 'start' });
  R.p(a).profile.gold = 300000;
  // the Moon before the launch: no
  R.core.message(a, { t: 'go', place: 'moon' });
  assert.match(R.last(a, 'deny').why, /launch the rocket/);
  R.core.message(a, { t: 'buy', item: 'rocket' });
  assert.ok(R.p(a).profile.owned.vehicles.includes('rocket') && R.p(a).profile.owned.vehicles.includes('landing_pod'));
  assert.ok(R.ach(a).includes('buy_rocket'));
  // the rocket: not away from the pad, not called from across the county, not onto the grass beside the pad
  R.at(a, 0, 0);
  R.core.message(a, { t: 'summon', vehicle: 'rocket', p: [LAUNCH.x, 41, LAUNCH.z] });
  assert.match(R.last(a, 'deny').why, /Skyreach launch site/);
  R.at(a, LAUNCH.x + 30, LAUNCH.z);
  R.core.message(a, { t: 'summon', vehicle: 'rocket', p: [LAUNCH.x + 40, 41, LAUNCH.z] });
  assert.match(R.last(a, 'deny').why, /launch pad/);
  R.core.message(a, { t: 'summon', vehicle: 'landing_pod', p: [LAUNCH.x + 3, 41, LAUNCH.z] });
  assert.match(R.last(a, 'deny').why, /comes down from orbit/);
  R.core.message(a, { t: 'summon', vehicle: 'rocket', p: [LAUNCH.x, 41, LAUNCH.z] });
  const rocket = R.ent('rocket');
  assert.ok(rocket, 'on the pad (30 m away is fine for the rocket)');
  // both aboard: Ann commands, Bo rides (Bo owns no rocket — friends ride free)
  R.at(a, LAUNCH.x + 2, LAUNCH.z); R.at(b, LAUNCH.x + 2, LAUNCH.z + 1);
  R.core.message(a, { t: 'seat', id: rocket.id, seat: 0 });
  R.core.message(b, { t: 'seat', id: rocket.id, seat: 1 });
  assert.deepEqual(rocket.seats, [a, b]);
  // too low for orbit: refused; a passenger cannot claim it for a rocket they are not in
  R.fly(a, rocket.id, LAUNCH.y + 1500);
  R.core.message(a, { t: 'space', step: 'launch', id: rocket.id });
  assert.match(R.last(a, 'deny').why, /Not high enough/);
  assert.equal(R.p(a).orbit, false);
  R.fly(a, rocket.id, LAUNCH.y + SPACE.orbitAlt + 5);
  R.core.message(b, { t: 'space', step: 'launch', id: rocket.id });
  // the whole crew is in orbit at once, the rocket is gone, both earned the launch
  for (const pid of [a, b]) {
    assert.ok(R.last(pid, 'orbit'), 'orbit screen for ' + pid);
    assert.equal(R.p(pid).orbit, true); assert.equal(R.p(pid).seat, null);
    assert.ok(R.ach(pid).includes('launch_rocket') && R.ach(pid).includes('orbit'), R.ach(pid).join());
  }
  assert.equal(R.ent('rocket'), undefined);
  // dock together
  R.core.message(a, { t: 'go', place: 'station', at: arrival('station', 0) });
  R.core.message(b, { t: 'go', place: 'station', at: arrival('station', 1) });
  for (const pid of [a, b]) { assert.equal(R.p(pid).place, 'station'); assert.equal(R.last(pid, 'go').place, 'station'); assert.ok(R.ach(pid).includes('docked') && R.ach(pid).includes('station_visit')); }
  assert.equal(R.p(a).orbit, false);
  // they see each other there and nothing of the county
  R.at(b, -29, 0, 0.8); R.core.tick();
  assert.ok(R.msgs(a, 'state').some(m => m.players?.[b]), 'Ann sees Bo floating');
  assert.ok(!R.last(a, 'ents').list.some(e => e.kind === 'trail_jeep'));
  // a lap of the station
  R.core.message(a, { t: 'space', step: 'lap' });
  assert.ok(R.ach(a).includes('station_lap'));
  // on to the Moon (from the station is fine): a rover parked there, seen only on the Moon
  R.core.message(a, { t: 'go', place: 'moon', at: arrival('moon', 0).map(v => v ?? 0) });
  assert.equal(R.p(a).place, 'moon');
  const moonEnts = R.last(a, 'ents').list;
  assert.equal(moonEnts.length, moonParking().length);
  assert.ok(moonEnts.every(e => e.kind === 'moon_rover' && e.place === 'moon' && e.pose.p[1] === null), 'height left to the machine there');
  assert.ok(R.ach(a).includes('moon_landing'));
  const near = moonEnts[0];
  R.at(a, near.pose.p[0] + 4, near.pose.p[2], 0);
  R.core.message(a, { t: 'seat', id: near.id, seat: 0 });
  assert.equal(R.core.ents.get(near.id).seats[0], a, 'into the rover beside the landing pad');
  assert.equal(R.core.ents.get(near.id).owner, a);
});

test('home: a landing pod high over the county with you in it; touchdown and bailing out earn theirs; never from the ground', () => {
  const R = room();
  const a = R.join('Ann'), b = R.join('Bo');
  R.core.message(a, { t: 'start' });
  // from the county itself 'county' is no trip: no pod
  R.at(a, 10, 10);
  R.core.message(a, { t: 'go', place: 'county', at: [10, 2000, 10] });
  assert.equal(R.ent('landing_pod'), undefined);
  // in orbit (the room sets it on a real launch; here directly), then home
  for (const pid of [a, b]) { R.p(pid).orbit = true; R.p(pid).launched = true; }
  R.core.message(a, { t: 'go', place: 'county', at: [LAUNCH.x, 50, LAUNCH.z] });
  assert.match(R.last(a, 'deny').why, /high over the county/, 'a pod starts high');
  R.core.message(a, { t: 'go', place: 'county', at: [LAUNCH.x, 2640, LAUNCH.z] });
  const pod = R.ent('landing_pod');
  assert.ok(pod && pod.seats[0] === a && pod.owner === a, 'in the seat, simulating it');
  assert.deepEqual(R.p(a).seat, [pod.id, 0]);
  assert.equal(R.last(a, 'go').pod, pod.id);
  assert.ok(R.last(a, 'ents').list.some(e => e.id === pod.id && e.pose.p[1] === 2640));
  // not down yet (still high / fast): no achievement
  R.core.message(a, { t: 'pos', me: { p: [LAUNCH.x, 1500, LAUNCH.z], yaw: 0, seat: [pod.id, 0] }, ents: [{ id: pod.id, p: [LAUNCH.x, 1500, LAUNCH.z], q: Q, v: [0, -110, 0], w: [0, 0, 0] }] });
  R.core.message(a, { t: 'space', step: 'touchdown' });
  assert.ok(!R.ach(a).includes('pod_home'));
  R.core.message(a, { t: 'pos', me: { p: [LAUNCH.x, 41, LAUNCH.z], yaw: 0, seat: [pod.id, 0] }, ents: [{ id: pod.id, p: [LAUNCH.x, 41, LAUNCH.z], q: Q, v: [0, -0.5, 0], w: [0, 0, 0] }] });
  R.core.message(a, { t: 'space', step: 'touchdown' });
  assert.ok(R.ach(a).includes('pod_home'));
  // Bo bails out of his on the way down
  R.core.message(b, { t: 'go', place: 'county', at: [LAUNCH.x + 6, 2640, LAUNCH.z] });
  const podB = [...R.core.ents.values()].find(e => e.kind === 'landing_pod' && e.seats[0] === b);
  assert.ok(podB);
  R.core.message(b, { t: 'space', step: 'bail' });
  assert.ok(!R.ach(b).includes('pod_bail'), 'still in the seat: not a bail');
  R.core.message(b, { t: 'unseat' });
  R.core.message(b, { t: 'space', step: 'bail' });
  assert.ok(R.ach(b).includes('pod_bail'));
  // a lap only counts on the station
  R.core.message(b, { t: 'space', step: 'lap' });
  assert.ok(!R.ach(b).includes('station_lap'));
});

test('three somersaults in a row on the station earn Zero-g somersault; slow or too-fast spins do not count', () => {
  const R = room();
  const a = R.join('Ann');
  R.core.message(a, { t: 'start' });
  R.core.message(a, { t: 'space', step: 'spin' });                  // not on the station: nothing
  assert.equal(R.p(a).spinRun, undefined);
  R.p(a).place = 'station';
  R.core.message(a, { t: 'space', step: 'spin' }); R.advance(300);
  R.core.message(a, { t: 'space', step: 'spin' });                  // faster than a spin takes: ignored
  assert.equal(R.p(a).spinRun, 1);
  R.advance(5000); R.core.message(a, { t: 'space', step: 'spin' }); // too slow: the run starts again
  assert.equal(R.p(a).spinRun, 1);
  assert.ok(!R.ach(a).includes('station_flip'));
  R.advance(1000); R.core.message(a, { t: 'space', step: 'spin' });
  R.advance(1000); R.core.message(a, { t: 'space', step: 'spin' });
  assert.equal(R.p(a).spinRun, 3);
  assert.ok(R.ach(a).includes('station_flip'));
});
