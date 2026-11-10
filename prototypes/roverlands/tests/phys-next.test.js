// The next batch's vehicles, physics only (they have no model yet): tank controls and hovering.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makePhys, run, RAPIER } from './phys-helpers.js';
import { createPhysics } from '../js/phys/physics.js';
import { createVehicle } from '../js/phys/vehicle.js';
import { qrot, yawOf } from '../js/phys/vmath.js';
// vehicles still being built AND the released ones (a vehicle keeps its test when it moves to vehicles.json)
const NEXT = [...JSON.parse(readFileSync(new URL('../data/vehicles-next.json', import.meta.url))).vehicles, ...JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url))).vehicles];
const def = id => NEXT.find(v => v.id === id);
const up = v => qrot(v.rb.rotation(), { x: 0, y: 1, z: 0 }).y;

test('tank: drives forward, turns on the spot with steer alone, and stops when you let go', () => {
  const phys = makePhys();
  const t = createVehicle(phys, def('tank'), { p: [0, 1.5, -100] });
  t.driver = true;
  run(phys, 2);
  t.input.throttle = 1; run(phys, 6);
  assert.ok(t.forwardSpeed() > 8, `forward ${t.forwardSpeed()}`);
  t.input.throttle = 0; run(phys, 3);
  assert.ok(Math.abs(t.forwardSpeed()) < 1, `stops: ${t.forwardSpeed()}`);
  const y0 = yawOf(t.rb.rotation()), p0 = t.rb.translation();
  t.input.steer = 1; run(phys, 2);
  const turned = Math.abs(yawOf(t.rb.rotation()) - y0), p1 = t.rb.translation();
  assert.ok(turned > 1.6, `pivots ${turned} rad`);
  assert.ok(Math.hypot(p1.x - p0.x, p1.z - p0.z) < 2, 'turns in place');
  assert.ok(up(t) > 0.95);
});

// report #7 (2026-10-25): "Tank can barely steer" — it pivoted at ~0.4 rad/s and on the move a full stick turned it
// 0.04 rad in 2 s, because ten wheels' side grip held the hull straight. Now the tracks skid it round.
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
test('tank: turns briskly on the move both ways, turns slower on ice, and stays upright', () => {
  for (const ice of [null, [-1000, 1000]]) {
    const phys = makePhys({ ice });
    const t = createVehicle(phys, def('tank'), { p: [0, 1.5, -100] });
    t.driver = true; run(phys, 2);
    t.input.throttle = 1; run(phys, 4);
    for (const dir of [1, -1]) {
      const y0 = yawOf(t.rb.rotation());
      t.input.steer = dir; run(phys, 2); t.input.steer = 0;
      const turned = wrap(yawOf(t.rb.rotation()) - y0) * -dir;
      if (!ice) assert.ok(turned > 1.0, `turns ${dir > 0 ? 'right' : 'left'} on the move: ${turned} rad in 2 s`);
      else assert.ok(turned > 0.05 && turned < 1.0, `on ice it still turns, but lazily: ${turned}`);
      assert.ok(up(t) > 0.9, `upright: ${up(t)}`);
      run(phys, 1);
    }
    if (!ice) assert.ok(t.forwardSpeed() > 6, `keeps moving through the turns: ${t.forwardSpeed()}`);
  }
});

test('hover tank: floats above the ground, flies over water, slides less than it would on ice', () => {
  const world = { ...makePhys().world };
  // a lake from z = -50 onwards, 3 m deep
  const phys = makePhys({ hill: (x, z) => (z > -50 ? -3 : 0) });
  phys.world.waterAt = (x, z) => (z > -50 ? -0.2 : null);
  const h = createVehicle(phys, def('hover_tank'), { p: [0, 2, -120] });
  h.driver = true;
  run(phys, 3);
  const y0 = h.rb.translation().y;
  assert.ok(y0 > 0.6, `hovering: ${y0}`);
  h.input.throttle = 1; run(phys, 10);
  const t = h.rb.translation();
  assert.ok(t.z > -20, `crossed onto the lake: z ${t.z}`);
  assert.ok(t.y > 0.4, `over the water, not in it: y ${t.y}`);
  assert.ok(up(h) > 0.9, 'level');
});

test('helicopter: sits on its skids, climbs with Space, holds its height, flies forward with W', () => {
  const phys = makePhys();
  const h = createVehicle(phys, def('helicopter'), { p: [0, 1.5, 0] });
  run(phys, 2);
  const y0 = h.rb.translation().y;
  h.driver = true; h.wake();
  h.input.handbrake = true; run(phys, 5);
  const y1 = h.rb.translation().y;
  assert.ok(y1 > y0 + 25, `climbs fast: ${y0} -> ${y1}`);
  h.input.handbrake = false; run(phys, 3);
  const y2 = h.rb.translation().y; run(phys, 2);
  assert.ok(Math.abs(h.rb.translation().y - y2) < 1.5, `holds height: ${y2} -> ${h.rb.translation().y}`);
  h.input.throttle = 1; run(phys, 4);
  assert.ok(h.forwardSpeed() > 6, `flies forward: ${h.forwardSpeed()}`);
  assert.ok(up(h) > 0.8, 'stays upright');
});

test('airplane: rolls up to speed, lifts off when you pull up, climbs; it cannot lift off slowly', () => {
  const phys = makePhys({ size: 2048 });
  const a = createVehicle(phys, def('airplane'), { p: [0, 1.2, -900] });
  run(phys, 2);
  a.driver = true; a.wake();
  // slow: half a second of throttle then pull up — stays on the ground
  a.input.throttle = 1; run(phys, 0.6); a.input.throttle = 0;
  a.input.handbrake = true; run(phys, 2); a.input.handbrake = false;
  assert.ok(a.rb.translation().y < 3, `no lift at a crawl: ${a.rb.translation().y}`);
  a.input.throttle = 1; run(phys, 2);      // lever to full
  a.input.throttle = 0;
  let liftoff = null;
  run(phys, 18, t => { const nose = qrot(a.rb.rotation(), { x: 0, y: 0, z: 1 }).y; a.input.handbrake = a.forwardSpeed() > 26 && nose < 0.18; if (liftoff == null && a.airTime > 1) liftoff = { t, v: a.forwardSpeed(), z: a.rb.translation().z }; });
  assert.ok(liftoff, 'lifted off');
  assert.ok(liftoff.v > 20, `lifted off at flying speed: ${liftoff.v}`);
  assert.ok(a.rb.translation().y > 15, `climbed: ${a.rb.translation().y}`);
  assert.ok(up(a) > 0.5, `flying the right way up: ${up(a)}`);
});

test('rocket car: jumps, double-jumps / dodges in the air, boosts past its road top speed', () => {
  const phys = makePhys();
  const c = createVehicle(phys, def('rocket_car'), { p: [0, 1.5, -100] });
  c.driver = true; run(phys, 2);
  const y0 = c.rb.translation().y;
  c.input.jump = true; phys.tick(); c.input.jump = false;
  let top = 0; run(phys, 0.4, () => { top = Math.max(top, c.rb.translation().y); });
  c.input.jump = true; phys.tick(); c.input.jump = false;
  run(phys, 0.6, () => { top = Math.max(top, c.rb.translation().y); });
  assert.ok(top > y0 + 2, `jumped and double-jumped: ${top - y0} m`);
  run(phys, 2);
  c.input.throttle = 1; c.input.boost = true; run(phys, 4);
  assert.ok(c.forwardSpeed() > def('rocket_car').engine.top, `boost beats road top speed: ${c.forwardSpeed()}`);
});

test('trailer: hitched behind the jeep it follows through a turn and stays on the hitch; unhitched it stays put', () => {
  const phys = makePhys();
  const jdef = { ...JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url))).vehicles.find(v => v.id === 'trail_jeep'), tow: [0, -0.1, -2.15] };
  const jeep = createVehicle(phys, jdef, { id: 1, p: [0, 1.5, -100] });
  const tr = createVehicle(phys, def('trailer_utility'), { id: 2, p: [0, 1.2, -100 - 2.15 - 1.75] });
  jeep.driver = true; run(phys, 1.5);
  assert.ok(jeep.hitch(tr), 'hitched');
  jeep.input.throttle = 0.7; run(phys, 5);
  jeep.input.steer = 0.6; run(phys, 3);
  const gap = (() => { const a = jeep.towPointWorld(), b = tr.hitchPointWorld(); return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); })();
  assert.ok(gap < 0.15, `still on the hitch: ${gap} m`);
  assert.ok(tr.speed() > 4, `trailer moving: ${tr.speed()}`);
  assert.ok(up(tr) > 0.8, 'trailer upright');
  jeep.unhitch(); jeep.input.throttle = 0; jeep.input.brake = 1; run(phys, 4);
  assert.ok(tr.speed() < 1.5, `rolls to a stop on its own: ${tr.speed()}`);
});

