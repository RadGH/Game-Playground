// Knockabout sim: the puppet itself — standing, walking, jumping, ducking, punching, grabbing, lifting, throwing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { quickMatch, F, place, run, drain, chase } from './sim-helpers.js';

test('a fighter stands up on its own and stays upright (wobbling, not falling)', () => {
  const m = quickMatch();
  place(m, 1, 0, 0, 0);
  let minY = Infinity, maxY = -Infinity, minUp = 1;
  for (let i = 0; i < 180; i++) {
    run(m, 1);
    const t = F(m, 1).torso;
    minY = Math.min(minY, t.position.y); maxY = Math.max(maxY, t.position.y);
    const q = t.quaternion; const upY = 1 - 2 * (q.x * q.x + q.z * q.z);
    minUp = Math.min(minUp, upY);
  }
  assert.ok(minY > 0.8 && maxY < 1.15, `torso height stays near standing height (${minY.toFixed(2)}..${maxY.toFixed(2)})`);
  assert.ok(minUp > 0.95, 'torso stays upright');
  assert.equal(F(m, 1).grounded, true);
});

test('a fighter walks where the stick points and turns to face it', () => {
  const m = quickMatch();
  place(m, 1, -3, 0, 0);
  run(m, 60, { 1: { mx: 1, mz: 0 } });
  const p = F(m, 1).torso.position;
  assert.ok(p.x > -0.5, `walked ~3+ m in a second (x=${p.x.toFixed(2)})`);
  assert.ok(Math.abs(p.z) < 0.3, 'walked straight');
  assert.ok(Math.abs(F(m, 1).yaw() - Math.PI / 2) < 0.25, 'faces +x');
  // -z is "away from the camera"
  place(m, 1, 0, 2, 0);
  run(m, 45, { 1: { mx: 0, mz: -1 } });
  assert.ok(F(m, 1).torso.position.z < 0.5, 'mz -1 walks toward -z');
});

test('jump only works from the ground and goes clearly up', () => {
  const m = quickMatch();
  place(m, 1, 0, 0, 0);
  run(m, 20);
  let peak = 0;
  for (let i = 0; i < 50; i++) { run(m, 1, { 1: { jump: i < 3 } }); peak = Math.max(peak, F(m, 1).torso.position.y); }
  assert.ok(peak > 1.95, `jumped (peak torso y ${peak.toFixed(2)})`);
  assert.equal(drain(m, 'jump').length, 1, 'one jump event');
  // holding jump in the air does not jump again
  place(m, 1, 0, 0, 0); run(m, 20); drain(m);
  run(m, 60, { 1: { jump: true } });
  assert.equal(drain(m, 'jump').length, 1, 'held jump = one jump');
});

test('duck lowers the body', () => {
  const m = quickMatch();
  place(m, 1, 0, 0, 0);
  run(m, 40, { 1: { duck: true } });
  assert.ok(F(m, 1).torso.position.y < 0.75, 'ducked');
  run(m, 40);
  assert.ok(F(m, 1).torso.position.y > 0.88, 'stands back up');
});

test('TAP grab = punch (lands, no grab); HOLD grab = grab (no punch)', () => {
  const m = quickMatch();
  place(m, 1, 0, 0, Math.PI / 2); place(m, 2, 1.05, 0, -Math.PI / 2);
  run(m, 20); drain(m);
  run(m, 5, { 1: { grabR: true } }); // a 83 ms tap
  run(m, 20);
  const ev = drain(m);
  const punches = ev.filter((e) => e.e === 'punch');
  assert.equal(punches.length, 1, 'one punch');
  assert.equal(punches[0].hit, 2, 'it lands on pid 2');
  assert.equal(ev.filter((e) => e.e === 'grab').length, 0, 'no grab from a tap');
  assert.ok(F(m, 2).snapshot().daze > 0, 'target is dazed');

  place(m, 1, 0, 0, Math.PI / 2); place(m, 2, 0.95, 0, -Math.PI / 2);
  run(m, 20); drain(m);
  run(m, 40, { 1: { grabL: true } });
  const ev2 = drain(m);
  assert.ok(ev2.some((e) => e.e === 'grab' && e.ref === 'f:2' && e.hand === 0), 'left hand grabbed pid 2');
  assert.equal(ev2.filter((e) => e.e === 'punch').length, 0, 'holding does not punch');
  run(m, 1, {}); // let go
  const ev3 = drain(m);
  assert.ok(ev3.some((e) => e.e === 'release' && e.hand === 0), 'release event');
  assert.equal(ev3.filter((e) => e.e === 'punch').length, 0, 'releasing a long hold is not a punch');
});

test('a punch that misses still reports (hit: null)', () => {
  const m = quickMatch();
  place(m, 1, 0, 0, 0); place(m, 2, 4, 0, 0);
  run(m, 10); drain(m);
  run(m, 4, { 1: { grabL: true } }); run(m, 20);
  const p = drain(m, 'punch');
  assert.equal(p.length, 1); assert.equal(p[0].hit, null);
});

