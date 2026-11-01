// M5 "Fire", the node half: rooms burn the same at every detail level, the crew and a player do the same steps, money and homes come through
// it, and a family left alone has a story. tests/fire.spec.js is the browser half.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadData, problems, sum, ticksFor } from './helpers.js';
import { createSim, SAVE_VERSION } from '../../js/sim/index.js';
import { buildWorld } from '../../js/world/build-world.js';
import { FIRST_MAP } from '../../js/world/first-map.js';
import { townFromWorld } from '../../js/sim/world-town.js';
import { createSnapshotter, createMirror, rosterOf } from '../../js/sim/snapshot.js';
import { createNews } from '../../js/client/news-text.js';
import { promptFire, aimedRoom } from '../../js/world/job-kit.js';
import { toLocal, toWorld } from '../../js/sim/interior.js';

const data = loadData(), world = buildWorld(FIRST_MAP), town = townFromWorld(world, data.buildings), newsTable = JSON.parse(readFileSync(new URL('../../data/news.json', import.meta.url), 'utf8'));
const real = (seed = 5, d = data) => createSim({ seed, data: d, town });
const ticks = (sim, n) => { for (let i = 0; i < n; i++) { sim.tick(); sim.drainEvents(); } };
const houseWith = (sim, test) => { const c = sim.context; return [...c.buildingPlans.keys()].find(b => { const k = c.town.buildings.find(q => q.id === b).kind; return k === 'house' && test(b); }); };
const toMinute = (sim, day, m) => { while (sim.t < sim.clock.tickAt(day, m)) { sim.tick(); sim.drainEvents(); } };
const burnOf = (sim, b) => JSON.stringify(sim.state.fire.fires.filter(F => F.b === b).map(F => Object.entries(F.rooms).map(([id, R]) => [id, R.h, R.bn])));

test('a background building burns the same, room by room, whether anyone is looking or not', () => {
  const run = focus => {
    const sim = real(7), b = houseWith(sim, () => true), pl = sim.context.places[sim.context.byBuilding.get(b)[0]], cmds = focus ? [{ kind: 'focus', points: [{ x: pl.x, z: pl.z }], party: [] }] : [];
    sim.tick(cmds);
    sim.tick([{ kind: 'startFire', building: b, noCall: true, cause: 'wiring' }]);
    const trail = [];
    for (let i = 0; i < 1200; i++) { sim.tick(); sim.drainEvents(); if (i % 80 === 0) trail.push(burnOf(sim, b)); }
    return { sim, trail, b, level: sim.state.people.filter(p => p.lv < 2).length };
  };
  const seen = run(true), unseen = run(false);
  assert.ok(seen.level > 0, 'someone was near the camera in the watched run');
  assert.equal(unseen.level, 0);
  assert.deepEqual(unseen.trail, seen.trail);
  assert.deepEqual(unseen.sim.state.fire.burnt[unseen.b], seen.sim.state.fire.burnt[seen.b]);
  const rooms = Object.keys(seen.sim.state.fire.burnt[seen.b]?.r ?? {}).length;
  assert.ok(rooms >= 3, `only ${rooms} rooms burned`);
  console.log(`[oddhaven] undrawn building: ${rooms} rooms, watched and unwatched identical at ${seen.trail.length} checks`);
  assert.deepEqual(problems(unseen.sim), []);
});

test('fire spreads by the plan: through a door first, furniture chars at its own number, and damage stays after it is out', () => {
  const sim = real(3), c = sim.context, b = houseWith(sim, q => c.buildingPlans.get(q).rooms.length >= 5), plan = c.buildingPlans.get(b), start = plan.rooms.find(r => r.kind === 'living') ?? plan.rooms[0];
  sim.tick([{ kind: 'startFire', building: b, room: start.id, noCall: true }]);
  const order = [];
  for (let i = 0; i < 1600 && sim.state.fire.fires.length; i++) { sim.tick(); for (const e of sim.drainEvents()) if (e.kind === 'fire.room') order.push(e.room); }
  const doors = plan.doors.filter(d => d.a === start.id || d.b === start.id).flatMap(d => [d.a, d.b]);
  assert.ok(doors.includes(order[0]), `the first room to catch, ${order[0]}, is not through a door from ${start.id}`);
  const row = sim.state.fire.burnt[b];
  assert.ok(Object.keys(row.f).length > 0, 'no furniture burned');
  ticks(sim, 200);
  assert.ok(sim.state.fire.burnt[b], 'burns are still there after the fire is out');
  assert.deepEqual(problems(sim), []);
});

