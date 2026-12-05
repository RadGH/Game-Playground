// Planet Kit — flight: orbits stay put, the moon's pull takes over at its sphere without a jump, the air fades into
// real orbits, take-off and landing on both bodies, the whole trip ground → orbit → moon landing, and the same
// controls always give the same flight, bit for bit.
//   node --test planetkit/tests/sim.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { BODIES } from '../js/data.js';
import { makePlanetGen } from '../js/planetgen.js';
import { makeMoonGen } from '../js/moongen.js';
import { makeSystem } from '../js/sim/system.js';
import { newShip, step, advance, airAt, rotate, qFromNoseUp, cloneShip } from '../js/sim/ship.js';
import { elements, len, sub, scale, add, norm, cross } from '../js/sim/orbit.js';
import { createAutopilot, flyProgramme } from '../js/sim/autopilot.js';
import { dsincos, dexp } from '../js/sim/dmath.js';
import { findSpot } from '../js/spot.js';

const pg = makePlanetGen(BODIES.planet), mg = makeMoonGen(BODIES.moon);
const sys = makeSystem(BODIES);
const env = { sys, cfg: BODIES.ship, ground: { planet: d => Math.max(0, pg.heightAt(d, 0.5)), moon: d => mg.heightAt(d, 0.5) } };
const P = sys.planet, M = sys.moon;
const site = findSpot(pg, BODIES.planet.seed, { maxLat: 0.06 });
const onPlanet = () => newShip({ body: 'planet', pos: site.dir.map(v => v * (P.R + env.ground.planet(site.dir))) });
/** A coasting ship on a circle of radius r around a body, in the equator plane, going east. */
function circling(body, r, t = 0) {
  const B = sys.bodies[body], vc = Math.sqrt(B.mu / r);
  const s = newShip({ body, pos: [r, 0, 0] });
  s.landed = false; s.v = [0, 0, -vc]; s.t = t;                    // at +x, east is −z (prograde for the moon too)
  return s;
}

test('deterministic maths matches the library to ~1e-14 (and never calls it)', () => {
  for (let k = -50; k <= 50; k++) { const a = k * 0.731; const [s, c] = dsincos(a); assert.ok(Math.abs(s - Math.sin(a)) < 1e-13 && Math.abs(c - Math.cos(a)) < 1e-13); }
  for (let k = 0; k < 50; k++) { const x = -k * 0.37; assert.ok(Math.abs(dexp(x) / Math.exp(x) - 1) < 1e-10); }
});

test('the moon goes round on a Kepler circle, at its distance, the way a ship launched east goes', () => {
  const a = sys.moonState(0), b = sys.moonState(M.orbit.period / 4);
  assert.ok(Math.abs(len(a.pos) - M.orbit.distance) < 1e-3 && Math.abs(len(b.pos) - M.orbit.distance) < 1e-3);
  assert.ok(Math.abs(len(a.vel) - Math.sqrt(P.mu / M.orbit.distance)) < 1e-6);
  assert.ok(cross(a.pos, a.vel)[1] > 0, 'angular momentum along +y (prograde for an eastward launch)');
  const hrs = M.orbit.period / 3600;
  assert.ok(hrs > 30 && hrs < 45, `period ${hrs} h`);
  assert.ok(M.soi > 2.2e6 && M.soi < 2.7e6, `sphere of influence ${M.soi}`);
});

test('a circular orbit above the air stays within 0.1 % over 10 orbits (planet and moon)', () => {
  for (const [body, r] of [['planet', P.R + 100000], ['moon', M.R + 40000]]) {
    const s = circling(body, r, body === 'moon' ? 0 : 0);
    const el0 = elements(sys.bodies[body].mu, s.p, s.v);
    let lo = Infinity, hi = 0;
    const T = 2 * Math.PI * Math.sqrt(r ** 3 / sys.bodies[body].mu);
    for (let k = 0; k < 400; k++) { advance(s, {}, T / 40, env); const d = len(s.p); lo = Math.min(lo, d); hi = Math.max(hi, d); }
    assert.equal(s.body, body);
    assert.ok((hi - lo) / r < 0.001, `${body}: radius wandered ${(((hi - lo) / r) * 100).toFixed(3)} %`);
    const el1 = elements(sys.bodies[body].mu, s.p, s.v);
    assert.ok(Math.abs(el1.energy / el0.energy - 1) < 0.001, 'energy kept');
  }
});

