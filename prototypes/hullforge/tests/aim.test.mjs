// Aiming (owner report 2026-11-14): "the view flips around when aiming at enemies" and "the Mule can't shoot anything
// but makes machine gun noises". These pin the RULES: the camera's up stays square to the view and never jumps; the
// ship rolls to the camera; a gun on the nose hits what is dead ahead; holding Fire always shoots toward the crosshair.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRig, turnRig, rollRig, aimRigAt, rightOf, limitLead, leadOf, LEAD_MAX } from '../js/core/rig.js';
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

// Second report (owner 2026-11-15): "I randomly get turned around like 180 degrees", "an enemy passes me and the ship
// flips over all weird and I continue movement the other way", "weapons cannot engage far enough away".
const LEAD_DEG = LEAD_MAX * 180 / Math.PI;

test('a mouse glitch (one huge jump) can lead the nose by no more than LEAD_MAX, and the horizon doesn\'t twist', () => {
  const r = createRig(); const nose = { x: 0, y: 0, z: 1 };
  const was = leadOf(r, nose);
  turnRig(r, Math.PI * 0.95, 0);                       // a 171° jump in one event
  limitLead(r, nose, was);
  assert.ok(deg(r.aim, nose) <= LEAD_DEG + 0.01, `view stays within ${LEAD_DEG}° of the nose (${deg(r.aim, nose).toFixed(1)}°)`);
  assert.ok(deg(r.up, { x: 0, y: 1, z: 0 }) < 0.5, 'and the horizon is still level');
  // the ship's own turning or a hit that spins it never drags the view: a lead bigger than the cap is kept, not pulled
  aimRigAt(r, { x: 0, y: 0, z: -1 }); const big = leadOf(r, nose);
  limitLead(r, nose, big); assert.ok(Math.abs(leadOf(r, nose) - big) < 1e-6, 'an existing lead is never yanked back');
});

/** Fly the player with the "mouse" chasing `target()` every frame (big deltas, as a player flicks), view lead limited. */
function chaseWithMouse(w, P, target, frames, thrustZ = 0) {
  const r = createRig(forward(P), upOf(P)); let worstLead = 0, worstUp = 0;
  for (let i = 0; i < frames; i++) {
    const was = leadOf(r, forward(P));
    const want = vnorm(vsub(target(i), P.pos));
    // a flick toward the target: yaw/pitch in the view's own frame, up to 25° per frame
    const right = rightOf(r); const x = vdot(want, right), y = vdot(want, r.up), z = vdot(want, r.aim);
    const yaw = Math.atan2(-x, z), pitch = Math.atan2(y, Math.hypot(x, z));
    const c = a => Math.max(-0.44, Math.min(0.44, a));
    turnRig(r, c(yaw), c(pitch)); limitLead(r, forward(P), was);
    P.input = { thrust: { x: 0, y: 0, z: thrustZ }, aimDir: r.aim, upDir: r.up, roll: 0 };
    step(w); w.events.length = 0;
    worstLead = Math.max(worstLead, leadOf(r, forward(P)) * 180 / Math.PI);
    worstUp = Math.max(worstUp, deg(upOf(P), r.up));
  }
  return { r, worstLead, worstUp };
}

test('an enemy screams past: chasing it round with the mouse, the ship never flips over or trails the view', () => {
  for (const starter of ['wasp', 'mule', 'bulwark']) {
    const { w, P, e } = fight(starter, 60);
    e.think = null;
    // it passes 25 m over our left shoulder at 120 m/s and keeps going behind us
    const tgt = i => vadd(P.pos, { x: 25, y: 12, z: 60 - i * 2 });
    const { worstLead, worstUp } = chaseWithMouse(w, P, tgt, 360);
    assert.ok(worstLead <= LEAD_DEG + 2, `${starter}: the view leads the nose by ${worstLead.toFixed(1)}° at most`);
    assert.ok(worstUp < 50, `${starter}: the ship's top stays with the camera's up (worst ${worstUp.toFixed(1)}° — a flip is ~180°)`);
    assert.ok(deg(forward(P), vnorm(vsub(tgt(359), P.pos))) < LEAD_DEG + 5, `${starter}: and it ends up facing where it passed`);
  }
});

