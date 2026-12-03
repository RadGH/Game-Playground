// Vehicles (PLAN §2.6, §7 round 3 Helper V acceptance): every vehicle at full speed at a person, a pet, a cow herd and
// a parked car from 12 angles — ZERO contacts and no stop longer than 4 s; the same with Classic steering and no help
// (zero contacts) and with players who never move (zero contacts); two cars head on; a lane between walls; top speeds
// per surface, reverse, release = brake, Classic; trailers (jack-knife cap, hitch range, assisted reversing); crops
// never crushed; walkers slide round a stopped car.
//   node --test prototypes/larkfield/tests/sim/vehicle.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { data, withTune } from './helpers.mjs';
import { drive, TARGETS, boxGap } from './vehicle-matrix.mjs';
import * as V from '../../js/sim/vehicle.js';
import { newTrailer, trailerSpec, articulation, eyeOf } from '../../js/sim/trailer.js';

const KINDS = Object.keys(data.vehicles).filter(k => !k.startsWith('_'));
const run = (v, input, env, seconds) => { let t = 0, out = []; while (t < seconds) { out.push(V.stepVehicle(v, input, env)); t += V.DT; } return out; };
const env0 = (extra = {}) => ({ data, bodies: [], vehicles: [], trailers: {}, ...extra });

test('every vehicle × person / pet / cow herd / parked car × 12 angles at full speed: zero contacts, no stop over 4 s', () => {
  const rows = [];
  for (const k of KINDS) for (const tg of Object.keys(TARGETS)) for (let i = 0; i < 12; i++) rows.push(drive(data, k, tg, i * 30));
  assert.equal(rows.length, KINDS.length * 4 * 12);
  const bad = rows.filter(r => r.contacts || r.maxStop > 4 || !r.passed);
  assert.deepEqual(bad, [], JSON.stringify(bad.slice(0, 4)));
  // and close: the herd and the car were passed within a few metres, never brushed
  assert.ok(Math.min(...rows.map(r => r.minGap)) >= 0.5, 'never closer than the stop gap');
});

test('no help at all (Classic, straight at them) and players who never move: still zero contacts', () => {
  for (const k of KINDS) for (const tg of Object.keys(TARGETS)) for (let i = 0; i < 12; i += 2) {
    const c = drive(data, k, tg, i * 30, { mode: 'classic', seconds: 24 });
    assert.equal(c.contacts, 0, `${k} classic → ${tg} at ${i * 30}°`);
    if (tg !== 'car') assert.ok(c.maxStop <= 4 && c.passed, `${k} classic: ${tg} stepped aside and it went on (${JSON.stringify(c)})`);
    if (tg === 'car') continue;
    const s = drive(data, k, tg, i * 30, { mode: 'classic', still: true, seconds: 10 });
    assert.equal(s.contacts, 0, `${k} → a player standing still (${tg}) at ${i * 30}°`);
    assert.ok(s.minGap >= 0.45, `${k} stops short of a still player: ${s.minGap}`);
  }
});

test('two cars head on, both pointing at each other: they pass, keeping right, without touching', () => {
  for (const k of ['pickup', 'hatchback', 'boxtruck', 'tractor', 'bicycle']) {
    const a = V.newVehicle(data, k, { id: 'a', at: [0, 0, -40], yaw: 0 }), b = V.newVehicle(data, 'hatchback', { id: 'b', at: [0.3, 0, 40], yaw: Math.PI });
    a.speed = V.vehicleSpec(data, k).top; b.speed = 15;
    const env = env0({ vehicles: [a, b] });
    let minGap = Infinity;
    for (let t = 0; t < 14; t += V.DT) {
      V.stepVehicle(a, { mx: 0, mz: 1, mode: 'point' }, env); V.stepVehicle(b, { mx: 0, mz: -1, mode: 'point' }, env);
      for (const p of V.boxesOf(a, env)) for (const q of V.boxesOf(b, env)) minGap = Math.min(minGap, boxGap(p, q));
    }
    assert.ok(minGap > 0.3, `${k} vs hatchback: gap ${minGap}`);
    assert.ok(a.pos[2] > 30 && b.pos[2] < -30, `${k}: both got past (${a.pos[2].toFixed(1)}, ${b.pos[2].toFixed(1)})`);
    assert.ok(a.pos[0] < 0, `${k} kept to its right (−x when heading +z): x ${a.pos[0].toFixed(2)}`);
  }
});