test("crossing into the moon's sphere: the same place and speed before and after (only the reference changes)", () => {
  // a ship on the planet side of the boundary, falling towards the moon
  const t = 1000, m = sys.moonState(t);
  const towards = norm(scale(m.pos, -1));
  const p = add(m.pos, scale(towards, -(M.soi + 50)));               // 50 m outside the sphere, beyond the moon
  const s = newShip({ body: 'planet', pos: p }); s.landed = false; s.t = t;
  s.v = add(m.vel, scale(towards, 300));                            // 300 m/s towards the moon (relative)
  const inertialBefore = { p: s.p.slice(), v: s.v.slice() };
  step(s, {}, 0.5, env);
  assert.equal(s.body, 'moon'); assert.equal(s.soiChanges, 1);
  const m2 = sys.moonState(s.t);
  const pBack = add(s.p, m2.pos), vBack = add(s.v, m2.vel);
  // after 0.5 s the inertial state must equal a plain planet-gravity step (no jump at the switch)
  // one leapfrog step under the planet's gravity alone
  const gAt = p => scale(norm(p), -P.mu / len(p) ** 2);
  const vHalf = add(inertialBefore.v, scale(gAt(inertialBefore.p), 0.25)), pExp = add(inertialBefore.p, scale(vHalf, 0.5));
  const vExp = add(vHalf, scale(gAt(pExp), 0.25));
  assert.ok(len(sub(pBack, pExp)) < 1e-3, `position jumped ${len(sub(pBack, pExp))} m`);
  assert.ok(len(sub(vBack, vExp)) < 1e-6, `speed jumped ${len(sub(vBack, vExp))} m/s`);
  // and now the moon pulls: speed relative to the moon grows as it falls
  const v0 = len(s.v); advance(s, {}, 600, env); assert.ok(len(s.v) > v0, 'falling towards the moon speeds up');
  // leaving again switches back, again without a jump
  const out = circling('moon', M.soi - 10, 5000); out.v = scale(norm(out.p), 400);
  const mm = sys.moonState(out.t), inP = add(out.p, mm.pos);
  step(out, {}, 0.1, env);
  assert.equal(out.body, 'planet');
  assert.ok(len(sub(out.p, add(inP, scale(add(norm(sub(inP, mm.pos)), [0, 0, 0]), 0)))) < 200, 'came out where it was');
});

test('the air: thick at the ground, thin by 25 km, gone above 70 km (arcade helpers fade into real orbits)', () => {
  const at = alt => { const s = newShip({ body: 'planet', pos: [0, P.R + alt, 0] }); return airAt(s, env); };
  assert.ok(at(0) > 0.99); assert.ok(at(25000) < 0.05); assert.equal(at(70000), 0); assert.equal(at(300000), 0);
  // above the air, a coasting ship keeps its orbital energy exactly as in a vacuum (no drag, no steering)
  const s = circling('planet', P.R + 75000); const e0 = elements(P.mu, s.p, s.v).energy;
  advance(s, {}, 600, env);
  assert.ok(Math.abs(elements(P.mu, s.p, s.v).energy / e0 - 1) < 1e-5);
});

test('in thick air it flies like a plane: the path follows the nose, the wings hold it up when fast', () => {
  const s = onPlanet(); s.landed = false;
  const up = norm(s.p), east = norm(cross([0, 1, 0], up));
  s.p = scale(up, len(s.p) + 1500); s.v = scale(east, 160); s.q = qFromNoseUp(east, up);
  // pitch 20° to the north for a few seconds: the velocity swings to follow
  const north = norm(cross(up, east));
  const nose = norm(add(scale(east, Math.cos(0.35)), scale(north, Math.sin(0.35))));
  advance(s, { throttle: 0.35, hold: { nose, up } }, 6, env);
  const vdir = norm(s.v);
  assert.ok(vdir[0] * nose[0] + vdir[1] * nose[1] + vdir[2] * nose[2] > 0.97, 'velocity turned with the nose');
  const h0 = len(s.p); advance(s, { throttle: 0.35, hold: { nose, up } }, 10, env);
  assert.ok(Math.abs(len(s.p) - h0) < 120, `level flight held (changed ${Math.round(len(s.p) - h0)} m in 10 s)`);
});