test('holding W while turning round, the ship flies where you look, not where the nose used to point', () => {
  const { w, P } = fight('wasp', 3000);
  for (let i = 0; i < 300; i++) { P.input = { thrust: { x: 0, y: 0, z: 1 }, aimDir: { x: 0, y: 0, z: 1 }, upDir: { x: 0, y: 1, z: 0 }, roll: 0 }; step(w); w.events.length = 0; }
  const behind = vadd(P.pos, { x: 0, y: 0, z: -5000 });
  const { r } = chaseWithMouse(w, P, () => behind, 900, 1);
  assert.ok(deg(vnorm(P.vel), r.aim) < 10, `flying toward the crosshair after the turn (${deg(vnorm(P.vel), r.aim).toFixed(1)}° off)`);
  // and the keys push along the view while the nose still lags it: strafe right = screen-right, W = into the screen
  const { w: w2, P: P2 } = fight('bulwark', 3000);
  const view = vnorm({ x: 0.5, y: 0, z: 1 }), up = { x: 0, y: 1, z: 0 };
  for (let i = 0; i < 12; i++) { P2.input = { thrust: { x: 0, y: 0, z: 1 }, aimDir: view, upDir: up, roll: 0 }; step(w2); w2.events.length = 0; }
  assert.ok(deg(vnorm(P2.vel), view) < 12, `W pushes toward the crosshair even before the nose arrives (${deg(vnorm(P2.vel), view).toFixed(1)}° off)`);
});

test('every starter reaches an enemy 300 m away: its guns fire on their own and do damage', () => {
  for (const starter of ['wasp', 'mule', 'bulwark']) {
    const { w, P, e } = fight(starter, 300); e.think = null;
    const gunRanges = P.turrets.filter(t => t.kind !== 'mining').map(t => t.s.range);
    assert.ok(Math.max(...gunRanges) >= 330, `${starter}: longest gun reaches ${Math.max(...gunRanges)} m`);
    const hpOf = b => { let s = 0; for (const c of b.grid.cells.values()) s += c.hp || 0; return s; };
    const hp0 = hpOf(e);
    for (let i = 0; i < 600; i++) {
      e.pos = vadd(P.pos, { x: 0, y: 0, z: 300 }); e.vel = { x: 0, y: 0, z: 0 };
      P.input = { thrust: { x: 0, y: 0, z: 0 }, aimDir: { x: 0, y: 0, z: 1 }, roll: 0 }; step(w); w.events.length = 0;
    }
    assert.ok(hp0 - hpOf(e) > 60, `${starter}: hurts a ship 300 m off in 10 s (${Math.round(hp0 - hpOf(e))})`);
  }
});

test('enemy pilots fight from range instead of brushing past: they hold at 120 m or more', async () => {
  const { think } = await import('../js/sim/ai.js');
  const { w, P, e } = fight('wasp', 900); w.brain = think;
  e.think = null; P.grace = 0;
  let close = 0, n = 0;
  for (let i = 0; i < 1800; i++) {
    P.input = { thrust: { x: 0, y: 0, z: 0 }, aimDir: forward(P), roll: 0 }; step(w); w.events.length = 0;
    if (P.dead || e.dead) break;
    if (i > 600) { n++; if (Math.hypot(e.pos.x - P.pos.x, e.pos.y - P.pos.y, e.pos.z - P.pos.z) < 80) close++; }
  }
  assert.ok(n === 0 || close / n < 0.15, `the enemy spends ${Math.round(close / Math.max(1, n) * 100)}% of the fight within 80 m`);
});

test('D slides the ship to the right of the screen, A to the left (they were swapped before 2026-11-15)', () => {
  for (const [x, sign] of [[1, 1], [-1, -1]]) {
    const { w, P } = fight('wasp', 3000);
    const r = createRig(forward(P), upOf(P));
    for (let i = 0; i < 60; i++) { P.input = { thrust: { x, y: 0, z: 0 }, aimDir: r.aim, upDir: r.up, roll: 0 }; step(w); w.events.length = 0; }
    const along = vdot(P.vel, rightOf(r));   // rightOf = the screen's right (the camera's +x)
    assert.ok(along * sign > 2, `${x > 0 ? 'D' : 'A'} moves ${x > 0 ? 'right' : 'left'} on screen (${along.toFixed(1)} m/s along screen-right)`);
  }
});