test('a lane between walls: no room to go round, the walker steps aside and the truck goes on — never touching either', () => {
  const walk = { blockedAt: (x, z, r) => Math.abs(x) + r > 3.2, groundY: () => 0 };
  const v = V.newVehicle(data, 'pickup', { id: 'p', at: [0, 0, -40], yaw: 0 }); v.speed = 18;
  const walker = { id: 'w', kind: 'person', pos: [0.2, 0], r: 0.35 };
  const env = env0({ walk, bodies: [walker], vehicles: [v] });
  let minGap = Infinity, stop = 0, maxStop = 0;
  for (let t = 0; t < 20 && v.pos[2] < 30; t += V.DT) {
    const r = V.stepVehicle(v, { mx: 0, mz: 1, mode: 'point' }, env);
    for (const y of r.yields) if (y.id === 'w') { const nx = walker.pos[0] + y.vx * V.DT; if (!walk.blockedAt(nx, 0, 0.35)) walker.pos[0] = nx; }
    minGap = Math.min(minGap, V.rigClearance(v, env, walker.pos[0], walker.pos[1], walker.r));
    for (const b of V.boxesOf(v, env)) assert.ok(!walk.blockedAt(b.cx + b.lx * (b.hw - 0.05), b.cz, 0) && !walk.blockedAt(b.cx - b.lx * (b.hw - 0.05), b.cz, 0), 'inside the walls');
    if (Math.abs(v.speed) < 0.2) { stop += V.DT; maxStop = Math.max(maxStop, stop); } else stop = 0;
  }
  assert.ok(minGap >= 0.45, `gap ${minGap}`);
  assert.ok(v.pos[2] >= 30, `went on past (${v.pos[2].toFixed(1)})`);
  assert.ok(maxStop <= 4, `stopped ${maxStop} s`);
});

