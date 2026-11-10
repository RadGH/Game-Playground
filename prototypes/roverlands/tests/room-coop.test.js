// Expansion 1 M2 in the referee (js/net/room-core.js + js/net/places.js), on a pretend clock: the profile sent on join
// and on every change, buying priced by the room, grant + shared job pay (everyone in the job vehicle or within 30 m —
// each gets the whole amount), places (who may go where, and the room only telling you what is in your place), and
// summoning an owned vehicle (25 m, one each, the old one gone only if empty).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomCore, memoryProfiles } from '../js/net/room-core.js';
import { PLACES, homePlace, mapFor, mapOfPlace, sharesView, goRefusal, payees, PAY_RANGE, SUMMON_RANGE } from '../js/net/places.js';
import { newProfile, stripLook } from '../js/game/profile.js';

const SITES = { home: { x: 0, z: 0, r: 20 }, flags: [{ id: 'f1', x: 400, z: 0, name: 'Red Rock Gap' }], pads: [{ x: 5, z: 0, yaw: 0, vehicle: 'trail_jeep' }, { x: 10, z: 0, yaw: 0, vehicle: 'dirtbike' }] };
const VEHICLES = [{ id: 'trail_jeep', name: 'Trail Jeep', seats: [{}, {}, {}] }, { id: 'dirtbike', name: 'Dirtbike', seats: [{}, {}] }, { id: 'tank', name: 'Tank', seats: [{}, {}] }];
const SHOP = { vehicles: [{ id: 'dirtbike', price: 150 }, { id: 'trail_jeep', price: 800 }, { id: 'tank', price: 20000 }], clothes: [{ id: 'hat:beanie', price: 25 }], items: [], kits: [] };
const Q = [0, 0, 0, 1];

function room(opts = {}) {
  let t = 1_000_000;
  const inbox = new Map(), reports = [], profiles = opts.profiles || memoryProfiles();
  const core = createRoomCore({ code: 'ABCD', mode: 'county', seed: 7, now: () => t, sites: SITES, vehicles: VEHICLES, shop: SHOP, profiles, report: (k, d) => reports.push({ kind: k, ...d }),
    send: (pid, m) => { if (!inbox.has(pid)) inbox.set(pid, []); inbox.get(pid).push(m); }, ...opts });
  const R = {
    core, inbox, reports, profiles, advance: ms => { t += ms; },
    msgs: (pid, type) => (inbox.get(pid) || []).filter(m => !type || m.t === type),
    last: (pid, type) => { const L = R.msgs(pid, type); return L[L.length - 1] || null; },
    clear: () => inbox.clear(),
    join: (name, extra = {}) => core.join({ token: 'tok-' + name + '-0000000000000', name, look: { race: 'elf', seed: 1 }, profileKey: 'dev:' + name, ...extra }).pid,
    at: (pid, x, z, y = 0) => core.message(pid, { t: 'pos', me: { p: [x, y, z], yaw: 0 } }),
    drive: (pid, id, x, z) => core.message(pid, { t: 'pos', me: { p: [x, 1, z], yaw: 0, seat: [id, 0] }, ents: [{ id, p: [x, 1, z], q: Q, v: [0, 0, 0], w: [0, 0, 0] }] }),
  };
  return R;
}
function started(opts) { const R = room(opts); const a = R.join('Ann'); R.core.message(a, { t: 'start' }); return { R, a }; }

test('places: names, home place and map per mode, who sees whom', () => {
  assert.deepEqual(PLACES, ['county', 'sandbox', 'moon', 'station', 'sky']);
  assert.equal(homePlace('county'), 'county'); assert.equal(homePlace('flag'), 'sandbox'); assert.equal(homePlace('sandbox'), 'sandbox');
  assert.equal(mapFor('county'), 'county'); assert.equal(mapFor('flag'), 'classic'); assert.equal(mapFor('sandbox'), 'classic');
  assert.equal(mapOfPlace('sky'), 'county'); assert.equal(mapOfPlace('moon'), 'moon');
  assert.ok(sharesView('county', 'sky') && sharesView('sky', 'county') && sharesView('moon', 'moon'));
  assert.ok(!sharesView('county', 'moon') && !sharesView('station', 'moon') && !sharesView('sandbox', 'county'));
});