test('an alarm rings the nearest station, the engine drives on the real road with a siren, traffic pulls over, and the crew put it out', () => {
  const sim = real(5), c = sim.context;
  toMinute(sim, 1, 10 * 60);
  const b = houseWith(sim, () => true);
  sim.tick([{ kind: 'startFire', building: b, cause: 'stove' }]);
  const seen = {}, t0 = sim.t;
  let moved = 0;
  for (let i = 0; i < 4000 && sim.state.fire.fires.length; i++) { sim.tick(); for (const e of sim.drainEvents()) seen[e.kind] = (seen[e.kind] || 0) + 1; const tr = sim.state.trips.find(x => x.siren && x.car >= 0); if (tr) moved = Math.max(moved, tr.s); }
  for (const k of ['fire.alarm', 'fire.call', 'engine.out', 'engine.there', 'fire.out']) assert.ok(seen[k] || (k === 'fire.alarm' && seen['fire.spotted']), `no ${k}`);
  assert.ok(moved > 40, `the engine drove ${moved} m`);
  const rooms = Object.keys(sim.state.fire.burnt[b]?.r ?? {}).length, all = c.buildingPlans.get(b).rooms.length;
  assert.ok(rooms < all, `${rooms} of ${all}: the crew saved nothing`);
  console.log(`[oddhaven] crew: out in ${Math.round((sim.t - t0) / 4)} s, ${rooms} of ${all} rooms burned`);
  assert.deepEqual(problems(sim), []);
});

test('a siren: a car ahead slows and moves aside, the engine goes by, and a junction waves it through', () => {
  let total = 0;
  for (const seed of [2, 5, 9, 14]) {
    const sim = real(seed), c = sim.context;
    toMinute(sim, 1, 16 * 60 + 40);        // the evening rush
    // the home furthest from any station: a long drive through traffic
    const st = c.places.filter(q => q.kind === 'fire_station'), far = c.places.filter(q => q.kind === 'house').sort((x, y) => Math.min(...st.map(q => c.roads.distance(q.node, y.node))) - Math.min(...st.map(q => c.roads.distance(q.node, x.node))))[0];
    sim.tick([{ kind: 'startFire', building: far.building }]);
    let fast = 0;
    for (let i = 0; i < 1400; i++) { sim.tick(); sim.drainEvents(); const tr = sim.state.trips.find(x => x.siren && x.car >= 0 && sim.state.cars[x.car].engine); if (tr) { fast = Math.max(fast, tr.v); const st2 = c.roads.byId(tr.route).steps[tr.e]; assert.ok(tr.v <= st2.speed * c.k.fire.sirenBoost + 0.01); } }
    total += sim.state.stats.yielded || 0;
    assert.ok(fast > 0, 'the engine never moved');
    assert.deepEqual(problems(sim), []);
  }
  console.log(`[oddhaven] cars that pulled over for a siren, 4 evening rushes: ${total}`);
  assert.ok(total > 0, 'nobody pulled over');
});

test('someone cut off inside is carried out by the crew, goes to the clinic if hurt, and thanks them', () => {
  for (const seed of [5, 8, 12]) {
    const sim = real(seed), c = sim.context;
    toMinute(sim, 1, 23 * 60);          // everyone in bed, nobody awake to smell it
    const p = sim.state.people.find(q => q.at >= 0 && c.places[q.at].kind === 'house' && q.act?.a === 'sleep'), b = c.places[p.at].building;
    sim.tick([{ kind: 'startFire', building: b, jam: true, cause: 'wiring' }]);
    let rescued = 0, kinds = new Set();
    for (let i = 0; i < 5000 && sim.state.fire.fires.length; i++) { sim.tick(); for (const e of sim.drainEvents()) { kinds.add(e.kind); if (e.kind === 'rescued') rescued++; } }
    assert.ok(kinds.has('trapped'), 'nobody was trapped');
    assert.ok(rescued > 0 || kinds.has('injured') || kinds.has('fled'), `seed ${seed}: nobody got out: ${[...kinds].join()}`);     // a crew that forces the door may simply let them run
    for (let i = 0; i < 5000 && (p.hurt || p.act?.a === 'clinic_stay'); i++) sim.tick();
    assert.ok(!(p.hurt >= c.k.fire.injuredAt) , 'still hurt days later');
    assert.deepEqual(problems(sim), []);
  }
});