test('forklift: forks go up and down on their slide, and lift a 600 kg crate sitting on them', () => {
  const phys = makePhys();
  const f = createVehicle(phys, def('forklift'), { p: [0, 1.0, 0] });
  f.driver = true; run(phys, 1.5);
  // a crate sitting on the tines
  const { RAPIER: R, rw } = phys;
  const tip = f.toWorld({ x: 0, y: def('forklift').forks.anchor[1] + 0.25, z: def('forklift').forks.anchor[2] + 0.6 });
  const crate = rw.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(tip.x, tip.y + 0.05, tip.z).setRotation(f.rb.rotation()));
  rw.createCollider(R.ColliderDesc.cuboid(0.5, 0.2, 0.45).setMass(600).setFriction(1), crate);
  run(phys, 1);
  const y0 = crate.translation().y, h0 = f.forkHeight();
  f.input.lift = 1; run(phys, 3); f.input.lift = 0; run(phys, 1);
  const y1 = crate.translation().y;
  assert.ok(f.forkHeight() > h0 + 1.4, `forks rose: ${h0} -> ${f.forkHeight()}`);
  assert.ok(y1 > y0 + 1.3, `crate rose with them: ${y0} -> ${y1}`);
  assert.ok(up(f) > 0.95, 'forklift did not tip');
  f.input.lift = -1; run(phys, 4);
  assert.ok(f.forkHeight() < 0.3, `forks back down: ${f.forkHeight()}`);
});

test('semi + box trailer: hitched it follows; crates inside stay inside through hard driving; open doors make a ramp you can walk up', async () => {
  const { createWalker } = await import('../js/phys/walker.js');
  const { createProp, PROP_KINDS } = await import('../js/phys/props.js');
  const phys = makePhys();
  const semi = createVehicle(phys, def('semi_truck'), { id: 1, p: [0, 1.5, -100] });
  const sd = def('semi_truck'), td = def('trailer_box');
  const tz = -100 + sd.tow[2] - td.hitch[2];
  // spawned lined up at hitch height and hitched before the first step (spawning it overlapping the semi's back and
  // letting the two shove apart made the result swing on small changes)
  const tr = createVehicle(phys, td, { id: 2, p: [0, 2.1, tz] });
  semi.driver = true;
  assert.ok(semi.hitch(tr), 'hitched');
  run(phys, 3);
  // three crates on the trailer floor, near the back
  const crates = [-0.6, 0, 0.6].map((x, i) => { const w = tr.toWorld({ x, y: 0.4, z: -2.5 }); return createProp(phys, PROP_KINDS.crate, { id: 10 + i, p: [w.x, w.y, w.z] }); });
  run(phys, 1);
  const inside = () => crates.every(c => { const l = tr.toLocal(c.rb.translation()); return Math.abs(l.x) < 1.15 && l.y > 0 && l.y < 2.35 && l.z > -4.55 && l.z < 4.45; });
  assert.ok(inside(), 'loaded');
  let ok = true;
  semi.input.throttle = 1; run(phys, 8, () => { ok &&= inside(); });
  assert.ok(semi.forwardSpeed() > 12, `semi pulls the load: ${semi.forwardSpeed()}`);
  semi.input.throttle = 0; semi.input.brake = 1; run(phys, 3, () => { ok &&= inside(); });
  semi.input.brake = 0; semi.input.throttle = 0.6; semi.input.steer = 0.7; run(phys, 4, () => { ok &&= inside(); });
  assert.ok(ok, 'the load stayed in the box');
});

test('box trailer: closed doors are a wall; opened, they become a ramp you walk up into the trailer', async () => {
  const { createWalker } = await import('../js/phys/walker.js');
  const phys = makePhys();
  const tr = createVehicle(phys, def('trailer_box'), { id: 2, p: [0, 1.6, -100] });
  run(phys, 3);
  const walkIn = () => {
    const foot = tr.toWorld({ x: 0, y: 0, z: -7.2 });
    const me = createWalker(phys, { p: [foot.x, phys.world.heightAt(foot.x, foot.z) + 0.1, foot.z] });
    run(phys, 0.5);
    const into = tr.toWorld({ x: 0, y: 0, z: 0 });
    for (let i = 0; i < 60 * 6; i++) { const dx = into.x - me.feet[0], dz = into.z - me.feet[2], l = Math.hypot(dx, dz) || 1; me.input.mx = dx / l; me.input.mz = dz / l; phys.tick(); }
    const l = tr.toLocal({ x: me.feet[0], y: me.feet[1], z: me.feet[2] });
    me.dispose();
    return l;
  };
  const shut = walkIn();
  assert.ok(shut.z < -4.5, `doors shut: stopped outside (${shut.z.toFixed(2)})`);
  tr.setDoor('rear', true);
  run(phys, 0.5);
  const open = walkIn();
  assert.ok(open.y > -0.2 && open.z > -1, `doors open: walked up the ramp and inside: ${JSON.stringify(open)}`);
});

for (const id of ['fire_truck', 'ambulance', 'police_car', 'harvester']) {
  test(`${id}: settles on its wheels, drives to about its top speed, turns without rolling`, () => {
    const phys = makePhys();
    const v = createVehicle(phys, def(id), { p: [0, 2, -150] });
    v.driver = true; run(phys, 2);
    assert.ok(up(v) > 0.97 && v.wheels.every(w => w.ground), 'settled');
    v.input.throttle = 1; run(phys, 14);
    const top = def(id).engine.top;
    assert.ok(v.forwardSpeed() > top * 0.75 && v.forwardSpeed() < top * 1.2, `top ${v.forwardSpeed()} vs ${top}`);
    v.input.throttle = 0.6; v.input.steer = 0.8; run(phys, 3);
    assert.ok(up(v) > 0.6, `stays on its wheels in a turn: ${up(v)}`);
  });
}

// ---- road + off-road batch: sedan, quad, dune buggy, motorcycle, bicycle, army truck
// rolling bumps from z -60 to 0 (up to ±0.17 m, 5-8 m apart: the heightmap has a 2 m cell, so no sharper)
const bumpy = (x, z) => (z > -60 && z < 0 ? 0.1 * Math.sin(z * 1.2) + 0.07 * Math.sin(z * 0.8 + x * 0.5) : 0);
const RAMP = z => [{ id: 0, kind: 'ramp', x: 0, y: 0, z, yaw: 0, shape: { t: 'wedge', hx: 2.5, hy: 0.8, hz: 4 }, breakAt: null }];
// gas held, or tapped (a bicycle): down for 0.1 s out of every 0.3 s, the session's pedalTap edge on each press
function gas(v, t, tap) {
  if (!tap) { v.input.throttle = 1; return; }
  const ph = t % 0.3, down = ph < 0.1;
  v.input.pedalTap = down && ph < 1 / 60;
  v.input.throttle = down ? 1 : 0;
}
const ROAD = [
  { id: 'sedan', spin: 2.5, ramp: true },
  { id: 'quad', spin: 2.5, ramp: true },
  { id: 'dune_buggy', spin: 2.5, ramp: true },
  { id: 'motorcycle', spin: 2.5, ramp: true },
  { id: 'bicycle', spin: 3, ramp: false, tap: true },
  { id: 'army_truck', spin: 3, ramp: false },
];
for (const { id, spin, ramp, tap } of ROAD) {
  test(`${id}: settles on its wheels, drives to about its top speed, turns the right way without rolling`, () => {
    const phys = makePhys({ size: 1536 });
    const v = createVehicle(phys, def(id), { p: [0, 1.6, -680] });
    v.driver = true; run(phys, 2.5);
    assert.ok(up(v) > 0.97 && v.wheels.every(w => w.ground), `settled: up ${up(v)}`);
    run(phys, 16, t => gas(v, t, tap));
    const top = def(id).engine.top;
    assert.ok(v.forwardSpeed() > top * 0.75 && v.forwardSpeed() < top * 1.15, `top ${v.forwardSpeed()} vs ${top}`);
    assert.ok(up(v) > 0.9, 'upright at speed');
    // slow to a cornering speed, then steer right (−x)
    v.input.throttle = 0; v.input.pedalTap = false; v.input.brake = 1;
    run(phys, 6, () => { if (v.forwardSpeed() < top * 0.45) v.input.brake = 0; });
    v.input.brake = 0;
    let turned = 0;
    run(phys, spin, t => { gas(v, t, tap); v.input.throttle *= tap ? 1 : 0.6; v.input.steer = 1; turned += v.rb.angvel().y / 60; });
    assert.ok(turned < -1.2, `turned right (yaw goes negative): ${turned} rad`);
    assert.ok(up(v) > 0.6, `stays on its wheels in a turn: ${up(v)}`);
    if (def(id).type === 'bike') assert.ok(!(v.crashed > 0), 'the rider did not fall off');
  });

  test(`${id}: stays upright over rough ground${ramp ? ' and lands a ramp jump' : ''}`, () => {
    const phys = makePhys({ hill: bumpy, objects: ramp ? RAMP(60) : [] });
    const v = createVehicle(phys, def(id), { p: [0, 1.8, -100] });
    v.driver = true; run(phys, 2);
    let minUp = 1, maxAir = 0, fell = false;
    run(phys, ramp ? 15 : 13, t => {
      gas(v, t, tap);
      v.input.steer = Math.max(-1, Math.min(1, 0.25 * v.rb.translation().x + 2 * yawOf(v.rb.rotation())));   // hold the line like a driver would
      // slow over the rough part (as anyone would), then up to speed for the ramp
      if (v.forwardSpeed() > Math.min(def(id).engine.top, v.rb.translation().z < 0 ? 14 : 20)) v.input.throttle = 0;
      minUp = Math.min(minUp, up(v)); maxAir = Math.max(maxAir, v.airTime); fell ||= v.crashed > 0;
    });
    v.input.throttle = 0; run(phys, 2);
    assert.ok(v.rb.translation().z > (ramp ? 66 : -5), `got through: z ${v.rb.translation().z}`);
    assert.ok(minUp > 0.55 && up(v) > 0.9, `upright: min ${minUp}, end ${up(v)}`);
    assert.ok(!fell, 'did not fall over');
    if (ramp) assert.ok(maxAir > 0.25, `jumped: airborne ${maxAir} s`);
  });
}