test('going places: county <-> sky freely; the Moon and the station only after the rocket; classic rooms stay put', () => {
  assert.equal(goRefusal({ mode: 'county', from: 'county', to: 'sky' }), null);
  assert.equal(goRefusal({ mode: 'county', from: 'sky', to: 'county' }), null);
  assert.match(goRefusal({ mode: 'county', from: 'county', to: 'moon' }), /launch the rocket/);
  assert.equal(goRefusal({ mode: 'county', from: 'county', to: 'moon', launched: true }), null);
  assert.equal(goRefusal({ mode: 'county', from: 'county', to: 'station', launched: true }), null);
  assert.match(goRefusal({ mode: 'county', from: 'county', to: 'sandbox' }), /own game/);
  assert.match(goRefusal({ mode: 'sandbox', from: 'sandbox', to: 'county' }), /only the one world/);
  assert.match(goRefusal({ mode: 'county', from: 'county', to: 'mars' }), /no such place/);
  assert.equal(goRefusal({ mode: 'flag', from: 'sandbox', to: 'moon', open: true }), null, 'tests may open every place');
});

test('shared pay: everyone in the job vehicle or within 30 m of the step, in that place, no watchers', () => {
  const players = [
    { pid: 1, place: 'county', seat: [9, 0], pos: [500, 0, 500] },     // driving the job vehicle, far from the step
    { pid: 2, place: 'county', seat: [9, 2], pos: null },              // riding in it
    { pid: 3, place: 'county', seat: null, pos: [20, 0, 20] },         // 28 m away on foot
    { pid: 4, place: 'county', seat: null, pos: [40, 0, 0] },          // too far
    { pid: 5, place: 'moon', seat: null, pos: [0, 0, 0] },             // right there — on the Moon
    { pid: 6, place: 'sky', seat: null, pos: [0, 25, 0] },             // falling past overhead (the sky is the county)
    { pid: 7, place: 'county', seat: null, pos: [1, 0, 1], spec: true },
    { pid: 8, place: 'county', seat: [3, 0], pos: [0, 0, 0] },         // in a different vehicle, but at the step
  ];
  assert.deepEqual(payees({ players, at: [0, 0, 0], vehicle: 9, place: 'county' }), [1, 2, 3, 6, 8]);
  assert.deepEqual(payees({ players, at: [0, null, 0], vehicle: null, place: 'county' }), [3, 6, 8], 'no job vehicle: by distance, across the ground');
  assert.deepEqual(payees({ players, at: [0, 0, 0], vehicle: 9, place: 'moon' }), [5]);
  assert.equal(PAY_RANGE, 30); assert.equal(SUMMON_RANGE, 25);
});

test('the profile reaches its owner on join; a watcher gets none and makes none', () => {
  const R = room(); const a = R.join('Ann');
  assert.equal(R.last(a, 'profile').profile.gold, 200);
  assert.deepEqual(R.last(a, 'profile').profile.owned.vehicles, ['trail_jeep']);
  // (County rooms wear owned clothes only, M4: the look's unowned / missing pieces become the starting clothes)
  assert.deepEqual(R.last(a, 'profile').profile.look, stripLook({ race: 'human', seed: 1 }, newProfile()).look, 'a new profile starts with the look the player came in with');
  const w = R.join('Wes', { spectate: true });
  assert.equal(R.last(w, 'profile'), null);
  assert.equal(R.profiles.all.has('dev:Wes'), false);
  assert.equal(R.core.players.get(a).place, 'county');
  assert.equal(R.last(a, 'room').players.find(p => p.pid === a).place, 'county');
});