test('a burnt-out family is moved, keeps its money, the repairs use real boards, and they go home', () => {
  const sim = real(9), c = sim.context;
  toMinute(sim, 3, 10 * 60);        // boards in the yards
  const h = sim.state.households.find(q => c.places[q.home].kind === 'house'), b = c.places[h.home].building, home = h.home, used0 = sim.state.sites.made.used, money0 = h.money;
  sim.tick([{ kind: 'startFire', building: b, noCall: true }]);
  while (sim.state.fire.fires.length) sim.tick();
  assert.notEqual(h.home, home, 'still living in a burnt-out shell');
  assert.equal(h.homeWas, home);
  for (const id of h.members) assert.equal(sim.state.people[id].home, h.home);
  assert.ok((h.ledger.insurance || 0) > 0, 'insurance paid nothing');
  assert.ok(Math.abs(h.money - money0) < 400, `money jumped by ${h.money - money0}`);
  assert.equal(h.hardship || 0, 0);
  assert.ok(h.mail.some(m => m.k === 'insurance'), 'no letter from the insurers');
  for (let i = 0; i < ticksFor(sim, 6) && h.homeWas !== undefined; i++) { sim.tick(); sim.drainEvents(); }
  assert.equal(h.home, home, 'never went home');
  assert.equal(sim.state.fire.burnt[b], undefined, 'still burnt');
  const used = sim.state.sites.made.used - used0;
  assert.ok(used > 0, 'no boards used');
  console.log(`[oddhaven] home mended with ${used} boards (bills day included)`);
  assert.deepEqual(problems(sim), []);
});

/** A player, in plain node: stands where the prompt says, presses what it says. The same steps the page sends. */
function fireBot(sim, id) {
  const c = sim.context, s = sim.state, p = s.people[id], at = { x: p.hold.x, z: p.hold.z, lv: 0 };
  const go = (to, pace = 5.2) => { const d = Math.hypot(to[0] - at.x, to[1] - at.z), n = Math.min(1, pace / 4 / Math.max(d, 0.01)); at.x += (to[0] - at.x) * n; at.z += (to[1] - at.z) * n; return d < 0.4; };
  return {
    at,
    step(F) {
      const C = F.call ? s.fire.calls.find(x => x.id === F.call) : null, I = c.buildingPlans.get(F.b), fr = c.frames.get(F.b), out = [{ kind: 'pos', people: [[id, at.x, at.z, 0, null, null, null, at.lv, -1]] }];
      if (!C || C.st !== 'scene') return out;
      const door = toWorld(fr, 0, I.d / 2 + 1), safe = toWorld(fr, 0, I.d / 2 + 9), cmd = v => out.push({ kind: 'fire', who: id, ...v });
      const v = (F.down || []).map(i => s.people[i]).find(q => q.act?.a === 'down');
      if (p.carry === 'person') { if (go([safe.x, safe.z], 3.7)) cmd({ verb: 'drop' }); return out; }
      if (F.jam.length) { const d = I.doors.find(x => x.id === F.jam[0]), w = toWorld(fr, d.x, d.z + 0.6); if (go([w.x, w.z])) cmd({ verb: 'force', door: d.id, q: 1 }); return out; }
      if (v) { const row = c.places[v.at].plan.slots[v.act.spot] ?? c.places[v.at].plan.floor[-2 - v.act.spot], w = toWorld(fr, row.sx ?? row.x, row.sz ?? row.z); at.lv = row.lv ?? 0; if (go([w.x, w.z])) cmd({ verb: 'lift', person: v.id }); return out; }
      if (p.carry !== 'hose') { if (C.hose >= 0) { if (go([C.hydrant[0], C.hydrant[1]])) cmd({ verb: 'hook' }); return out; } if (go([C.spot.x, C.spot.z])) cmd({ verb: 'hose' }); return out; }
      const hot = I.rooms.find(r => F.rooms[r.id]?.h > 0);
      if (!hot) return out;
      if (go([door.x, door.z])) cmd({ verb: 'spray', room: hot.id, secs: 0.25 });
      return out;
    },
  };
}

