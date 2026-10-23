// Knockabout sim: the owner's rules — knockdowns that get longer, eliminations (ring / spikes / fire / crush)
// with credit to whoever knocked or threw you, and hazards that knock you back and down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { quickMatch, F, place, run, drain, chase } from './sim-helpers.js';
import { TUNING } from '../js/sim/match.js';
import { cyclePhase } from '../js/sim/hazards.js';

const R = TUNING.rules;

test(`${R.punchesToDown} real punches inside ${R.dazeWindow}s knock you down, and each knockdown lasts longer`, () => {
  const r = quickMatch();
  const downs = [];
  for (let k = 0; k < 4; k++) {
    // set the two up in the middle (keeping pid 2's knockdown count), then jab until pid 2 goes down
    const n = F(r, 2).downs;
    place(r, 1, -1.1, 0, Math.PI / 2); place(r, 2, 0, 0, -Math.PI / 2);
    F(r, 2).downs = n;
    run(r, 20); drain(r);
    let got = null;
    for (let j = 0; j < 12 && !got; j++) {
      run(r, 4, { 1: Object.assign(chase(r, 1, 2, 1.0)(), { [j % 2 ? 'grabR' : 'grabL']: true }) });
      run(r, 14, { 1: chase(r, 1, 2, 1.0) });
      got = drain(r, 'down')[0];
    }
    assert.ok(got, `knockdown ${k + 1} happened`);
    downs.push(got.secs);
  }
  assert.equal(downs[0], R.downBase, 'first knockdown = downBase');
  for (let i = 1; i < downs.length; i++) assert.ok(downs[i] > downs[i - 1] || downs[i] === R.downMax, `knockdown ${i + 1} (${downs[i]}s) is longer than ${downs[i - 1]}s`);
});

test('knockdown length formula: downBase + downStep x earlier knockdowns, capped at downMax', () => {
  const m = quickMatch();
  const f = F(m, 2);
  const seen = [];
  for (let k = 0; k < 9; k++) { seen.push(f.downSecsNext()); f.downs++; }
  assert.equal(seen[0], R.downBase);
  assert.ok(Math.abs(seen[1] - (R.downBase + R.downStep)) < 1e-9);
  assert.equal(Math.max(...seen), R.downMax);
});

test('daze wears off: punches spread wider than the daze window do not knock down', () => {
  const m = quickMatch();
  const f = F(m, 2);
  for (let k = 0; k < R.punchesToDown; k++) { f.addDaze(1); run(m, Math.ceil((R.dazeWindow + 0.2) * 60)); }
  assert.equal(f.downs, 0);
  f.addDaze(1);
  assert.ok(f.snapshot().daze > 0 && f.snapshot().daze < 1, 'a fresh hit shows as partial daze');
});

test('a knocked-down fighter is limp: no control, balance off, then gets up with an "up" event', () => {
  const m = quickMatch();
  place(m, 2, 0, 0, 0);
  run(m, 10);
  F(m, 2).knockDown(1.0, true, 1);
  run(m, 40, { 2: { mx: 1, jump: true } });
  assert.ok(F(m, 2).torso.position.y < 0.8, 'lying down');
  assert.ok(Math.abs(F(m, 2).torso.position.x) < 0.6, 'did not walk while down');
  run(m, 100);
  assert.equal(drain(m, 'up').length, 1);
  assert.ok(F(m, 2).torso.position.y > 0.85, 'stood back up');
});

test('ring-out: thrown off the edge -> out "ring", credited to the thrower', () => {
  const m = quickMatch();
  place(m, 1, 3.4, 0, Math.PI / 2); place(m, 2, 4.35, 0, -Math.PI / 2);
  run(m, 15);
  F(m, 2).knockDown(5, true, 1);
  run(m, 30, { 1: { grabL: true, grabR: true } });
  run(m, 40, { 1: { grabL: true, grabR: true, raiseL: true, raiseR: true } });
  run(m, 10, { 1: { grabL: true, grabR: true, raiseL: true, raiseR: true, mx: 1 } });
  run(m, 1, { 1: { mx: 1 } });
  run(m, 150, { 1: { mx: -1 } });
  const outs = drain(m, 'out');
  const o = outs.find((e) => e.pid === 2);
  assert.ok(o, 'pid 2 went out');
  assert.equal(o.how, 'ring');
  assert.equal(o.by, 1);
  assert.equal(F(m, 2).alive, false);
  assert.ok(F(m, 1).alive, 'the thrower stayed in');
});

test('spike pit: falling in -> out "spikes" with credit to the last puncher', () => {
  const m = quickMatch({ arena: 'saw-pit' });
  place(m, 2, 0, 0, 0, 1.5); // right over the pit
  F(m, 2).credit(1);
  run(m, 120);
  const o = drain(m, 'out').find((e) => e.pid === 2);
  assert.ok(o); assert.equal(o.how, 'spikes'); assert.equal(o.by, 1);
});

