// Knockback (combat feel, 2026-11-13): hits shove bodies by damage / mass, blasts push outward, caps hold,
// static bodies never move. Run: node --test prototypes/voidwright/tests/knockback.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, splash, knock, knockDv, KNOCK_CAP, KNOCK_CAP_PLAYER, KNOCK_POOL } from '../js/sim/world.js';
import { buildPremade, generateShip, generateStation } from '../js/sim/shipgen.js';

const speed = s => Math.hypot(s.vx, s.vy);
function world(...bodies) {
  const w = createWorld({ seed: 3 });
  for (const b of bodies) { b.vx = 0; b.vy = 0; b.va = 0; w.bodies.push(b); }
  // the spatial hash is built inside step(); splash() reads it, so build it the same way
  for (const s of w.bodies) { const k = Math.floor(s.x / 400) * 73856093 ^ Math.floor(s.y / 400) * 19349663; let l = w.hash.get(k); if (!l) w.hash.set(k, l = []); l.push(s); }
  return w;
}

test('a light ship is shoved much further than a heavy one by the same hit', () => {
  const gnat = generateShip({ cls: 'skiff', seed: 4 }), big = generateShip({ cls: 'cruiser', seed: 4, tier: 5 });
  assert.ok(big.stats.mass > gnat.stats.mass * 10);
  const w = world(gnat, big);
  knock(w, gnat, gnat.x, gnat.y, 1, 0, knockDv(gnat, 60, 'slug', 'l'));
  knock(w, big, big.x, big.y, 1, 0, knockDv(big, 60, 'slug', 'l'));
  assert.ok(speed(gnat) > speed(big) * 8, `gnat ${speed(gnat)} vs cruiser ${speed(big)}`);
  assert.ok(gnat.vx > 0, 'pushed along the shot');
});

test('one huge hit is capped, and a hail of hits is pooled', () => {
  const s = generateShip({ cls: 'skiff', seed: 2 }); const w = world(s);
  knock(w, s, s.x, s.y, 1, 0, 1e6);
  assert.ok(speed(s) <= KNOCK_CAP + 1e-6);
  for (let i = 0; i < 50; i++) knock(w, s, s.x, s.y, 1, 0, 1e6);   // same instant: the pool is full
  assert.ok(speed(s) <= KNOCK_CAP * KNOCK_POOL + 1e-6, `pooled ${speed(s)}`);
});

test("the player's own ship has a softer cap", () => {
  const P = buildPremade('sparrow'); const w = world(P); w.player = P;
  knock(w, P, P.x, P.y, 0, 1, 1e6);
  assert.ok(speed(P) <= KNOCK_CAP_PLAYER + 1e-6 && speed(P) > 0);
});

test('stations and other static bodies never move', () => {
  const st = generateStation({ seed: 5 }); st.static = true; const w = world(st);
  assert.equal(knock(w, st, st.x, st.y, 1, 0, 500), 0);
  splash(w, st.x + 30, st.y, 120, 400, 'explosive', 'l', null, { noTeam: true });
  assert.equal(st.vx, 0); assert.equal(st.vy, 0);
});

test('a blast pushes bodies outward from its centre', () => {
  const a = generateShip({ cls: 'skiff', seed: 7 }), b = generateShip({ cls: 'skiff', seed: 8 });
  a.x = -60; a.y = 0; b.x = 60; b.y = 0;
  const w = world(a, b);
  splash(w, 0, 0, 120, 60, 'explosive', 'l', null, { noTeam: true });
  assert.ok(a.vx < 0 && b.vx > 0, `a ${a.vx} b ${b.vx}`);
});

test('EMP cannot chain-stun: after a stun ends, the guard turns the next ones into a short slow', async () => {
  const { empHit, EMP_GUARD, step } = await import('../js/sim/world.js');
  const P = buildPremade('sparrow'); const w = world(P); w.player = P;
  empHit(P, 1.4); assert.ok(P.emp >= 1.4);
  let t = 0; while (P.emp > 0 && t < 5) { step(w, 1 / 60, {}); t += 1 / 60; }
  assert.ok(P.empGuard > EMP_GUARD - 0.1, 'guard starts when the stun ends');
  empHit(P, 2); assert.equal(P.emp, 0, 'guns stay on'); assert.ok(P.empSlow > 0 && P.empSlow <= 2 * 0.25 + 1e-9);
  for (let i = 0; i < 60 * 3; i++) step(w, 1 / 60, {});
  assert.equal(P.empGuard, 0); empHit(P, 1); assert.ok(P.emp >= 1, 'stuns again once the guard is gone');
});