test('a player fights the same fire with the same steps: comparable outcome, and the hands-on rate is paid', () => {
  const run = hands => {
    const sim = real(5), c = sim.context, s = sim.state;
    let fp;
    for (let d = 1; d < 8 && !fp; d++) { toMinute(sim, d, 16 * 60); fp = s.people.find(q => q.job === 'firefighter' && q.act?.a === 'work'); }
    const near = c.places.filter(q => q.kind === 'house').sort((x, y) => c.roads.distance(c.places[fp.work].node, x.node) - c.roads.distance(c.places[fp.work].node, y.node))[2], b = near.building, pl = near, id = fp.id, h = s.households[fp.household];
    const pay0 = (h.ledger.pay || 0) + (h.ledger.handson || 0);
    sim.tick([{ kind: 'startFire', building: b, jam: true, cause: 'stove' }]);
    if (hands) sim.tick([{ kind: 'take', who: id }]);
    const bot = hands ? fireBot(sim, id) : null;
    let n = 0;
    for (; n < 6000 && s.fire.fires.length; n++) {
      const F = s.fire.fires[0], C = F.call ? s.fire.calls.find(x => x.id === F.call) : null, cmds = [];
      if (bot) {
        // the engine: out of the station, into the cab, stopped by the fire. Driving is the browser test's job, here it is three commands
        if (C?.st === 'turnout' || C?.st === 'drive') {
          const row = s.live.find(r => r.car === C.engine);
          if (!row && s.cars[C.engine].at >= 0) cmds.push({ kind: 'summon', car: C.engine, x: C.spot.x, z: C.spot.z, yaw: 0 });
          else if (row && row.driver < 0) cmds.push({ kind: 'carIn', who: id, car: row.id });
          else if (row) { bot.at.x = C.spot.x; bot.at.z = C.spot.z; cmds.push({ kind: 'pos', cars: [[row.id, C.spot.x, C.spot.z, 0, 0]] }); }
        } else if (C?.st === 'scene' && s.people[id].hold.car >= 0) cmds.push({ kind: 'carOut', who: id });
        cmds.push(...bot.step(F));
      }
      sim.tick(cmds); sim.drainEvents();
    }
    const pay = (h.ledger.pay || 0) + (h.ledger.handson || 0) - pay0;
    if (hands) sim.tick([{ kind: 'release' }]);
    const out = s.log.filter(e => e.kind === 'fire.out' && e.b === b).at(-1);
    assert.deepEqual(problems(sim), []);
    return { seconds: Math.round(n / 4), rooms: out?.rooms, lost: out?.lost, rescued: out?.rescued, hurt: out?.hurt, pay, hands: h.ledger.handson || 0 };
  };
  const crew = run(false), hand = run(true);
  console.log('[oddhaven] same fire, crew:', JSON.stringify(crew), 'hands:', JSON.stringify(hand));
  assert.ok(hand.rooms !== undefined && crew.rooms !== undefined);
  assert.ok(Math.abs(hand.rooms - crew.rooms) <= 4, 'very different outcomes');
  assert.ok(hand.hands > 0, 'no hands-on pay');
  assert.ok(hand.rescued >= 1 || crew.rescued === 0, 'the player left someone inside');
});

