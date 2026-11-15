// Aiming (owner report 2026-11-14): "the view flips around when aiming at enemies" and "the Mule can't shoot anything
// but makes machine gun noises". These pin the RULES: the camera's up stays square to the view and never jumps; the
// ship rolls to the camera; a gun on the nose hits what is dead ahead; holding Fire always shoots toward the crosshair.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRig, turnRig, rollRig, aimRigAt, rightOf } from '../js/core/rig.js';
import { createWorld, step, addBody } from '../js/sim/world.js';
import { generateGalaxy, spawnShip } from '../js/sim/galaxy.js';
import { newGame, liveGrid } from '../js/sim/state.js';
import { createBody, upOf, forward, turretFrame, turretDir } from '../js/sim/body.js';
import { vadd, vsub, vdot, vnorm, vscale, rng } from '../js/core/math.js';

globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };
const deg = (a, b) => Math.acos(Math.max(-1, Math.min(1, vdot(a, b)))) * 180 / Math.PI;

test('camera: up stays square to the view, and the horizon never jumps, through loops and wild mouse moves', () => {
  const r = createRig(); const R = rng(4);
  let worstRoll = 0;
  for (let i = 0; i < 4000; i++) {
    const before = { aim: r.aim, up: r.up, right: rightOf(r) };
    // big swings, mostly up/down (chasing an enemy over the top and under)
    turnRig(r, (R() - 0.5) * 0.2, (R() - 0.3) * 0.25);
    assert.ok(Math.abs(vdot(r.aim, r.up)) < 1e-6, 'up is perpendicular to the view');
    assert.ok(Math.abs(Math.hypot(r.up.x, r.up.y, r.up.z) - 1) < 1e-6);
    // roll = how far screen-right turned about the view axis, beyond what the turn itself explains
    const turned = deg(before.aim, r.aim); const rightTurn = deg(before.right, rightOf(r));
    worstRoll = Math.max(worstRoll, rightTurn - turned);
  }
  assert.ok(worstRoll < 1, `no frame rolls the horizon on its own (worst ${worstRoll.toFixed(2)}°)`);
});

test('camera: pushing the mouse up keeps going over the top (a loop), never stuck or flipped', () => {
  const r = createRig();
  for (let i = 0; i < 180; i++) turnRig(r, 0, Math.PI / 180);   // 180° straight up and over
  assert.ok(deg(r.aim, { x: 0, y: 0, z: -1 }) < 0.5, 'looking backwards after half a loop');
  assert.ok(deg(r.up, { x: 0, y: -1, z: 0 }) < 0.5, 'upside down, as a real loop would be');
  rollRig(r, Math.PI);
  assert.ok(deg(r.up, { x: 0, y: 1, z: 0 }) < 0.5, 'a half roll brings the horizon back');
  aimRigAt(r, { x: 0, y: 1, z: 0 });
  assert.ok(Math.abs(vdot(r.aim, r.up)) < 1e-6, 'aiming straight along the old up still gives a usable up');
});

function fight(starter, dist = 80) {
  const G = newGame({ starter, seed: 5 });
  const gal = generateGalaxy(G.galaxySeed);
  const w = createWorld(7); w.sys = gal.systems[G.system]; w.brain = () => {};
  const P = createBody(liveGrid(G), { kind: 'ship', team: 'player' }); P.pos = { x: 5000, y: 0, z: 5000 };
  addBody(w, P); w.player = P;
  const e = spawnShip(w, vadd(P.pos, { x: 0, y: 0, z: dist }), w.sys, 12345, { small: true });
  return { w, P, e };
}

test('the ship rolls its top to the camera\'s up (the camera leads, so hits that spin the ship don\'t swing the view)', () => {
  const { w, P } = fight('mule');
  const want = vnorm({ x: 1, y: 1, z: 0 });   // camera rolled 45°
  for (let i = 0; i < 600; i++) { P.input = { thrust: { x: 0, y: 0, z: 0 }, aimDir: { x: 0, y: 0, z: 1 }, upDir: want, roll: 0 }; step(w); }
  assert.ok(deg(upOf(P), want) < 3, `ship's top follows the camera (${deg(upOf(P), want).toFixed(1)}° off)`);
  assert.ok(deg(forward(P), { x: 0, y: 0, z: 1 }) < 3, 'and its nose stays on the aim');
});