test('fire pit: out "fire"; a flame jet only burns while it roars', () => {
  const m = quickMatch({ arena: 'furnace' });
  place(m, 2, 9.3, 0, 0, 1);
  run(m, 90);
  const o = drain(m, 'out').find((e) => e.pid === 2);
  assert.ok(o); assert.equal(o.how, 'fire'); assert.equal(o.by, null, 'nobody touched them: no credit');

  // jet: stand in a jet while it is calm (safe), then wait for it to roar
  const m2 = quickMatch({ arena: 'furnace' });
  const jet = m2.arena.hazards.list.find((h) => h.kind === 'fire');
  place(m2, 1, jet.def.p[0], jet.def.p[2], 0);
  let phaseWhenOut = null, sawWarn = false;
  for (let i = 0; i < 60 * 12 && F(m2, 1).alive; i++) {
    run(m2, 1, { 1: {} });
    // keep them pinned in the flame
    const f = F(m2, 1); f.torso.position.x = jet.def.p[0]; f.torso.position.z = jet.def.p[2];
    if (jet.phase === 1) sawWarn = true;
    if (!f.alive) phaseWhenOut = jet.phase;
  }
  assert.equal(F(m2, 1).out, 'fire');
  assert.equal(phaseWhenOut, 2, 'burned only in the active phase');
  assert.ok(sawWarn, 'the jet warned first');
});

test('crusher: standing under it when it slams -> out "crush"', () => {
  const m = quickMatch({ arena: 'crusher-yard' });
  place(m, 1, 0, 0, 0);
  let warned = false;
  const cr = m.arena.hazards.list.find((h) => h.kind === 'crusher');
  for (let i = 0; i < 60 * 12 && F(m, 1).alive; i++) {
    run(m, 1, { 1: {} });
    const f = F(m, 1); f.torso.position.x = 0; f.torso.position.z = 0;
    if (cr.phase === 1) warned = true;
  }
  assert.equal(F(m, 1).out, 'crush');
  assert.ok(warned, 'it shook first');
});

test('blades / pistons / sweepers knock you back and down (not out)', () => {
  for (const [arena, kind] of [['saw-pit', 'blade'], ['crusher-yard', 'piston'], ['spinner-dome', 'sweeper']]) {
    const m = quickMatch({ arena });
    const h = m.arena.hazards.list.find((x) => x.kind === kind);
    let pos;
    if (kind === 'blade') pos = [h.def.track[0][0], (h.def.track[0][1] + h.def.track[1][1]) / 2];
    else if (kind === 'piston') pos = [h.def.p[0] + h.def.dir[0] * (h.def.reach * 0.8 + 0.6), h.def.p[2]];
    else pos = [3.5, 0];
    place(m, 1, pos[0], pos[1], 0);
    F(m, 2).removeFromWorld(); F(m, 2).alive = false; // keep the other fighter out of it
    let hit = null;
    for (let i = 0; i < 60 * 20 && !hit; i++) {
      run(m, 1, { 1: {} });
      const f = F(m, 1);
      if (f.down <= 0 && f.alive) { const d = f.torso.position; if (Math.hypot(d.x - pos[0], d.z - pos[1]) > 3) place(m, 1, pos[0], pos[1], 0); }
      hit = drain(m).find((e) => e.e === 'hazard' && e.kind === kind && e.pid === 1);
    }
    assert.ok(hit, `${kind} bit`);
    assert.equal(hit.pid, 1);
    assert.ok(F(m, 1).down > 0 || !F(m, 1).alive, `${kind} knocked down`);
  }
});

test('every hazard runs calm -> warning -> active, so it always warns before it bites', () => {
  const cy = { period: 10, warn: 1.5, active: 3, offset: 2 };
  const seq = [];
  for (let t = 0; t < 20; t += 0.05) { const p = cyclePhase(cy, t).phase; if (seq[seq.length - 1] !== p) seq.push(p); }
  for (let i = 0; i < seq.length - 1; i++) {
    if (seq[i + 1] === 2) assert.equal(seq[i], 1, 'active is always preceded by warning');
  }
  // and every round starts calm
  for (const arena of ['saw-pit', 'spike-floor', 'furnace', 'crusher-yard', 'spinner-dome', 'sky-lift']) {
    const m = quickMatch({ arena });
    for (const h of m.arena.hazards.list) assert.equal(h.phase, 0, `${arena}/${h.id} starts calm`);
    for (const s of m.snapshot().hazards) assert.equal(s.s[0], 0);
  }
});

test('belts carry you toward the pit; walking against them holds you', () => {
  const m = quickMatch({ arena: 'furnace' });
  place(m, 1, -2, -2.6, 0);
  run(m, 120, { 1: {} });
  assert.ok(F(m, 1).torso.position.x > -0.5, `carried (${F(m, 1).torso.position.x.toFixed(2)})`);
  place(m, 1, -2, -2.6, 0);
  run(m, 120, { 1: { mx: -0.35 } });
  assert.ok(F(m, 1).torso.position.x < -1.5, 'walking against the belt holds position');
});

test('lifts carry whoever stands on them', () => {
  const m = quickMatch({ arena: 'sky-lift' });
  const lift = m.arena.hazards.list.find((h) => h.id === 'lift-n');
  place(m, 1, lift.body.position.x, lift.body.position.z, 0, 0.3);
  const x0 = F(m, 1).torso.position.x;
  run(m, 60 * 6, { 1: {} });
  const dx = F(m, 1).torso.position.x - x0;
  assert.ok(F(m, 1).alive, 'still alive');
  assert.ok(Math.abs(dx) > 3, `rode the lift ${dx.toFixed(2)} m`);
});