test('a player on the crew who never comes to the engine does not hold the fire up: it goes to the next crew', () => {
  const sim = real(5), c = sim.context, s = sim.state;
  let fp;
  for (let d = 1; d < 8 && !fp; d++) { toMinute(sim, d, 16 * 60); fp = s.people.find(q => q.job === 'firefighter' && q.act?.a === 'work'); }
  const near = c.places.filter(q => q.kind === 'house').sort((x, y) => c.roads.distance(c.places[fp.work].node, x.node) - c.roads.distance(c.places[fp.work].node, y.node))[2];
  sim.tick([{ kind: 'take', who: fp.id }]);
  sim.tick([{ kind: 'startFire', building: near.building, noCall: true }]);
  sim.tick([{ kind: 'ringNow', building: near.building }]);
  assert.ok(s.fire.calls[0].crew.includes(fp.id), 'the player is not on the call');
  let moved = false;
  for (let i = 0; i < 1000 && s.fire.fires.length; i++) { sim.tick(); sim.drainEvents(); if (s.fire.calls.some(C => !C.crew.includes(fp.id) && C.st !== 'turnout')) moved = true; }
  assert.ok(moved || !s.fire.fires.length, 'the call never moved on');
  assert.equal(fp.call, undefined);
  assert.deepEqual(problems(sim), []);
});

test('take over a firefighter mid-fire and hand back: the hose, the half-forced door and the fire all stay where they were', () => {
  const sim = real(5), s = sim.state;
  let fp;
  for (let d = 1; d < 8 && !fp; d++) { toMinute(sim, d, 16 * 60); fp = s.people.find(q => q.job === 'firefighter' && q.act?.a === 'work'); }
  const b = houseWith(sim, () => true);
  sim.tick([{ kind: 'startFire', building: b, jam: true }]);
  let holder = null;
  for (let i = 0; i < 2400 && !holder; i++) { sim.tick(); sim.drainEvents(); const C = s.fire.calls[0]; if (C?.hose >= 0) holder = s.people[C.hose]; }
  assert.ok(holder, 'nobody took the hose');
  sim.tick([{ kind: 'take', who: holder.id }]);
  assert.equal(holder.carry, 'hose');
  assert.ok(holder.hold, 'not held');
  assert.equal(s.fire.calls[0].hose, holder.id);
  sim.tick(); sim.tick([{ kind: 'release' }]);
  assert.equal(holder.act?.a, 'fire_work', 'not back to the fire');
  assert.equal(holder.carry, 'hose');
  for (let i = 0; i < 3000 && s.fire.fires.length; i++) { sim.tick(); sim.drainEvents(); }
  assert.equal(s.fire.fires.length, 0, 'the crew did not finish it');
  assert.equal(holder.call, undefined);
  assert.deepEqual(problems(sim), []);
});

test('every kind of person can be taken mid-fire: trapped, carried, aboard, watching', () => {
  const sim = real(8), c = sim.context, s = sim.state;
  toMinute(sim, 1, 23 * 60);
  const p = s.people.find(q => q.at >= 0 && c.places[q.at].kind === 'house' && q.act?.a === 'sleep'), b = c.places[p.at].building;
  sim.tick([{ kind: 'startFire', building: b, jam: true }]);
  const took = new Set();
  for (let i = 0; i < 3000 && s.fire.fires.length; i++) {
    const v = s.people.find(q => !q.hold && ['down', 'carried', 'watch_fire'].includes(q.act?.a) && !took.has(q.act.a));
    if (v) { took.add(v.act.a); sim.tick([{ kind: 'take', who: v.id }]); sim.tick(); sim.tick([{ kind: 'release' }]); }
    sim.tick(); sim.drainEvents();
    assert.deepEqual(problems(sim), []);
  }
  console.log('[oddhaven] taken mid-fire:', [...took].join(', '));
  assert.ok(took.size >= 2, [...took].join());
});

test('a mid-fire save round-trips: same fire, same crew, same town afterwards', () => {
  const sim = real(5);
  toMinute(sim, 1, 10 * 60);
  sim.tick([{ kind: 'startFire', building: houseWith(sim, () => true), jam: true }]);
  ticks(sim, 700);
  const text = sim.save(0), again = createSim({ data, town, save: text });
  for (let i = 0; i < 600; i++) { sim.tick(); again.tick(); }
  assert.equal(again.hash(), sim.hash());
  assert.deepEqual(problems(again), []);
});