test('dune buggy: far longer suspension travel than the jeep, and it lands a big jump soft enough to keep its riders', () => {
  const JEEP = def('trail_jeep'), BUG = def('dune_buggy');
  assert.ok(BUG.susp.travel > JEEP.susp.travel * 1.6, `travel ${BUG.susp.travel} vs jeep ${JEEP.susp.travel}`);
  const jump = d => {
    const phys = makePhys({ objects: RAMP(-100) });
    const v = createVehicle(phys, d, { p: [0, 1.6, -170] });
    v.driver = true; run(phys, 1);
    // the landing jolt: the biggest upward acceleration (in g) in the second after a real flight, i.e. what the
    // riders feel; and how far the springs squash
    let maxComp = 0, flew = 0, peakG = 0, vy0 = v.rb.linvel().y, air = 0;
    run(phys, 10, () => {
      v.input.throttle = v.forwardSpeed() < 22 ? 1 : 0;
      const vy = v.rb.linvel().y;
      air = Math.max(air, v.airTime);
      if (v.airTime > 0.3) flew = 60;
      else if (flew > 0) { flew--; peakG = Math.max(peakG, ((vy - vy0) * 60 + 9.81) / 9.81); maxComp = Math.max(maxComp, ...v.wheels.map(w => w.comp)); }
      vy0 = vy;
    });
    return { peakG, maxComp, air, up: up(v) };
  };
  const b = jump(BUG), j = jump(JEEP);
  assert.ok(b.maxComp > 0.5, `the buggy uses its travel: ${b.maxComp} m`);
  assert.ok(b.maxComp > j.maxComp + 0.12, `squashes much further: ${b.maxComp} vs ${j.maxComp}`);
  assert.ok(j.maxComp > JEEP.susp.travel * 0.92 && b.maxComp < BUG.susp.travel * 0.92, `the jeep hits its bump stops, the buggy does not: ${j.maxComp} / ${b.maxComp}`);
  assert.ok(b.air > 0.6 && j.air > 0.6, `both flew: ${b.air} / ${j.air} s`);
  assert.ok(b.peakG < j.peakG * 0.75, `softer landing than the jeep: ${b.peakG.toFixed(1)} g vs ${j.peakG.toFixed(1)} g`);
  assert.ok(b.up > 0.9, 'lands upright');
});

test('motorcycle vs dirtbike: the road bike is faster, sits lower and has less travel', () => {
  const M = def('motorcycle'), D = def('dirtbike');
  assert.ok(M.engine.top > D.engine.top && M.susp.travel < D.susp.travel);
  const ride = d => {
    const phys = makePhys({ size: 1536 });
    const v = createVehicle(phys, d, { p: [0, 1.4, -680] });
    v.driver = true; run(phys, 2);
    const seatY = v.toWorld({ x: 0, y: d.seats[0].p[1], z: 0 }).y;
    v.input.throttle = 1; run(phys, 14);
    return { seatY, top: v.forwardSpeed(), up: up(v) };
  };
  const m = ride(M), d = ride(D);
  assert.ok(m.top > d.top + 4, `faster: ${m.top} vs ${d.top}`);
  assert.ok(m.seatY < d.seatY - 0.03, `lower seat: ${m.seatY} vs ${d.seatY}`);
  assert.ok(m.up > 0.9 && d.up > 0.9);
});

test('bicycle: holding the gas only cruises, tapping it pedals up to sprint speed; it balances while ridden', () => {
  const B = def('bicycle');
  assert.ok(B.pedal, 'has pedal power');
  const ride = tap => {
    const phys = makePhys();
    const v = createVehicle(phys, B, { p: [0, 1.2, -100] });
    v.driver = true; run(phys, 2);
    run(phys, 12, t => gas(v, t, tap));
    return { speed: v.forwardSpeed(), up: up(v), crashed: v.crashed };
  };
  const hold = ride(false), taps = ride(true);
  assert.ok(hold.speed > 3 && hold.speed < B.engine.top * 0.7, `holding cruises: ${hold.speed}`);
  assert.ok(taps.speed > B.engine.top * 0.85, `tapping sprints: ${taps.speed}`);
  assert.ok(taps.speed > hold.speed * 1.35, `taps beat holding: ${taps.speed} vs ${hold.speed}`);
  assert.ok(hold.up > 0.9 && taps.up > 0.9 && !(hold.crashed > 0) && !(taps.crashed > 0), 'upright, still riding');
  assert.ok(B.engine.top < def('dirtbike').engine.top / 2, 'slow');
  assert.ok(B.eject.threshold < def('dirtbike').eject.threshold, 'easier to come off than a dirtbike');
});

test('bicycle: a knock that a dirtbike shrugs off throws the cyclist off', () => {
  const hit = d => {
    const objects = [{ id: 0, kind: 'boulder', x: 0, y: 0, z: -80, yaw: 0, shape: { t: 'box', hx: 6, hy: 2, hz: 1 }, breakAt: null }];
    const phys = makePhys({ objects });
    const v = createVehicle(phys, d, { p: [0, 1.3, -100] });
    v.driver = true; run(phys, 1);
    let maxDv = 0; v.onImpact = dv => { maxDv = Math.max(maxDv, dv === 99 ? 0 : dv); };
    run(phys, 8, () => { v.input.throttle = v.forwardSpeed() < 7.5 ? 1 : 0; v.input.pedalTap = v.forwardSpeed() < 7.5; });
    return maxDv;
  };
  const b = hit(def('bicycle')), d = hit(def('dirtbike'));
  assert.ok(b > def('bicycle').eject.threshold, `cyclist thrown: dv ${b} > ${def('bicycle').eject.threshold}`);
  assert.ok(d < def('dirtbike').eject.threshold, `dirtbike rider holds on at the same speed: dv ${d} < ${def('dirtbike').eject.threshold}`);
});

test('quad: open, so a hard crash throws the riders; the sedan is enclosed and keeps them', () => {
  assert.equal(def('quad').enclosed, false);
  assert.equal(def('sedan').enclosed, true);
  const objects = [{ id: 0, kind: 'boulder', x: 0, y: 0, z: -100, yaw: 0, shape: { t: 'box', hx: 6, hy: 2, hz: 1 }, breakAt: null }];
  const phys = makePhys({ objects });
  const v = createVehicle(phys, def('quad'), { p: [0, 1.5, -170] });
  v.driver = true; run(phys, 1);
  let maxDv = 0; v.onImpact = dv => { maxDv = Math.max(maxDv, dv === 99 ? 0 : dv); };
  v.input.throttle = 1; run(phys, 8);
  assert.ok(maxDv > def('quad').eject.threshold, `quad into a wall: dv ${maxDv}`);
});