test('buy: the room prices it, takes the gold once, says why not; nobody else hears', () => {
  const { R, a } = started(); const b = R.join('Bo'); R.clear();
  R.core.message(a, { t: 'buy', item: 'dirtbike' });
  const m = R.last(a, 'profile');
  assert.equal(m.profile.gold, 50); assert.equal(m.why, 'buy'); assert.equal(m.item, 'dirtbike'); assert.equal(m.gold, -150);
  assert.ok(m.profile.owned.vehicles.includes('dirtbike'));
  assert.equal(R.msgs(b, 'profile').length, 0, 'your gold is yours to see');
  R.core.message(a, { t: 'buy', item: 'dirtbike' }); assert.match(R.last(a, 'deny').why, /already own/);
  R.core.message(a, { t: 'buy', item: 'tank' }); assert.match(R.last(a, 'deny').why, /more gold/);
  R.core.message(a, { t: 'buy', item: 'sell_my_jeep' }); assert.match(R.last(a, 'deny').why, /not for sale/);
  assert.equal(R.core.players.get(a).profile.gold, 50);
  assert.ok(R.reports.some(r => r.kind === 'buy' && r.item === 'dirtbike' && r.price === 150));
});

test('grant + payJob: each helper gets the whole amount and hears why', () => {
  const { R, a } = started(); const b = R.join('Bo'), c = R.join('Cy');
  R.at(a, 6, 0); R.core.message(a, { t: 'seat', id: 1, seat: 0 });
  R.at(b, 6, 1); R.core.message(b, { t: 'seat', id: 1, seat: 1 });
  R.drive(a, 1, 300, 0);
  R.at(c, 15, 0);                                    // standing by the step, far from the jeep
  R.clear();
  assert.equal(R.core.grant(a, 10, 'test'), 10);
  assert.equal(R.core.grant(a, -10, 'test'), 0, 'a grant never takes gold');
  const paid = R.core.payJob({ place: 'county', at: [10, 0, 0], vehicle: 1, gold: 40, why: 'Field sown' });
  assert.deepEqual(paid.sort(), [a, b, c].sort());
  assert.equal(R.core.players.get(a).profile.gold, 250); assert.equal(R.core.players.get(b).profile.gold, 240); assert.equal(R.core.players.get(c).profile.gold, 240);
  const m = R.last(b, 'profile'); assert.equal(m.why, 'Field sown'); assert.equal(m.gold, 40);
  assert.deepEqual(R.core.payJob({ place: 'county', at: [1000, 0, 1000], vehicle: null, gold: 40 }), [], 'nobody near: nobody paid');
});