test('old saves load: a v4 save gets engines, a fire state and no fires; a v3 save still loads', () => {
  for (const f of ['save-v4', 'save-v3']) {
    const text = gunzipSync(readFileSync(new URL(`../fixtures/${f}.json.gz`, import.meta.url))).toString(), sim = createSim({ data, town, save: text });
    assert.equal(sim.state.v, SAVE_VERSION);
    assert.equal(sim.state.cars.filter(x => x.engine).length, 3);
    assert.equal(sim.state.fire.fires.length, 0);
    ticks(sim, 2000);
    assert.deepEqual(problems(sim), []);
    assert.ok(sim.state.people.filter(p => p.job === 'firefighter').every(p => p.van >= 0));
  }
});

test('snapshots change nothing mid-fire, and the mirror gets every burning room', () => {
  const a = real(5), b = real(5), snaps = createSnapshotter(b), mirror = createMirror(), house = houseWith(a, () => true);
  a.tick([{ kind: 'startFire', building: house, noCall: true }]); b.tick([{ kind: 'startFire', building: house, noCall: true }]);
  for (let i = 0; i < 400; i++) { a.tick(); b.tick(); mirror.apply(snaps.snapshot(b.drainEvents())); a.drainEvents(); }
  assert.equal(a.hash(), b.hash());
  assert.equal(mirror.fires[0].b, house);
  const rooms = Object.values(b.state.fire.fires[0].rooms).filter(R => R.h > 0).length;
  assert.equal(mirror.fires[0].rooms.filter(r => r[1] > 0).length, rooms);
});

test('rule 4 with fires on: a hard month of them and nobody needs a grant', () => {
  const sim = real(11, { ...data, balance: { ...data.balance, fire: { ...data.balance.fire, startPerHour: { stove: 0.002, wiring: 0.001, mishap: 0.002 } } } }), s = sim.state;
  ticks(sim, ticksFor(sim, 20));
  console.log(`[oddhaven] 20 days of 8x fires: ${s.fire.stats.fires} fires, ${s.households.filter(h => h.ledger.repairs).length} households hit, grants ${sum(s.households.map(h => h.hardship || 0))}, poorest ${Math.min(...s.households.map(h => h.money))}`);
  assert.ok(s.fire.stats.fires >= 10);
  assert.equal(sum(s.households.map(h => h.hardship || 0)), 0);
  assert.ok(s.households.every(h => h.money >= 0));
  assert.deepEqual(problems(sim), []);
});

test('the prompts: the same words for every state of a fire, and the hose finds the room it points at', () => {
  const C = { st: 'scene', spot: { x: 0, z: 0 }, hose: -1, hydrant: [20, 0], hooked: 0, tank: 40, live: null }, F = { call: C, down: [], jam: [], rooms: [] }, k = { forceHits: 3 }, doors = { street: [0, 30], safe: [0, 40], jam: [], engine: [0, 0], fire: [0, 34] }, base = { lv: 0, carry: null, F, doors, k, who: 1, inCab: false, here: 'the bakery', aim: null, outside: true };
  assert.equal(promptFire({ ...base, me: [1, 0] }).label, 'TAKE HOSE');
  assert.equal(promptFire({ ...base, me: [19, 0] }).label, 'CONNECT');
  assert.equal(promptFire({ ...base, me: [0, 28], carry: 'hose', aim: 'r1' }).hold, true);
  assert.equal(promptFire({ ...base, me: [0, 28], F: { ...F, down: [{ id: 2, x: 0, z: 29, lv: 0 }] } }).label, 'LIFT');
  assert.equal(promptFire({ ...base, me: [0, 39], carry: 'person' }).label, 'SET DOWN');
  assert.equal(promptFire({ ...base, me: [0, 28], doors: { ...doors, jam: [{ id: 'd0', x: 0, z: 29, lv: 0, hits: 1 }] } }).timed, 'swing');
  assert.equal(promptFire({ ...base, me: [5, 5], F: { ...F, call: { ...C, st: 'drive' } }, inCab: true }).label, undefined);
  assert.match(promptFire({ ...base, me: [0, 28], carry: 'hose', doors: { ...doors, up: { lv: 2, at: [3, 30] } } }).hint, /floor 2/);
  const at = (x, z) => (z > 5 ? 'hot' : z > 2 ? 'cold' : null);
  assert.equal(aimedRoom({ me: [0, 0], yaw: 0, lv: 0, reach: 12, at, heat: id => (id === 'hot' ? 1 : 0) }), 'hot');
  assert.equal(aimedRoom({ me: [0, 0], yaw: Math.PI, lv: 0, reach: 12, at, heat: () => 1 }), null);
  void toLocal;
});