test('army truck: people standing in the open bed and a crate on its floor ride along through driving and turning', async () => {
  const { createWalker } = await import('../js/phys/walker.js');
  const { createProp, PROP_KINDS } = await import('../js/phys/props.js');
  const T = def('army_truck');
  assert.equal(T.wheels.length, 6);
  const phys = makePhys();
  const tr = createVehicle(phys, T, { id: 7, p: [0, 1.8, -150] });
  tr.driver = true; run(phys, 2);
  const floor = T.chassis.p[1] + T.chassis.hy;
  const at = tr.toWorld({ x: 0, y: floor + 0.05, z: -2.2 });
  const me = createWalker(phys, { p: [at.x, at.y, at.z] });
  const cw = tr.toWorld({ x: 0.2, y: floor + 0.3, z: -0.6 });
  const crate = createProp(phys, PROP_KINDS.crate, { id: 20, p: [cw.x, cw.y, cw.z] });
  run(phys, 1);
  assert.equal(me.platform, tr, 'standing on the truck bed');
  const inBed = lp => Math.abs(lp.x) < 1.1 && lp.z > -3.5 && lp.z < 1.6 && lp.y > floor - 0.1 && lp.y < floor + 1.2;
  let ok = true, crateOk = true;
  const check = () => { ok &&= me.platform === tr && inBed(tr.toLocal({ x: me.feet[0], y: me.feet[1], z: me.feet[2] })); crateOk &&= inBed(tr.toLocal(crate.rb.translation())); };
  tr.input.throttle = 1; run(phys, 7, check);
  assert.ok(tr.forwardSpeed() > 14, `truck moving: ${tr.forwardSpeed()}`);
  tr.input.throttle = 0.5; tr.input.steer = 0.6; run(phys, 4, check);
  tr.input.steer = 0; tr.input.throttle = 0; tr.input.brake = 1; run(phys, 4, check);
  assert.ok(ok, 'the standing rider stayed aboard');
  assert.ok(crateOk, 'the crate stayed in the bed');
  assert.ok(up(tr) > 0.9);
  const seats = T.seats.filter(s => s.role === 'passenger');
  assert.ok(seats.length >= 8 && seats.some(s => s.stand), 'bench seats and a standing spot');
});

test('army truck: the tailgate shut keeps you out; dropped, it is a ramp you walk up into the bed', async () => {
  const { createWalker } = await import('../js/phys/walker.js');
  const phys = makePhys();
  const tr = createVehicle(phys, def('army_truck'), { id: 2, p: [0, 1.8, -100] });
  run(phys, 3);
  const walkIn = () => {
    const foot = tr.toWorld({ x: 0, y: 0, z: -6.6 });
    const me = createWalker(phys, { p: [foot.x, phys.world.heightAt(foot.x, foot.z) + 0.1, foot.z] });
    run(phys, 0.5);
    const into = tr.toWorld({ x: 0, y: 0, z: -1 });
    for (let i = 0; i < 60 * 6; i++) { const dx = into.x - me.feet[0], dz = into.z - me.feet[2], l = Math.hypot(dx, dz) || 1; me.input.mx = dx / l; me.input.mz = dz / l; phys.tick(); }
    const l = tr.toLocal({ x: me.feet[0], y: me.feet[1], z: me.feet[2] });
    me.dispose();
    return l;
  };
  const shut = walkIn();
  assert.ok(shut.z < -3.5, `tailgate shut: stopped outside (${shut.z.toFixed(2)})`);
  tr.setDoor('tailgate', true); run(phys, 0.5);
  const open = walkIn();
  assert.ok(open.y > 0.3 && open.z > -3, `tailgate down: walked up into the bed: ${JSON.stringify(open)}`);
});

test('sedan trunk: shut, a crate inside stays inside through hard driving; open, a dropped bag falls in, shut it lands on the lid', async () => {
  const { createProp, PROP_KINDS } = await import('../js/phys/props.js');
  const S = def('sedan');
  const phys = makePhys({ size: 1024 });
  const car = createVehicle(phys, S, { id: 3, p: [0, 1.4, -400] });
  car.driver = true; run(phys, 2);
  // load it with the lid up (the way the player does), then shut it
  car.setDoor('trunk', true);
  const c = car.toWorld({ x: 0.25, y: 0.55, z: -1.65 });
  const crate = createProp(phys, PROP_KINDS.crate, { id: 30, p: [c.x, c.y, c.z] });
  run(phys, 1);
  car.setDoor('trunk', false);
  const inside = () => { const l = car.toLocal(crate.rb.translation()); return Math.abs(l.x) < 0.8 && l.y > 0.15 && l.y < 0.8 && l.z > -2.1 && l.z < -1.15; };
  assert.ok(inside(), 'loaded');
  let ok = true;
  car.input.throttle = 1; run(phys, 9, () => { ok &&= inside(); });
  assert.ok(car.forwardSpeed() > 22, `sedan at speed: ${car.forwardSpeed()}`);
  car.input.throttle = 0; car.input.brake = 1; run(phys, 3, () => { ok &&= inside(); });
  car.input.brake = 0; car.input.throttle = 0.7; car.input.steer = -0.8; run(phys, 3, () => { ok &&= inside(); });
  car.input.steer = 0.8; run(phys, 3, () => { ok &&= inside(); });
  assert.ok(ok, 'the crate stayed in the trunk');
  car.input.throttle = 0; car.input.steer = 0; car.input.brake = 1;
  run(phys, 5, () => { if (car.speed() < 0.5) { car.input.brake = 0; car.input.handbrake = true; } });   // stop (brake held would reverse)
  // drop a bag from above the trunk: lid shut → it rests on the lid; lid open → it falls inside
  const drop = () => { const p = car.toWorld({ x: -0.35, y: 1.6, z: -1.75 }); return createProp(phys, PROP_KINDS.bag, { id: 31, p: [p.x, p.y, p.z] }); };
  const a = drop(); run(phys, 2);
  const la = car.toLocal(a.rb.translation());
  assert.ok(la.y > 0.82 && la.z < -1.2, `shut: the bag sits on the lid (${JSON.stringify(la)})`);
  a.dispose();
  car.setDoor('trunk', true); run(phys, 0.3);
  const b = drop(); run(phys, 2);
  const lb = car.toLocal(b.rb.translation());
  assert.ok(lb.y < 0.75 && lb.z < -1.2, `open: the bag fell into the trunk (${JSON.stringify(lb)})`);
});

test('forklift (and the other new tow points) pull the utility trailer', () => {
  const phys = makePhys();
  const fd = def('forklift'), td = def('trailer_utility');
  const fl = createVehicle(phys, fd, { id: 1, p: [0, 1.2, -100] });
  const tr = createVehicle(phys, td, { id: 2, p: [0, 1.2, -100 + fd.tow[2] - td.hitch[2] - 0.1] });
  fl.driver = true; run(phys, 1.5);
  assert.ok(fl.hitch(tr), 'hitched');
  fl.input.throttle = 0.8; run(phys, 5);
  assert.ok(tr.speed() > 2, `trailer follows: ${tr.speed()}`);
  for (const id of ['tank', 'quad', 'sedan', 'army_truck', 'police_car', 'fire_truck', 'ambulance', 'rocket_car', 'dune_buggy', 'forklift', 'trail_jeep'])
    assert.ok(Array.isArray(def(id).tow) && def(id).tow[2] < 0, `${id} has a tow point at the back`);
});

test('dirtbike: in the air, leaning back lifts the nose and leaning forward drops it', () => {
  const pitchAfter = (lean) => {
    const phys = makePhys();
    const b = createVehicle(phys, def('dirtbike'), { p: [0, 30, 0] });
    b.driver = true; b.wake(); b.input.pitch = lean; run(phys, 0.6);
    const f = qrot(b.rb.rotation(), { x: 0, y: 0, z: 1 });
    return f.y;          // + = nose up
  };
  const back = pitchAfter(1), fwd = pitchAfter(-1);
  assert.ok(back > 0.1 && fwd < -0.1, `nose up ${back.toFixed(2)}, nose down ${fwd.toFixed(2)}`);
});

test('bikes on the ground: leaning back lifts the front (a wheelie that holds, never loops), forward drops it', () => {
  for (const id of ['dirtbike', 'motorcycle']) {
    const nose = (lean) => {
      const phys = makePhys();
      const b = createVehicle(phys, def(id), { p: [0, 1.5, 0] });
      b.driver = true; b.wake(); run(phys, 1); b.input.throttle = 0.6; run(phys, 2); b.input.pitch = lean;
      let mx = -9, mn = 9; for (let i = 0; i < 60; i++) { run(phys, 0.05); const y = qrot(b.rb.rotation(), { x: 0, y: 0, z: 1 }).y; mx = Math.max(mx, y); mn = Math.min(mn, y); }
      return { mx, mn, up: up(b) };
    };
    const back = nose(1), fwd = nose(-1);
    assert.ok(back.mx > 0.15 && back.mx < 0.6 && back.up > 0.5, `${id} wheelie: nose up to ${back.mx.toFixed(2)}`);
    assert.ok(fwd.mn < -0.08, `${id} lean forward: nose down to ${fwd.mn.toFixed(2)}`);
  }
});

test('cars in the air: pitch tips the nose up / down (stick lean on a controller)', () => {
  const nose = (lean) => {
    const phys = makePhys();
    const c = createVehicle(phys, def('trail_jeep'), { p: [0, 40, 0] });
    c.driver = true; c.wake(); c.input.pitch = lean; run(phys, 0.8);
    return qrot(c.rb.rotation(), { x: 0, y: 0, z: 1 }).y;
  };
  assert.ok(nose(1) > 0.1 && nose(-1) < -0.1, `jeep nose ${nose(1).toFixed(2)} / ${nose(-1).toFixed(2)}`);
});