test('top speed per vehicle and surface; reverse; release brakes to a stop; Classic steers', () => {
  for (const k of KINDS) {
    const sp = V.vehicleSpec(data, k), v = V.newVehicle(data, k, { at: [0, 0, 0] });
    run(v, { mx: 0, mz: 1, mode: 'point' }, env0({ surfaceAt: () => 'tarmac' }), 25);
    assert.ok(Math.abs(v.speed - sp.top) < 0.05, `${k} tops out at ${sp.top} on tarmac (${v.speed.toFixed(2)})`);
    run(v, { mx: 0, mz: 0, mode: 'point' }, env0(), 10);
    assert.ok(Math.abs(v.speed) < 0.01, `${k} brakes to a stop on release`);
  }
  // grip: the pickup is slow in mud, the jeep and the tractor much less so
  const top = (k, s) => { const v = V.newVehicle(data, k); run(v, { mx: 0, mz: 1, mode: 'point' }, env0({ surfaceAt: () => s }), 25); return v.speed / V.vehicleSpec(data, k).top; };
  assert.ok(Math.abs(top('pickup', 'mud') - 0.65) < 0.02 && Math.abs(top('hatchback', 'mud') - 0.55) < 0.02, 'mud');
  assert.ok(top('jeep', 'mud') >= 0.89 && top('tractor', 'mud') >= 0.89, 'jeep and tractor grip in mud');
  assert.ok(top('hatchback', 'gravel') < top('hatchback', 'tarmac'));
  // tuning: vehicles.speed.<kind> moves the top speed (rule 32)
  const fast = withTune(data, 'vehicles.speed.pickup', 25), v2 = V.newVehicle(fast, 'pickup');
  run(v2, { mx: 0, mz: 1, mode: 'point' }, { ...env0(), data: fast, surfaceAt: () => 'tarmac' }, 30);
  assert.ok(Math.abs(v2.speed - 25) < 0.05);
  // point-and-go: the stick behind a stopped car reverses (and shows the reversing lights); going forward it never does
  const r = V.newVehicle(data, 'pickup', { yaw: 0 });
  run(r, { mx: 0.2, mz: -1, mode: 'point' }, env0(), 2);
  assert.ok(r.speed < -1 && r.reversing, `reverses (${r.speed.toFixed(2)})`);
  const f = V.newVehicle(data, 'pickup', { yaw: 0 }); f.speed = 12;
  const yaw0 = f.yaw; run(f, { mx: 0, mz: -1, mode: 'point' }, env0(), 0.5);
  assert.ok(f.speed > 0 && f.speed < 12, 'at speed, pulling back slows it first');
  void yaw0;
  // the stick turns it toward where it points
  const t = V.newVehicle(data, 'hatchback'); run(t, { mx: 1, mz: 0, mode: 'point' }, env0(), 3);
  assert.ok(Math.abs(V.boxesOf(t, env0())[0].fx - 1) < 0.15, 'heads where the stick points (+x)');
  // Classic: gas + steer right turns right (yaw decreases toward −x… i.e. right of +z is −x)
  const c = V.newVehicle(data, 'hatchback'); run(c, { mx: 1, mz: 1, mode: 'classic' }, env0(), 1.5);
  assert.ok(c.speed > 2 && c.pos[0] < -0.3, `Classic right turn (${c.pos[0].toFixed(2)})`);
  const cb = V.newVehicle(data, 'hatchback'); run(cb, { mx: 0, mz: -1, mode: 'classic' }, env0(), 2);
  assert.ok(cb.speed < -1, 'Classic S reverses from a stop');
  // holding the button at speed brakes
  const h = V.newVehicle(data, 'pickup'); h.speed = 15; run(h, { mx: 0, mz: 1, act: true, mode: 'point' }, env0(), 1);
  assert.ok(h.speed < 8);
});

test('crops are never crushed: everything but the tractor slows to walking pace over planted tiles', () => {
  for (const k of KINDS) {
    const v = V.newVehicle(data, k); v.speed = V.vehicleSpec(data, k).top;
    run(v, { mx: 0, mz: 1, mode: 'point' }, env0({ planted: (x, z) => z > 30 }), 12);
    if (k === 'tractor') assert.ok(v.speed > 7, 'the tractor works the field'); else assert.ok(v.speed <= 1.41, `${k} over crops at ${v.speed.toFixed(2)}`);
  }
});