test('a grab holds the target (dragging them) and lets go on release', () => {
  const m = quickMatch();
  place(m, 1, 0, 0, Math.PI / 2); place(m, 2, 0.95, 0, -Math.PI / 2);
  run(m, 15);
  F(m, 2).knockDown(4, true, 1);
  run(m, 40, { 1: { grabL: true, grabR: true } });
  assert.deepEqual(F(m, 1).snapshot().grip, ['f:2', 'f:2'], 'both hands hold pid 2');
  const before = F(m, 2).torso.position.x;
  run(m, 50, { 1: { grabL: true, grabR: true, mx: -1 } });  // walk backwards dragging
  const after = F(m, 2).torso.position.x;
  assert.ok(before - after > 1.0, `target dragged ${(before - after).toFixed(2)} m`);
  assert.equal(F(m, 2).snapshot().held, 1, 'target knows it is held');
  run(m, 2, { 1: {} });
  assert.deepEqual(F(m, 1).snapshot().grip, [null, null], 'released');
  assert.equal(F(m, 2).gripsOnMe, 0);
});

test('a standing fighter struggles free by mashing the grab buttons', () => {
  const m = quickMatch();
  place(m, 1, 0, 0, Math.PI / 2); place(m, 2, 0.95, 0, -Math.PI / 2);
  run(m, 15);
  run(m, 30, { 1: { grabL: true } });
  assert.equal(F(m, 1).snapshot().grip[0], 'f:2');
  run(m, 40, { 1: { grabL: true }, 2: (i) => ({ grabL: i % 6 < 2 }) });
  assert.equal(F(m, 1).snapshot().grip[0], null, 'grip broken by struggling');
});

test('lift (both arms raised while holding) puts the target in the air; letting go while moving throws them', () => {
  const m = quickMatch();
  place(m, 1, -2, 0, Math.PI / 2); place(m, 2, -1.05, 0, -Math.PI / 2);
  run(m, 15);
  F(m, 2).knockDown(5, true, 1);
  run(m, 30, { 1: { grabL: true, grabR: true } });
  run(m, 45, { 1: { grabL: true, grabR: true, raiseL: true, raiseR: true } });
  const lifted = F(m, 2).torso.position.y;
  assert.ok(lifted > 1.25, `target lifted (torso y ${lifted.toFixed(2)})`);
  assert.equal(F(m, 1).snapshot().raise[0] > 0.9, true, 'arms reported raised');
  run(m, 20, { 1: { grabL: true, grabR: true, raiseL: true, raiseR: true, mx: 1 } });
  const x0 = F(m, 2).torso.position.x;
  drain(m);
  run(m, 1, { 1: { raiseL: true, raiseR: true, mx: 1 } });
  const ev = drain(m);
  assert.ok(ev.some((e) => e.e === 'throw' && e.pid === 1 && e.who === 2), 'throw event');
  run(m, 40);
  const x1 = F(m, 2).torso.position.x;
  assert.ok(x1 - x0 > 2, `thrown ${(x1 - x0).toFixed(2)} m`);
  assert.equal(F(m, 2).creditPid(), 1, 'the thrower has the credit');
});

test('raise buttons lift the arms (snapshot raise 0..1)', () => {
  const m = quickMatch();
  place(m, 1, 0, 0, 0);
  run(m, 30, { 1: { raiseL: true } });
  const s = F(m, 1).snapshot();
  assert.ok(s.raise[0] > 0.9 && s.raise[1] < 0.1);
  assert.ok(s.hands[0][1] > F(m, 1).torso.position.y + 0.5, 'left hand is up high');
});

test('hanging: a fighter can grab a ledge and hang off the edge', () => {
  const m = quickMatch({ arena: 'sky-lift' });
  // stand on the west rooftop's east rim, facing the gap, holding grab toward the ledge bar
  place(m, 1, -6.4, 0, Math.PI / 2);
  run(m, 10);
  // walk off the edge while holding both grabs; the hands catch the rim bar
  run(m, 80, { 1: (i) => ({ grabL: true, grabR: true, mx: i < 25 ? 1 : 0 }) });
  const f = F(m, 1);
  const grips = f.snapshot().grip;
  assert.ok(grips.includes('w'), `holding the ledge (grips ${JSON.stringify(grips)})`);
  run(m, 120, { 1: { grabL: true, grabR: true } });
  assert.equal(f.alive, true, 'still hanging after 2 s');
  assert.ok(f.torso.position.y < 0.6, 'hanging below the rim');
  run(m, 200, { 1: {} });
  assert.equal(f.alive, false, 'let go -> falls out');
  assert.equal(f.out, 'ring');
});

test('falling past a rim with grab held catches it; jump while hanging climbs back up', () => {
  const m = quickMatch({ arena: 'sky-lift' });
  place(m, 1, -5.55, 0.5, -Math.PI / 2, -1.6); // just off the west rooftop's rim, a little below it
  run(m, 40, { 1: { grabL: true, grabR: true } });
  const f = F(m, 1);
  assert.ok(f.hanging(), 'caught the rim');
  run(m, 90, { 1: { grabL: true, grabR: true } });
  assert.ok(f.alive && f.hanging(), 'still hanging 1.5 s later');
  drain(m);
  run(m, 1, { 1: { grabL: true, grabR: true, jump: true, mx: -1 } });
  run(m, 60, { 1: { mx: -1 } });
  assert.ok(drain(m).some((e) => e.e === 'climb'), 'climb event');
  assert.ok(f.alive && f.grounded && f.torso.position.x < -6.2, `back on the roof (x ${f.torso.position.x.toFixed(2)})`);
});