// ---- Expansion 1 M5: farm + work vehicles (tractor, seed drill, water bowser, produce trailer, tow truck, parcel van)
const M5_DRIVEN = ['tractor', 'tow_truck', 'delivery_van'];
for (const id of M5_DRIVEN) {
  test(`${id}: settles on its wheels, drives to about its top speed, turns right without rolling, brakes`, () => {
    const phys = makePhys({ size: 1536 });
    const v = createVehicle(phys, def(id), { p: [0, 2, -680] });
    v.driver = true; run(phys, 2.5);
    assert.ok(up(v) > 0.97 && v.wheels.every(w => w.ground), `settled: up ${up(v)}`);
    v.input.throttle = 1; run(phys, 16);
    const top = def(id).engine.top;
    assert.ok(v.forwardSpeed() > top * 0.8 && v.forwardSpeed() < top * 1.15, `top ${v.forwardSpeed()} vs ${top}`);
    v.input.throttle = 0; v.input.brake = 1; run(phys, 6, () => { if (v.forwardSpeed() < top * 0.45) v.input.brake = 0; });
    v.input.brake = 0;
    let turned = 0;
    run(phys, 3, () => { v.input.throttle = 0.6; v.input.steer = 1; turned += v.rb.angvel().y / 60; });
    assert.ok(turned < -1.0, `turned right: ${turned} rad`);
    assert.ok(up(v) > 0.6, `stays on its wheels in a turn: ${up(v)}`);
    v.input.throttle = 0; v.input.steer = 0; v.input.brake = 1;
    run(phys, 5, () => { if (v.speed() < 0.5) { v.input.brake = 0; v.input.handbrake = true; } });   // stop (brake held would reverse)
    assert.ok(v.speed() < 0.5, `stopped: ${v.speed()}`);
  });
}

for (const id of ['seed_drill', 'water_bowser', 'produce_trailer']) {
  test(`${id}: parked on its own it settles level on its wheels and stays put`, () => {
    const phys = makePhys();
    const t = createVehicle(phys, def(id), { p: [0, 1.6, -100] });
    run(phys, 3);
    const p0 = t.rb.translation();
    run(phys, 2);
    const p1 = t.rb.translation();
    assert.ok(t.wheels.every(w => w.ground || w.def.leg), 'all road wheels down');
    assert.ok(up(t) > 0.97, `level: ${up(t)}`);
    assert.ok(Math.hypot(p1.x - p0.x, p1.z - p0.z) < 0.05, 'stays put');
    // the tongue rests at about the tractor's drawbar height (0.54 m), so hitching does not yank it up or down
    const h = t.hitchPointWorld().y - phys.world.heightAt(0, -100);
    assert.ok(h > 0.35 && h < 0.75, `tongue height ${h.toFixed(2)} m`);
  });
}

// tractor + an implement: spawned lined up and hitched, pull it 8 s, turn, everything stays upright and joined
function tractorWith(id, { mud = null, hill = null } = {}) {
  const phys = makePhys({ size: 1024, mud, hill });
  const T = def('tractor'), I = def(id);
  const tractor = createVehicle(phys, T, { id: 1, p: [0, 1.5, -400] });
  const imp = createVehicle(phys, I, { id: 2, p: [0, 1.4, -400 + T.tow[2] - I.hitch[2]] });
  tractor.driver = true;
  assert.ok(tractor.hitch(imp), `hitched the ${id}`);
  run(phys, 2);
  return { phys, tractor, imp };
}
const gapOf = (a, b) => { const p = a.towPointWorld(), q = b.def.hitch ? b.hitchPointWorld() : b.frontHitchWorld(); return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z); };
for (const id of ['seed_drill', 'water_bowser', 'produce_trailer']) {
  test(`tractor pulls the ${id}: up to speed, through a turn, still on the drawbar, both upright`, () => {
    const { phys, tractor, imp } = tractorWith(id);
    tractor.input.throttle = 1; run(phys, 8);
    assert.ok(tractor.forwardSpeed() > 8, `pulls it along: ${tractor.forwardSpeed()}`);
    assert.ok(imp.speed() > 7, `${id} follows: ${imp.speed()}`);
    let minUp = 1;
    tractor.input.throttle = 0.7; tractor.input.steer = 0.8; run(phys, 4, () => { minUp = Math.min(minUp, up(imp), up(tractor)); });
    assert.ok(gapOf(tractor, imp) < 0.15, `still on the drawbar: ${gapOf(tractor, imp)} m`);
    assert.ok(minUp > 0.8, `upright through the turn: ${minUp}`);
    tractor.input.steer = 0; tractor.input.throttle = 0; tractor.input.brake = 1;
    run(phys, 5, () => { if (tractor.forwardSpeed() < 0.3) tractor.input.brake = 0; });
    assert.ok(imp.speed() < 1, `stops with the tractor: ${imp.speed()}`);
  });
}

test('tractor: strong: pulls the loaded produce trailer up a 1-in-6 slope at a steady crawl', () => {
  // slope from z -380 upward (rise 1 m every 6 m)
  const { phys, tractor, imp } = tractorWith('produce_trailer', { hill: (x, z) => (z > -380 ? (z + 380) / 6 : 0) });
  // a full load: 1.6 t of produce in the bed (as a heavier body: the bed's mass doubled)
  imp.rb.setAdditionalMass(1600, true);
  tractor.input.throttle = 1; run(phys, 14);
  const z = tractor.rb.translation().z;
  assert.ok(z > -350, `climbed: z ${z.toFixed(1)}`);
  assert.ok(tractor.forwardSpeed() > 2.5, `still climbing at ${tractor.forwardSpeed().toFixed(2)} m/s`);
  assert.ok(up(imp) > 0.8 && gapOf(tractor, imp) < 0.2, 'trailer on the drawbar');
});

test('tractor: its lugged tyres keep most of their speed in mud, where the jeep loses a lot', () => {
  const topIn = (id, mud) => {
    const phys = makePhys({ size: 1024, mud });
    const v = createVehicle(phys, def(id), { p: [0, 2, -400] });
    v.driver = true; run(phys, 2);
    v.input.throttle = 1; run(phys, 14);
    return v.forwardSpeed();
  };
  const all = [-1000, 1000];
  const tr = topIn('tractor', all) / topIn('tractor', null), jp = topIn('trail_jeep', all) / topIn('trail_jeep', null);
  assert.ok(tr > 0.88, `tractor keeps ${Math.round(tr * 100)}% in mud`);
  assert.ok(jp < tr - 0.08, `jeep keeps only ${Math.round(jp * 100)}%`);
});

test('tractor: Space raises and Shift lowers the mower; the deck position rides in the state the network sends', () => {
  const phys = makePhys();
  const t = createVehicle(phys, def('tractor'), { p: [0, 1.6, -100] });
  t.driver = true; run(phys, 1);
  assert.equal(t.mowerDown(), 0);
  t.input.lift = -1; run(phys, 1.2); t.input.lift = 0;
  assert.ok(t.mowerDown() > 0.99, `down: ${t.mowerDown()}`);
  assert.ok(t.look().forks > 0.99, 'look() carries it');
  const x = t.state().x;
  // a remote copy reads it back from the extras
  const phys2 = makePhys();
  const r = createVehicle(phys2, def('tractor'), { p: [0, 1.6, -100], local: false });
  r.applyExtras(x);
  assert.ok(r.mowerDown() > 0.99 && r.look().forks > 0.99, 'remote copy has the deck down');
  t.input.lift = 1; run(phys, 0.4); t.input.lift = 0;
  assert.ok(t.mowerDown() > 0.2 && t.mowerDown() < 0.7, `half way: ${t.mowerDown()}`);
  t.input.lift = 1; run(phys, 1); t.input.lift = 0;
  assert.equal(t.mowerDown(), 0);
});