test('places in the room: go, what you are told, bodies you leave behind, seats across places refused', () => {
  const { R, a } = started({ openPlaces: true }); const b = R.join('Bo');
  R.at(a, 6, 0); R.core.message(a, { t: 'seat', id: 1, seat: 0 }); R.drive(a, 1, 30, 0);
  R.core.message(a, { t: 'unseat' });
  R.at(b, 9, 1);
  R.core.tick(); R.clear();
  // b goes to the Moon
  R.core.message(b, { t: 'go', place: 'moon', at: [0, 2, 0] });
  assert.deepEqual(R.last(b, 'go'), { t: 'go', place: 'moon', at: [0, 2, 0] });
  assert.deepEqual(R.last(b, 'ents').list, [], 'nothing of the county on the Moon');
  assert.deepEqual(R.last(b, 'state').players, {}, 'nobody else is up there');
  assert.equal(R.last(a, 'room').players.find(p => p.pid === b).place, 'moon', 'the roster says where everyone is');
  // a keeps driving: b hears nothing of it
  R.clear();
  R.core.message(a, { t: 'seat', id: 1, seat: 0 }); R.drive(a, 1, 40, 0);
  R.core.message(a, { t: 'break', obj: 5, dir: [1, 0, 0], speed: 9 });
  R.core.message(a, { t: 'horn', id: 1 });
  R.core.message(a, { t: 'pin', p: [1, 2] });
  R.core.tick();
  for (const t of ['state', 'broken', 'horn', 'pin', 'ents']) assert.equal(R.msgs(b, t).length, 0, 'not told on the Moon: ' + t);
  assert.ok(R.msgs(a, 'broken').length === 1);
  // b on the Moon cannot sit in a county vehicle, even standing on the same numbers
  R.at(b, 40, 0, 1); R.core.message(b, { t: 'seat', id: 1, seat: 1 });
  assert.match(R.last(b, 'deny').why, /somewhere else/);
  // b's moves are not told to a
  R.clear(); R.at(b, 3, 3); R.core.tick();
  assert.ok(!R.msgs(a, 'state').some(m => m.players?.[b]), 'a does not see b');
  // back to the county: b sees it again, with what was broken while away
  R.core.message(b, { t: 'go', place: 'county' });
  assert.ok(R.last(b, 'ents').list.some(e => e.id === 1));
  assert.deepEqual(R.last(b, 'broken').objs, [5]);
  assert.ok(R.last(b, 'state').players[a]);
});

test('going away hands your bodies to someone still there; a refused go says why', () => {
  const { R, a } = started(); const b = R.join('Bo');
  R.at(a, 6, 0); R.core.message(a, { t: 'seat', id: 1, seat: 0 }); R.drive(a, 1, 30, 0); R.core.message(a, { t: 'unseat' });
  assert.equal(R.core.ents.get(1).owner, a);
  R.core.message(a, { t: 'go', place: 'moon' });
  assert.match(R.last(a, 'deny').why, /launch the rocket/);
  R.core.launch(a);                                   // M11's hook
  R.core.message(a, { t: 'go', place: 'moon' });
  assert.equal(R.core.players.get(a).place, 'moon');
  assert.equal(R.core.ents.get(1).owner, b, 'the jeep went to b, who is still in the county');
  R.core.message(a, { t: 'go', place: 'sky' });       // straight from the Moon to the sky: no (M11: the pod is the way home)
  assert.match(R.last(a, 'deny').why, /landing pod/);
  R.core.message(a, { t: 'go', place: 'county', at: [0, 2400, 0] });     // M11: home = a landing pod high over the county
  assert.equal(R.core.players.get(a).place, 'county');
  R.core.message(a, { t: 'go', place: 'sky' });
  assert.equal(R.core.players.get(a).place, 'sky');
  // sky shares the county's view: a sees b again
  R.at(b, 5, 5); R.clear(); R.core.tick();
  assert.ok(R.last(a, 'state').players[b]);
  // the lobby can switch Flag Run <-> Sandbox (one map) but not to County (another map: another room)
  const L = room({ mode: 'flag' }); const l = L.join('Lu');
  L.core.message(l, { t: 'opt', key: 'mode', value: 'sandbox' }); assert.equal(L.core.mode, 'sandbox');
  L.core.message(l, { t: 'opt', key: 'mode', value: 'county' }); assert.match(L.last(l, 'deny').why, /different map/); assert.equal(L.core.mode, 'sandbox');
  const W = room({ mode: 'sandbox' }); const w = W.join('Wu'); W.core.message(w, { t: 'start' });
  W.core.message(w, { t: 'go', place: 'county' }); assert.match(W.last(w, 'deny').why, /only the one world/);
  assert.equal(W.core.players.get(w).place, 'sandbox');
});