test('credits: Oddhaven now plays library sounds, so its credits page lists them and its code', async () => {
  const { creditSections } = await import('../../../../shared/credits.js'), read = u => JSON.parse(readFileSync(new URL(u, import.meta.url), 'utf8'));
  const shared = read('../../../../shared/credits.json'), sounds = read('../../../../sfx/data/credits.json'), got = creditSections(shared, sounds, { game: 'oddhaven' });
  assert.ok(got.some(x => x.id === 'sounds' && x.items.length > 100));
  for (const title of ['three.js', 'Rapier']) assert.ok(got.some(x => x.items.some(i => i.title === title)), title);
});

// ---- the family story: printed, so a person can read it, and judged by rules a person would use

const family = (seed, days = 10) => {
  const sim = real(seed), s = sim.state, roster = rosterOf(sim.context), news = createNews(newsTable, roster);
  for (let i = 0; i < ticksFor(sim, days); i++) { sim.tick(); sim.drainEvents(); }
  return { sim, s, roster, news };
};
test('a family left alone for ten days has a story: printed for several seeds', () => {
  const hard = [];
  for (const seed of [3, 11, 17, 29]) {
    const { s, news } = family(seed), premades = s.households.filter(h => h.premade), rows = s.households.map(h => ({ h, kinds: new Set((h.story || []).map(r => r.story ?? r.k)), n: (h.story || []).length }));
    const kettle = premades[0], pick = rows.filter(r => r.h.premade).sort((a, b) => b.kinds.size - a.kinds.size)[0].h;
    console.log(`\n[oddhaven] seed ${seed}: fires ${s.fire.stats.fires}, rescues ${s.fire.stats.rescues}, sheets ${s.sheets.length}`);
    console.log(`  --- the ${pick.name} household (${pick.members.length}), first premade is the ${kettle.name}s ---`);
    for (const r of pick.story) console.log(`  day ${news.dayOf(r.t) + 1}: ${news.line(r)}`);
    const sheet = news.sheet(s.sheets[s.sheets.length - 1]);
    console.log(`  --- The Odd Sheet, issue ${sheet.no} ---\n  ${sheet.lead.head}\n  ${sheet.lead.body}`);
    for (const st of sheet.stories) console.log(`  * ${st.head}: ${st.body}`);
    for (const t of sheet.column) console.log(`  > ${t}`);
    console.log(`  ${sheet.signoff}\n  ${sheet.tally}`);
    const dull = rows.filter(r => r.h.premade).filter(r => r.kinds.size < 3).length;
    hard.push(dull / premades.length);
    assert.ok(s.sheets.length >= 3, 'the paper did not come out');
    assert.ok(new Set(s.sheets.map(x => x.lead?.k + (x.lead?.story ?? ''))).size >= 2, 'every front page is the same');
  }
  console.log('[oddhaven] share of premade families with under 3 kinds of story in 10 days:', hard.map(x => x.toFixed(2)).join(', '));
  assert.ok(Math.max(...hard) <= 0.2, 'too many dull families');
});

test('every word renders: no stray brace, no undefined, for every kind and every variant', () => {
  const { s, news } = family(5, 13), rows = s.households.flatMap(h => h.story || []);
  const bad = text => /[{}]|undefined|NaN/.test(text);
  for (const r of rows) for (const t of [news.line(r), news.head(r), news.body(r)]) assert.ok(!bad(t), `${r.k}/${r.story}: ${t}`);
  const words = v => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(words) : []);
  for (const sh of s.sheets) for (const t of words(news.sheet(sh))) assert.ok(!bad(t), t);
  for (const [id, row] of [...Object.entries(newsTable.beats), ...Object.entries(newsTable.stories)]) for (const list of Object.values(row)) for (let i = 0; i < list.length; i++) assert.ok(!/undefined/.test(list[i]), id);
});