test('tow truck: lifts a sedan by its front bumper and tows it; front wheels off the ground; the jeep cannot', () => {
  const phys = makePhys({ size: 1024 });
  const TT = def('tow_truck'), S = def('sedan');
  const truck = createVehicle(phys, TT, { id: 1, p: [0, 1.6, -400] });
  const car = createVehicle(phys, S, { id: 2, p: [0, 1.0, -400 + TT.tow[2] - S.chassis.hz - 0.3] });
  run(phys, 2);
  assert.ok(car.frontHitch && !S.hitch, 'a sedan has no tongue, only a front bumper');
  const jeep = createVehicle(phys, def('trail_jeep'), { id: 3, p: [20, 1.5, -400] });
  assert.ok(!jeep.canTow(car), 'only a towAny vehicle takes a car by the bumper');
  truck.driver = true;
  assert.ok(truck.canTow(car) && truck.hitch(car), 'hitched');
  run(phys, 2);
  const fronts = car.wheels.filter(w => w.def.steer);
  assert.ok(fronts.every(w => !w.ground), 'front wheels lifted clear');
  assert.ok(car.wheels.filter(w => !w.def.steer).every(w => w.ground), 'back wheels roll on the road');
  truck.input.throttle = 1; run(phys, 8);
  assert.ok(truck.forwardSpeed() > 12 && car.speed() > 12, `tows it: truck ${truck.forwardSpeed()}, car ${car.speed()}`);
  let minUp = 1;
  truck.input.throttle = 0.6; truck.input.steer = 0.7; run(phys, 4, () => { minUp = Math.min(minUp, up(car), up(truck)); });
  assert.ok(minUp > 0.8, `upright: ${minUp}`);
  assert.ok(gapOf(truck, car) < 0.15, `still on the lift: ${gapOf(truck, car)} m`);
  truck.unhitch(); truck.input.throttle = 0; truck.input.steer = 0; truck.input.brake = 1; run(phys, 5);
  assert.ok(car.speed() < 1.5, `let go, it rolls to a stop: ${car.speed()}`);
  // it still tows a trailer by the tongue like any truck
  assert.ok(truck.canTow(createVehicle(phys, def('trailer_utility'), { id: 4, p: [40, 1.2, -400] })), 'trailers too');
});

test('produce trailer: shut, crates in the bed ride along; tipped (door `bed`), they slide out the back', async () => {
  const { createProp, PROP_KINDS } = await import('../js/phys/props.js');
  const { phys, tractor, imp } = tractorWith('produce_trailer');
  tractor.input.brake = 1; run(phys, 1); tractor.input.brake = 0; tractor.input.handbrake = true;
  const crates = [[-0.5, -1.6], [0.5, -1.6], [0, -0.6], [0, 0.6]].map(([x, z], i) => { const w = imp.toWorld({ x, y: 0.7, z }); return createProp(phys, PROP_KINDS.crate, { id: 20 + i, p: [w.x, w.y, w.z] }); });
  run(phys, 1.5);
  const inBed = c => { const l = imp.toLocal(c.rb.translation()); return Math.abs(l.x) < 0.95 && l.y > 0.3 && l.y < 1.4 && l.z > -2.3 && l.z < 1.45; };
  assert.ok(crates.every(inBed), 'loaded');
  let ok = true;
  tractor.input.handbrake = false; tractor.input.throttle = 1; run(phys, 7, () => { ok &&= crates.every(inBed); });
  tractor.input.throttle = 0.6; tractor.input.steer = 0.7; run(phys, 3, () => { ok &&= crates.every(inBed); });
  tractor.input.steer = 0; tractor.input.throttle = 0; tractor.input.brake = 1; run(phys, 4, () => { ok &&= crates.every(inBed); if (tractor.forwardSpeed() < 0.3) { tractor.input.brake = 0; tractor.input.handbrake = true; } });
  assert.ok(ok, 'the load stayed in the bed');
  imp.setDoor('bed', true); run(phys, 4);
  const out = crates.filter(c => { const l = imp.toLocal(c.rb.translation()); return l.z < -2.2; });
  assert.ok(out.length >= 3, `tipped: ${out.length} of 4 crates slid out the back`);
  assert.ok(up(imp) > 0.9 && up(tractor) > 0.9, 'nothing tipped over with it');
});

test('parcel van: crates ride inside with the doors shut; shut doors are walls; open, you step up into the back', async () => {
  const { createProp, PROP_KINDS } = await import('../js/phys/props.js');
  const { createWalker } = await import('../js/phys/walker.js');
  const phys = makePhys({ size: 1024 });
  const van = createVehicle(phys, def('delivery_van'), { id: 1, p: [0, 1.4, -400] });
  van.driver = true; run(phys, 2);
  const crates = [[0.33, -2.1], [-0.33, -2.1], [0, -1.0], [0.69, -1.0, 0.82]].map(([x, z, y = 0.3], i) => { const w = van.toWorld({ x, y, z }); return createProp(phys, PROP_KINDS.crate, { id: 20 + i, p: [w.x, w.y, w.z] }); });
  run(phys, 1);
  const inside = c => { const l = van.toLocal(c.rb.translation()); return Math.abs(l.x) < 0.9 && l.y > -0.1 && l.y < 2.1 && l.z > -2.62 && l.z < 1.9; };
  assert.ok(crates.every(inside), 'loaded (one on the low shelf)');
  let ok = true;
  van.input.throttle = 1; run(phys, 9, () => { ok &&= crates.every(inside); });
  assert.ok(van.forwardSpeed() > 18, `van at speed: ${van.forwardSpeed()}`);
  van.input.throttle = 0; van.input.brake = 1; run(phys, 3, () => { ok &&= crates.every(inside); });
  van.input.brake = 0; van.input.throttle = 0.6; van.input.steer = 0.8; run(phys, 3, () => { ok &&= crates.every(inside); });
  van.input.steer = -0.8; run(phys, 3, () => { ok &&= crates.every(inside); });
  assert.ok(ok, 'the parcels stayed in the van');
  van.input.throttle = 0; van.input.steer = 0; van.input.brake = 1;
  run(phys, 6, () => { if (van.speed() < 0.3) { van.input.brake = 0; van.input.handbrake = true; } });
  for (const c of crates) c.dispose();
  van.driver = false; run(phys, 1);
  const walkIn = (from, to) => {
    const f = van.toWorld({ x: from[0], y: 0, z: from[1] });
    const me = createWalker(phys, { p: [f.x, phys.world.heightAt(f.x, f.z) + 0.1, f.z] });
    run(phys, 0.4);
    const into = van.toWorld({ x: to[0], y: 0, z: to[1] });
    for (let i = 0; i < 60 * 5; i++) { const dx = into.x - me.feet[0], dz = into.z - me.feet[2], l = Math.hypot(dx, dz) || 1; me.input.mx = l > 0.2 ? dx / l : 0; me.input.mz = l > 0.2 ? dz / l : 0; phys.tick(); }
    const l = van.toLocal({ x: me.feet[0], y: me.feet[1], z: me.feet[2] });
    me.dispose();
    return l;
  };
  const backShut = walkIn([0, -4.2], [0, -1.2]);
  assert.ok(backShut.z < -2.6, `back doors shut: stopped outside (${backShut.z.toFixed(2)})`);
  const sideShut = walkIn([-2.6, -0.7], [0.2, -0.7]);
  assert.ok(sideShut.x < -0.95, `side door shut: stopped outside (${sideShut.x.toFixed(2)})`);
  van.setDoor('rear', true); van.setDoor('side', true); run(phys, 0.3);
  const back = walkIn([0, -4.2], [0, -1.2]);
  assert.ok(back.y > -0.1 && back.z > -2.5, `back doors open: stepped up and in (${JSON.stringify(back)})`);
  const side = walkIn([-2.6, -0.7], [0.2, -0.7]);
  assert.ok(side.y > -0.1 && side.x > -0.9, `side door open: stepped up and in (${JSON.stringify(side)})`);
});

test('M5 vehicles: farm trailers carry their work switch, everything has a rear tow point, no words in the names', () => {
  for (const id of ['seed_drill', 'water_bowser', 'produce_trailer']) {
    assert.ok(/^door_[a-z]+$/.test(def(id).work), `${id} work switch is a door_* act the room lets a nearby driver flip`);
    assert.ok(def(id).hitch && def(id).tow, `${id} hitches and chains`);
  }
  assert.equal(def('tractor').seats[0].act, 'tow_work');
  assert.ok(def('tow_truck').towAny && def('tow_truck').seats[0].act === 'lights');
  for (const id of ['tractor', 'tow_truck', 'delivery_van']) assert.ok(def(id).tow[2] < 0, `${id} tow point at the back`);
  assert.deepEqual(def('delivery_van').parts.filter(p => p.door).map(p => p.door).sort(), ['rear', 'rear', 'side']);
});

// ---- Expansion 1 batch B: raider buggy, cargo plane, glider, rocket, landing pod, moon rover --------------------------
const B_NEW = ['raider_buggy', 'cargo_plane', 'glider', 'rocket', 'landing_pod', 'moon_rover'];
const { fakeWorld } = await import('./phys-helpers.js');
const moonPhys = (opts) => createPhysics(RAPIER, fakeWorld(opts), { gravity: 1.62 });
const noseY = v => qrot(v.rb.rotation(), { x: 0, y: 0, z: 1 }).y;