test('a gun on the nose aims dead ahead (no blind spot straight out of its face) and the Mule\'s lasers hit', () => {
  const { w, P, e } = fight('mule');
  const hp0 = e.stats.hp;
  for (let i = 0; i < 240; i++) {
    e.pos = vadd(P.pos, { x: 0, y: 0, z: 80 }); e.vel = { x: 0, y: 0, z: 0 };
    P.input = { thrust: { x: 0, y: 0, z: 0 }, aimDir: { x: 0, y: 0, z: 1 }, fire: true, aimPoint: { ...e.pos }, aimBody: e, roll: 0 };
    step(w); w.events.length = 0;
  }
  for (const t of P.turrets.filter(t => t.kind === 'mining')) {
    const fr = turretFrame(P, t); const err = deg(turretDir(fr, t.yaw, t.pitch), vnorm(vsub(e.pos, fr.mount)));
    assert.ok(err < 1, `nose mining laser on target (${err.toFixed(1)}° off)`);
    assert.ok(t.beam, 'and firing');
  }
  assert.ok(hp0 - e.stats.hp > 120, `the Mule hurts a ship 80 m ahead in 4 s (${Math.round(hp0 - e.stats.hp)})`);
});

test('holding Fire with nothing under the crosshair still shoots down the crosshair line', () => {
  const { w, P, e } = fight('mule', 2000);
  let fired = 0, beams = 0;
  for (let i = 0; i < 120; i++) {
    P.input = { thrust: { x: 0, y: 0, z: 0 }, aimDir: { x: 0, y: 0, z: 1 }, fire: true, aimPoint: vadd(P.pos, { x: 0, y: 0, z: 1200 }), aimBody: null, aimRay: { from: vadd(P.pos, { x: 0, y: 6, z: -14 }), dir: { x: 0, y: 0, z: 1 } }, roll: 0 };
    step(w);
    fired += w.events.filter(x => x.type === 'fire' && x.body === P).length; beams += w.beams.filter(b => b.owner === P.id).length; w.events.length = 0;
  }
  assert.ok(fired > 10, `the gatling fires toward the crosshair (${fired} shots)`);
  assert.ok(beams > 10, 'the mining lasers fire toward the crosshair');
  assert.ok(!e.dead);
});

test('holding Fire leads a moving ship under the crosshair', () => {
  const { w, P, e } = fight('mule', 100);
  const hp0 = e.stats.hp;
  for (let i = 0; i < 300; i++) {
    e.vel = { x: 25, y: 0, z: 0 }; if (e.pos.x - P.pos.x > 40) e.pos.x = P.pos.x - 40;
    P.input = { thrust: { x: 0, y: 0, z: 0 }, aimDir: vnorm(vsub(e.pos, P.pos)), fire: true, aimPoint: { ...e.pos }, aimBody: e, roll: 0 };
    step(w); w.events.length = 0;
  }
  assert.ok(hp0 - e.stats.hp > 100, `shells meet a ship crossing at 25 m/s (${Math.round(hp0 - e.stats.hp)} damage)`);
});

test('every starter ship: every gun engages an enemy 70 m dead ahead when you hold Fire on it', () => {
  for (const starter of ['wasp', 'mule', 'bulwark']) {
    const { w, P, e } = fight(starter, 70);
    const on = new Set();
    for (let i = 0; i < 180; i++) {
      e.pos = vadd(P.pos, { x: 0, y: 0, z: 70 }); e.vel = { x: 0, y: 0, z: 0 };
      P.input = { thrust: { x: 0, y: 0, z: 0 }, aimDir: { x: 0, y: 0, z: 1 }, fire: true, aimPoint: { ...e.pos }, aimBody: e, roll: 0 };
      step(w); w.events.length = 0;
      P.turrets.forEach((t, k) => { if (t.firing || t.beam) on.add(k); });
    }
    const idle = P.turrets.filter((t, k) => !on.has(k)).map(t => t.kind);
    assert.deepEqual(idle, [], `${starter}: guns that never fired: ${idle.join(', ')}`);
  }
});