test('trailers: hitch range 1.5 m, the right tows only, jack-knife capped at 80° (it slows instead), assisted reversing', () => {
  const ts = trailerSpec(data, 'trailer');
  const place = (v, gap) => { const t = newTrailer(data, 'trailer', { id: 't1', at: [0, 0, 0], yaw: v.yaw }); const h = V.hitchWorld(v, V.vehicleSpec(data, v.kind)), e = eyeOf(t, ts); t.pos[0] += h[0] - e[0]; t.pos[2] += h[1] - e[1] - gap; return t; };
  for (const k of ['pickup', 'jeep', 'tractor']) {
    const v = V.newVehicle(data, k, { at: [5, 0, 10] });
    assert.equal(V.canHitch(v, place(v, 1.6), data).why, 'Back up to the trailer');
    const t = place(v, 1.4); assert.ok(V.hitch(v, t, data).ok, `${k} hitches at 1.4 m`);
    assert.ok(Math.hypot(...[0, 1].map(i => V.hitchWorld(v, V.vehicleSpec(data, k))[i] - eyeOf(t, ts)[i])) < 1e-9, 'the eye sits on the ball');
  }
  for (const k of ['hatchback', 'boxtruck', 'bicycle']) { const v = V.newVehicle(data, k, { at: [0, 0, 0] }); if (V.vehicleSpec(data, k).hitch) assert.ok(!V.canHitch(v, place(v, 0.5), data).ok, `${k} can't pull the farm trailer`); else assert.equal(V.canHitch(v, newTrailer(data, 'trailer'), data).why, "It doesn't tow"); }
  // tight circles at full lock, forwards and backwards (Classic: no assist): the angle never passes 80°
  for (const mz of [1, -1]) {
    const v = V.newVehicle(data, 'pickup', { at: [0, 0, 0] }), t = place(v, 0);
    V.hitch(v, t, data);
    const env = env0({ vehicles: [v], trailers: { t1: t } });
    let worst = 0, capped = false;
    for (let s = 0; s < 20; s += V.DT) { V.stepVehicle(v, { mx: 1, mz, mode: 'classic' }, env); worst = Math.max(worst, Math.abs(articulation(v.yaw, t))); capped ||= v.jack; if (v.jack) assert.ok(Math.abs(v.speed) <= 1.6, 'slows at the cap'); }
    assert.ok(worst <= 80 * Math.PI / 180 + 1e-6, `jack-knife ${(worst * 180 / Math.PI).toFixed(1)}°`);
    if (mz < 0) assert.ok(capped, 'reversing at full lock reaches the cap');
  }
  // assisted reversing: stick behind-left → the trailer swings to point there, never folding
  const v = V.newVehicle(data, 'pickup', { at: [0, 0, 0], yaw: 0 }), t = place(v, 0); V.hitch(v, t, data);
  const env = env0({ vehicles: [v], trailers: { t1: t } });
  const want = Math.PI + 0.7;                     // behind and to the left
  for (let s = 0; s < 10; s += V.DT) V.stepVehicle(v, { mx: Math.sin(want), mz: Math.cos(want), mode: 'point' }, env);
  const back = t.yaw + Math.PI, err = Math.abs(Math.atan2(Math.sin(want - back), Math.cos(want - back)));
  assert.ok(v.speed < 0 && err < 0.35, `trailer points where the stick points (off by ${err.toFixed(2)} rad)`);
  assert.ok(Math.abs(articulation(v.yaw, t)) < Math.PI / 2);
  assert.ok(V.unhitch(v, env).why === 'Stop first' || Math.abs(v.speed) <= 0.5);
});

test('the trailer and the attachment are part of the never-hurt rig', () => {
  const v = V.newVehicle(data, 'tractor', { at: [0, 0, 0], yaw: 0 });
  V.fitImplement(v, data, 'wide_tiller');
  const env = env0({ vehicles: [v] });
  const b = V.boxesOf(v, env); assert.equal(b.length, 2);
  assert.ok(b[1].hw >= 2.5 && b[1].cz < -1.4, 'the 5 m tiller hangs off the back');
  // reversing at a person standing behind: the tiller stops short of them
  const p = { id: 'p', kind: 'person', pos: [1.8, -6], r: 0.35, player: true };
  const e2 = env0({ vehicles: [v], bodies: [p] });
  for (let s = 0; s < 8; s += V.DT) V.stepVehicle(v, { mx: 0, mz: -1, mode: 'classic' }, e2);
  assert.ok(V.rigClearance(v, e2, p.pos[0], p.pos[1], p.r) >= 0.45);
});

test('a walker who walks into a stopped car slides round it; Get out finds a free side', () => {
  const car = V.newVehicle(data, 'hatchback', { id: 'c', at: [0, 0, 0], yaw: 0.4 });
  const env = env0({ vehicles: [car] });
  const [x, z] = V.pushOut([0.2, 0, 0.3], 0.35, [car], env);
  assert.ok(V.rigClearance(car, env, x, z, 0.35) >= 0);
  const walk = { blockedAt: (x) => x > 0.5, groundY: () => 0 };     // a wall on the car's left (+x when yaw ≈ 0)
  const at = V.exitSpot(car, 0, { ...env, walk }, walk);
  assert.ok(at && at[0] < 0.5 && V.rigClearance(car, env, at[0], at[2], 0.35) >= 0, 'out on the other side');
});