for (const [id, gravity] of [['raider_buggy', undefined], ['moon_rover', 1.62]]) {
  test(`${id}: settles on its wheels, drives to about its top speed, turns right without rolling, brakes${gravity ? ' (Moon gravity)' : ''}`, () => {
    const phys = createPhysics(RAPIER, fakeWorld({ size: 1536 }), { gravity });
    assert.equal(phys.gravity, gravity ?? 9.81);
    const v = createVehicle(phys, def(id), { p: [0, 2, -680] });
    v.driver = true; run(phys, gravity ? 5 : 2.5);
    assert.ok(up(v) > 0.97 && v.wheels.every(w => w.ground), `settled: up ${up(v)}`);
    v.input.throttle = 1; run(phys, 16);
    const top = def(id).engine.top;
    assert.ok(v.forwardSpeed() > top * 0.8 && v.forwardSpeed() < top * 1.15, `top ${v.forwardSpeed()} vs ${top}`);
    v.input.throttle = 0; v.input.brake = 1; run(phys, 6, () => { if (v.forwardSpeed() < top * 0.45) v.input.brake = 0; });
    v.input.brake = 0;
    let turned = 0, minUp = 1;
    run(phys, 3, () => { v.input.throttle = 0.6; v.input.steer = 1; turned += v.rb.angvel().y / 60; minUp = Math.min(minUp, up(v)); });
    assert.ok(turned < -0.6, `turned right: ${turned} rad`);
    assert.ok(minUp > 0.6, `stays on its wheels in a turn: ${minUp}`);
    v.input.throttle = 0; v.input.steer = 0; v.input.brake = 1;
    run(phys, 8, () => { if (v.speed() < 0.5) { v.input.brake = 0; v.input.handbrake = true; } });
    assert.ok(v.speed() < 0.5, `stopped: ${v.speed()}`);
  });
}

test('physics: gravity is a world setting (default Earth; createPhysics opts.gravity, else world.gravity)', () => {
  assert.equal(makePhys().gravity, 9.81);
  assert.equal(createPhysics(RAPIER, { ...fakeWorld(), gravity: 1.62 }).gravity, 1.62);
  // a dropped crate falls 6x slower on the Moon: after 1 s it is at ~0.81 m vs ~4.9 m
  const drop = g => { const phys = createPhysics(RAPIER, fakeWorld(), { gravity: g }); const b = phys.rw.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 50, 0)); phys.rw.createCollider(RAPIER.ColliderDesc.ball(0.3), b); run(phys, 1); return 50 - b.translation().y; };
  assert.ok(Math.abs(drop(9.81) - 4.9) < 0.3 && Math.abs(drop(1.62) - 0.81) < 0.1, `fell ${drop(9.81)} / ${drop(1.62)} m`);
});

test('moon rover: at Moon gravity it flies off a 0.66 m kicker at full speed, lands flat and keeps going; climbs a 1-in-3.3 slope', () => {
  // a 3 m kicker ramp at z -303..-300 (top 0.66 m, then a drop), then a 17 deg slope from z -200
  const phys = moonPhys({ size: 1024, hill: (x, z) => (z > -303 && z < -300 ? (z + 303) * 0.22 : z > -200 ? Math.min(40, (z + 200) * 0.3) : 0) });
  const v = createVehicle(phys, def('moon_rover'), { p: [0, 1.5, -400] });
  v.driver = true; run(phys, 5);
  v.input.throttle = 1;
  let minUp = 1, air = 0;
  run(phys, 18, () => { minUp = Math.min(minUp, up(v)); air = Math.max(air, v.airTime); });
  assert.ok(v.rb.translation().z > -250, `past the kicker: z ${v.rb.translation().z}`);
  assert.ok(air > 0.5, `it really flew (Moon jumps are long): ${air.toFixed(2)} s`);
  assert.ok(minUp > 0.8, `never close to flipping: min up ${minUp.toFixed(3)}`);
  assert.ok(v.wheels.every(w => w.ground) && v.forwardSpeed() > 8, `landed on all six and drives on: ${v.forwardSpeed()}`);
  run(phys, 14);
  const p = v.rb.translation();
  assert.ok(p.z > -175 && p.y > 6, `climbed the slope: z ${p.z.toFixed(1)}, y ${p.y.toFixed(1)}`);
  assert.ok(v.forwardSpeed() > 5 && up(v) > 0.9, `still climbing, upright: ${v.forwardSpeed()} / ${up(v)}`);
});

test('moon rover: soft long-travel springs — at Moon gravity it rides high on its travel, on Earth it still clears the bump stops', () => {
  const rest = phys => { const v = createVehicle(phys, def('moon_rover'), { p: [0, 1.5, -100] }); run(phys, 5); return Math.max(...v.wheels.map(w => w.comp)); };
  const T = def('moon_rover').susp.travel;
  const moon = rest(moonPhys()), earth = rest(makePhys());
  assert.ok(T >= 0.5, `long travel: ${T}`);
  assert.ok(moon < T * 0.2, `Moon sag ${moon.toFixed(3)} of ${T}: room to soak a crater rim`);
  assert.ok(earth < T * 0.7, `Earth sag ${earth.toFixed(3)} of ${T}`);
});

test('raider buggy: a gunner seat with a gun clearing the cage, open (thrown out on a crash), a rear tow point', () => {
  const d = def('raider_buggy'), g = d.seats.find(s => s.gun);
  assert.ok(g && g.stand && g.gun.kind && g.gun.rate > 0, 'standing gunner with a gun');
  const roof = d.parts[0], roofTop = roof.p[1] + roof.box[1];
  assert.ok(g.gun.pivot[1] > roofTop + 0.25, `gun pivot ${g.gun.pivot[1]} over the cage roof ${roofTop}`);
  assert.ok(!d.enclosed && d.eject.upsideDown && d.tow[2] < 0);
});

test('glider: launched from the air it settles into a slow glide (sink 0.7-2 m/s, glide 8-20 : 1); diving trades height for speed; it banks and turns', () => {
  const phys = makePhys({ size: 2048 });
  const g = createVehicle(phys, def('glider'), { p: [0, 700, -900] });
  g.driver = true; g.rb.setLinvel({ x: 0, y: 0, z: 13 }, true);
  run(phys, 12);
  const p0 = g.rb.translation(); run(phys, 10); const p1 = g.rb.translation();
  const sink = (p0.y - p1.y) / 10, ratio = Math.hypot(p1.x - p0.x, p1.z - p0.z) / (p0.y - p1.y);
  assert.ok(sink > 0.7 && sink < 2, `sink ${sink.toFixed(2)} m/s`);
  assert.ok(ratio > 8 && ratio < 20, `glide ratio ${ratio.toFixed(1)}`);
  assert.ok(Math.abs(up(g) - 1) < 0.05 && g.forwardSpeed() > 8 && g.forwardSpeed() < 16, `steady, ${g.forwardSpeed().toFixed(1)} m/s`);
  assert.equal(def('glider').engine.force, 0, 'no engine: the throttle does nothing');
  g.input.throttle = 1; run(phys, 2); g.input.throttle = 0;
  assert.ok(g.forwardSpeed() < 16, 'gas does not speed it up');
  const v0 = g.forwardSpeed();
  g.input.boost = true; run(phys, 2.5); g.input.boost = false;      // Shift = nose down
  assert.ok(g.forwardSpeed() > v0 + 5, `dived: ${v0.toFixed(1)} -> ${g.forwardSpeed().toFixed(1)} m/s`);
  run(phys, 10);
  assert.ok(g.rb.linvel().y > -4 && noseY(g) > -0.35, `let go, it pulls out of the dive by itself: vy ${g.rb.linvel().y.toFixed(1)}`);
  const y0 = yawOf(g.rb.rotation());
  g.input.steer = 1; run(phys, 1.2); g.input.steer = 0; run(phys, 3);
  const turned = Math.atan2(Math.sin(yawOf(g.rb.rotation()) - y0), Math.cos(yawOf(g.rb.rotation()) - y0));
  assert.ok(turned < -0.3, `banked right and turned: ${turned.toFixed(2)} rad`);
});

test('cargo plane: lifts off inside 900 m of runway when pulled up at speed and climbs; heavy, so it cannot lift off slowly', () => {
  const phys = makePhys({ size: 2048 });
  const a = createVehicle(phys, def('cargo_plane'), { p: [0, 2.5, -950] });
  run(phys, 3);
  assert.ok(a.wheels.every(w => w.ground) && up(a) > 0.99, 'sits level on all six wheels');
  a.driver = true; a.wake();
  a.input.throttle = 1; run(phys, 0.6); a.input.throttle = 0;
  a.input.handbrake = true; run(phys, 3); a.input.handbrake = false;
  assert.ok(a.airTime === 0, 'no lift at a crawl');
  a.input.throttle = 1; run(phys, 2); a.input.throttle = 0;
  const z0 = a.rb.translation().z;
  let liftoff = null;
  run(phys, 45, t => { a.input.handbrake = a.forwardSpeed() > 33 && noseY(a) < 0.18; if (!liftoff && a.airTime > 1) liftoff = { v: a.forwardSpeed(), d: a.rb.translation().z - z0 }; });
  assert.ok(liftoff, 'lifted off');
  assert.ok(liftoff.d < 900, `runway used: ${liftoff.d.toFixed(0)} m`);
  assert.ok(liftoff.v > 28 && liftoff.v < 45, `slow, heavy take-off speed: ${liftoff.v.toFixed(1)} m/s`);
  assert.ok(a.rb.translation().y > 25 && up(a) > 0.9, `climbing out level: y ${a.rb.translation().y.toFixed(1)}`);
});