test('take off and land on the planet, and on the moon, without a hard landing', () => {
  for (const body of ['planet', 'moon']) {
    const B = sys.bodies[body];
    const d = body === 'planet' ? site.dir : norm([0.3, 0.2, 0.93]);
    const s = newShip({ body, pos: d.map(v => v * (B.R + env.ground[body](d))) });
    if (body === 'moon') s.t = 0;
    // climb on the lift thrusters for 25 s, then let the autopilot land it
    advance(s, { lift: 1, hold: { nose: rotate(s.q, [0, 0, 1]), up: norm(s.p) } }, 25, env);
    assert.equal(s.landed, false, `${body}: lifted off`);
    const climbed = len(s.p) - B.R - env.ground[body](norm(s.p));
    assert.ok(climbed > 100, `${body}: climbed ${Math.round(climbed)} m`);
    const r = flyProgramme(s, env, createAutopilot(env, { goal: 'land' }), { advance, maxTime: 2000 });
    assert.ok(r.ok, `${body}: ${r.reason}`);
    assert.equal(s.landed, true); assert.equal(s.hardLandings, 0);
    assert.ok(s.impact < BODIES.ship.landSpeed, `${body}: touched down at ${s.impact.toFixed(2)} m/s`);
    assert.equal(s.body, body);
  }
});

test('the whole trip: ground → 100 km orbit → across → moon landing, on the autopilot', () => {
  const s = onPlanet();
  const r = flyProgramme(s, env, createAutopilot(env, { goal: 'moon', cruise: 0 }), { advance, maxTime: 60000 });
  const phases = r.log.map(l => l.phase);
  assert.ok(r.ok, `${r.reason} — ${JSON.stringify(r.log)}`);
  for (const p of ['liftoff', 'ascent', 'circularize', 'wait-phase', 'transfer', 'coast-moon', 'capture', 'land', 'landed']) assert.ok(phases.includes(p), `went through ${p}`);
  assert.equal(s.body, 'moon'); assert.equal(s.landed, true); assert.equal(s.hardLandings, 0);
  assert.equal(s.soiChanges, 1, 'entered the moon\'s sphere once');
  const orbit = r.log.find(l => l.phase === 'wait-phase');
  assert.ok(orbit.alt > 85000 && orbit.alt < 130000, `parking orbit at ${orbit.alt} m`);
});

test('the cruise drive (the default, no time speed-up): ground → orbit → straight across → moon landing within ~40 minutes', () => {
  const s = onPlanet();
  const r = flyProgramme(s, env, createAutopilot(env, { goal: 'moon' }), { advance, maxTime: 6000 });
  const phases = r.log.map(l => l.phase);
  assert.ok(r.ok, `${r.reason} — ${JSON.stringify(r.log)}`);
  for (const p of ['ascent', 'circularize', 'cruise', 'capture', 'land', 'landed']) assert.ok(phases.includes(p), `went through ${p}`);
  assert.ok(!phases.includes('wait-phase') && !phases.includes('coast-moon'), 'no waiting, no long coast');
  assert.equal(s.body, 'moon'); assert.equal(s.landed, true); assert.equal(s.hardLandings, 0);
  const cruise = r.log.find(l => l.phase === 'cruise'), arrive = r.log.find(l => l.phase === 'capture');
  const mins = (arrive.t - cruise.t) / 60;
  assert.ok(mins > 10 && mins < 45, `across in ${mins.toFixed(1)} minutes`);
  console.log('cruise across', mins.toFixed(1), 'min; whole trip', (s.t / 60).toFixed(1), 'min');
});

test('same start + same controls = the same flight, bit for bit', () => {
  const fly = () => {
    const s = onPlanet();
    const ap = createAutopilot(env, { goal: 'orbit' });
    flyProgramme(s, env, ap, { advance, maxTime: 2000 });
    advance(s, {}, 3000, env);                                       // and some coasting
    return s;
  };
  const a = fly(), b = fly();
  assert.deepEqual(cloneShip(a), cloneShip(b));
  const fp = createHash('sha1').update(JSON.stringify(cloneShip(a))).digest('hex').slice(0, 12);
  console.log('flight fingerprint', fp);
});

test('back down from orbit: the autopilot lands on Tellmor from a 100 km orbit (through the air), softly', () => {
  // over the launch site's longitude, on the equator plane
  const r = P.R + 100000, vc = Math.sqrt(P.mu / r);
  const d = norm([site.dir[0], 0, site.dir[2]]);
  const s = newShip({ body: 'planet', pos: scale(d, r) });
  s.landed = false; s.v = scale(norm(cross([0, 1, 0], d)), vc);
  const res = flyProgramme(s, env, createAutopilot(env, { goal: 'land' }), { advance, maxTime: 4000 });
  assert.ok(res.ok, res.reason);
  assert.equal(s.body, 'planet'); assert.equal(s.landed, true); assert.equal(s.hardLandings, 0);
});