test('summon: must own it, near you, one at a time; the last one goes only if nobody is in it', () => {
  const { R, a } = started(); const b = R.join('Bo');
  R.core.message(a, { t: 'summon', vehicle: 'trail_jeep', p: [3, 1, 3] }); assert.match(R.last(a, 'deny').why, /Wait a moment/);
  R.at(a, 0, 0);
  R.core.message(a, { t: 'summon', vehicle: 'tank', p: [3, 1, 3] }); assert.match(R.last(a, 'deny').why, /do not own/);
  R.core.message(a, { t: 'summon', vehicle: 'trail_jeep', p: [30, 1, 0] }); assert.match(R.last(a, 'deny').why, /nearer/);
  R.core.message(a, { t: 'summon', vehicle: 'trail_jeep', p: [10, 1, 10], yaw: 1 });
  const s1 = R.last(a, 'summoned'); assert.equal(s1.vehicle, 'trail_jeep');
  const e1 = R.core.ents.get(s1.id);
  assert.equal(e1.owner, a); assert.equal(e1.place, 'county'); assert.equal(e1.summonedBy, a);
  const row = R.last(b, 'ents').list.find(e => e.id === s1.id);
  assert.deepEqual(row.pose.p, [10, 1, 10], 'a newcomer can put it in the right spot'); assert.equal(row.sum, a);
  // again, empty: the first one goes
  R.core.message(a, { t: 'summon', vehicle: 'trail_jeep', p: [-10, 1, 0] });
  const s2 = R.last(a, 'summoned');
  assert.ok(!R.core.ents.has(s1.id)); assert.ok(R.core.ents.has(s2.id));
  // b gets in the second one; a calls another: the second stays (b is in it), no longer a's summoned one
  R.at(b, -9, 0); R.core.message(b, { t: 'seat', id: s2.id, seat: 0 });
  assert.equal(R.core.ents.get(s2.id).owner, b);
  R.core.message(a, { t: 'summon', vehicle: 'trail_jeep', p: [0, 1, 10] });
  const s3 = R.last(a, 'summoned');
  assert.ok(R.core.ents.has(s2.id)); assert.equal(R.core.ents.get(s2.id).summonedBy, null);
  assert.equal([...R.core.ents.values()].filter(e => e.summonedBy === a).length, 1);
  assert.ok(R.core.ents.has(s3.id));
  // a bought vehicle can be called too
  R.core.message(a, { t: 'buy', item: 'dirtbike' });
  R.core.message(a, { t: 'summon', vehicle: 'dirtbike', p: [2, 1, 2] });
  assert.equal(R.last(a, 'summoned').vehicle, 'dirtbike');
  // Flag Run: no summoning
  const F = room({ mode: 'flag', flagId: 'f1' }); const f = F.join('Fi'); F.core.message(f, { t: 'start' }); F.at(f, 0, 0);
  F.core.message(f, { t: 'summon', vehicle: 'trail_jeep', p: [3, 1, 3] }); assert.match(F.last(f, 'deny').why, /Flag Run/);
});

test('a reset clears summoned vehicles; a rejoin keeps the same profile; the look is kept with it', () => {
  const profiles = memoryProfiles();
  const { R, a } = started({ profiles });
  R.at(a, 0, 0); R.core.message(a, { t: 'summon', vehicle: 'trail_jeep', p: [3, 1, 3] });
  const id = R.last(a, 'summoned').id;
  R.core.message(a, { t: 'reset' });
  assert.ok(!R.core.ents.has(id));
  R.core.grant(a, 100, 'x');
  R.core.message(a, { t: 'me', look: { race: 'dwarf', seed: 4 } });
  assert.deepEqual(profiles.all.get('dev:Ann').look, stripLook({ race: 'human', seed: 4 }, newProfile()).look);
  R.core.disconnect(a);
  const back = R.join('Ann');
  assert.equal(back, a); assert.equal(R.last(a, 'profile').profile.gold, 300);
  // a second room sharing the store holds the SAME profile object
  const R2 = room({ profiles }); const a2 = R2.join('Ann');
  assert.equal(R2.core.players.get(a2).profile, R.core.players.get(a).profile);
  assert.equal(newProfile().gold, 200);
});