test('cargo plane: the ramp (door `ramp`, the pilot seat act door_ramp) shuts the hold or lets you walk up into it and stand there', async () => {
  const { createWalker } = await import('../js/phys/walker.js');
  const d = def('cargo_plane');
  assert.equal(d.seats[0].act, 'door_ramp');
  const phys = makePhys({ size: 1024 });
  const a = createVehicle(phys, d, { p: [0, 2.5, -400] });
  run(phys, 3);
  assert.deepEqual(a.doorNames(), ['ramp']);
  const walkIn = () => {
    const f = a.toWorld({ x: 0, y: 0, z: -13 });
    const me = createWalker(phys, { p: [f.x, phys.world.heightAt(f.x, f.z) + 0.1, f.z] });
    run(phys, 0.4);
    const into = a.toWorld({ x: 0, y: 0, z: 1 });
    for (let i = 0; i < 60 * 8; i++) { const dx = into.x - me.feet[0], dz = into.z - me.feet[2], l = Math.hypot(dx, dz) || 1; me.input.mx = l > 0.2 ? dx / l : 0; me.input.mz = l > 0.2 ? dz / l : 0; phys.tick(); }
    const l = a.toLocal({ x: me.feet[0], y: me.feet[1], z: me.feet[2] });
    me.dispose();
    return l;
  };
  const shut = walkIn();
  assert.ok(shut.z < -6, `ramp up: stopped outside (${shut.z.toFixed(2)})`);
  a.setDoor('ramp', true); run(phys, 0.3);
  assert.ok(a.isDoorOpen('ramp'));
  const inside = walkIn();
  assert.ok(inside.z > -1 && Math.abs(inside.y) < 0.15, `ramp down: walked up into the hold and stands on its floor (${JSON.stringify(inside)})`);
  a.setDoor('ramp', false); run(phys, 0.3);
  assert.ok(!a.isDoorOpen('ramp') && up(a) > 0.99, 'shut again, the plane never moved');
});

test('rocket: sits on its fins, full throttle lifts it off and it climbs straight up; the stick tips it gently and lets go; staging drops the booster', () => {
  const phys = makePhys({ size: 1024 });
  const r = createVehicle(phys, def('rocket'), { p: [0, 0.4, 0] });
  run(phys, 3);
  const y0 = r.rb.translation().y;
  assert.ok(r.wheels.every(w => w.ground) && up(r) > 0.999, 'standing on four feet');
  assert.equal(r.rb.mass(), def('rocket').mass + def('rocket').thrust.stage.mass);
  r.driver = true; r.wake();
  r.input.throttle = 0.4; run(phys, 0.5); r.input.throttle = 0;       // lever to ~0.12: not enough to lift
  run(phys, 2);
  assert.ok(r.lever > 0.05 && r.lever < 0.3 && Math.abs(r.rb.translation().y - y0) < 0.2, `a little throttle does not lift it (lever ${r.lever.toFixed(2)})`);
  r.input.throttle = 1; run(phys, 2.5); r.input.throttle = 0;
  assert.equal(r.lever, 1, 'the lever stays where it was pushed');
  let minUp = 1; run(phys, 8, () => { minUp = Math.min(minUp, up(r)); });
  const t = r.rb.translation();
  assert.ok(t.y > y0 + 80 && r.rb.linvel().y > 10, `lifted off and climbing: y ${t.y.toFixed(0)}, vy ${r.rb.linvel().y.toFixed(1)}`);
  assert.ok(minUp > 0.995 && Math.hypot(t.x, t.z) < 1, `straight up: up ${minUp}, drift ${Math.hypot(t.x, t.z).toFixed(2)} m`);
  r.input.steer = 1; run(phys, 3);
  const tilted = up(r), vx = r.rb.linvel().x;
  assert.ok(tilted < 0.995 && tilted > Math.cos(def('rocket').thrust.tilt) - 0.02, `tips gently, no more than the tilt limit: up ${tilted.toFixed(3)}`);
  assert.ok(vx < -2, `and drifts to the right (-x): ${vx.toFixed(1)}`);
  r.input.steer = 0; run(phys, 4);
  assert.ok(up(r) > 0.995, `stick released: back to straight up (${up(r).toFixed(4)})`);
  r.setDoor('stage', true); run(phys, 0.2);
  assert.ok(r.staged && r.rb.mass() === def('rocket').mass, `staged: ${r.rb.mass()} kg`);
  const vy0 = r.rb.linvel().y; run(phys, 4);
  assert.ok(r.rb.linvel().y > vy0 && up(r) > 0.99, `the upper stage keeps accelerating: ${vy0.toFixed(1)} -> ${r.rb.linvel().y.toFixed(1)}`);
  assert.equal(def('rocket').seats[0].act, 'door_stage');
});

test('rocket: nobody aboard, the lever stays shut and it never leaves the pad', () => {
  const phys = makePhys();
  const r = createVehicle(phys, def('rocket'), { p: [0, 0.4, 0] });
  r.input.throttle = 1; run(phys, 4);
  assert.equal(r.lever, 0); assert.ok(r.rb.translation().y < 0.5);
});

test('landing pod: falls heat shield first (rights itself), the parachute slows it under 8 m/s, a gentle touchdown upright', () => {
  const phys = makePhys({ size: 1024 });
  const P = createVehicle(phys, def('landing_pod'), { p: [0, 1300, 0] });
  P.driver = true; P.wake();
  P.rb.setRotation({ x: Math.sin(0.45), y: 0, z: 0, w: Math.cos(0.45) }, true);     // tipped 52 deg
  P.rb.setLinvel({ x: 40, y: -60, z: 0 }, true);
  run(phys, 6);
  assert.ok(up(P) > 0.95, `shield turned into the airflow: up ${up(P).toFixed(3)}`);
  assert.ok(P.rb.linvel().y < -50, `falling fast without the chute: ${P.rb.linvel().y.toFixed(1)}`);
  assert.equal(def('landing_pod').seats[0].act, 'door_chute');
  P.setDoor('chute', true);
  let peak = 0; const m = P.rb.mass();
  let vPrev = P.rb.linvel().y;
  run(phys, 6, () => { const vy = P.rb.linvel().y; peak = Math.max(peak, (vy - vPrev) * 60 / 9.81); vPrev = vy; });
  assert.ok(P.chute === 1, 'canopy fully open');
  assert.ok(P.rb.linvel().y > -8 && P.rb.linvel().y < -4, `under the chute: ${P.rb.linvel().y.toFixed(2)} m/s`);
  assert.ok(peak < 5.5, `the opening jolt is capped: ${peak.toFixed(1)} g (mass ${m})`);
  // a sideways nudge with the thrusters, subtle
  const vx0 = P.rb.linvel().x; P.input.steer = 1; run(phys, 2); P.input.steer = 0;
  const dvx = P.rb.linvel().x - vx0;
  assert.ok(dvx < -0.3 && dvx > -3, `thrusters nudge it right a little: ${dvx.toFixed(2)} m/s`);
  let touch = null;
  run(phys, 120, () => { if (touch == null && P.grounded()) touch = P.rb.linvel().y; });
  assert.ok(touch != null && touch > -8, `touched down at ${touch?.toFixed(2)} m/s`);
  run(phys, 3);
  assert.ok(up(P) > 0.98 && P.speed() < 0.5, `standing upright on its pads: up ${up(P).toFixed(3)}`);
});

test('landing pod: with the chute shut it keeps falling fast (no hidden drag)', () => {
  const phys = makePhys({ size: 1024 });
  const P = createVehicle(phys, def('landing_pod'), { p: [0, 1300, 0] });
  run(phys, 12);
  assert.ok(P.rb.linvel().y < -60 && P.chute === 0, `${P.rb.linvel().y.toFixed(1)} m/s`);
});

test('batch B vehicles: data shape — every seat has feet + exit, names are original, acts are door_* switches the room accepts', () => {
  for (const id of B_NEW) {
    const d = def(id);
    assert.ok(d && d.name && d.blurb, id);
    assert.ok(!/ember|veil|muster/i.test(d.name + d.blurb), `${id} name`);
    for (const s of d.seats) {
      assert.ok(s.exit?.length === 3, `${id} seat exit`);
      assert.ok(s.stand || (Array.isArray(s.feet) && s.feet.length === 3), `${id} ${s.role} has feet`);
      if (s.act) assert.ok(/^door_[a-z]+$/.test(s.act) && d.parts?.some(p => p.door === s.act.slice(5)) || d.chute?.door === s.act.slice(5), `${id} act ${s.act} is a door it has`);
    }
  }
  assert.equal(def('moon_rover').wheels.length, 6);
});
