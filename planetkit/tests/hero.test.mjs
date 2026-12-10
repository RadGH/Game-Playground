// Planet Kit — the hero's clip choice (js/hero.js heroStep): idle ↔ walk ↔ run by ground speed with no flicker, the
// walk and run played at the ground speed (no foot slide), jump / fall / land, wading and swimming, leaning into turns.
//   node --test planetkit/tests/hero.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { heroStep, heroState, GAIT, CLIP_TIME } from '../js/hero.js';

const DT = 1 / 60;
function run(st, inp, seconds) { let d; for (let i = 0; i < Math.round(seconds / DT); i++) d = heroStep(st, inp, DT); return d; }
const ground = o => ({ speed: 0, moving: true, run: false, air: false, vy: 0, swim: 0, turn: 0, grounded: true, ...o });

test('standing, walking and running follow the ground speed', () => {
  const st = heroState();
  assert.equal(run(st, ground({ speed: 0, moving: false }), 0.5).motion, 'idle');
  let d = run(st, ground({ speed: 1.4 }), 0.5);
  assert.equal(d.motion, 'walk'); assert.equal(d.clip, 'walk');
  assert.ok(Math.abs(d.rate - 1.4 / GAIT.walkSpeed) < 1e-9, 'walk plays at speed / walkSpeed');
  d = run(st, ground({ speed: 5 }), 0.5);
  assert.equal(d.motion, 'run'); assert.ok(Math.abs(d.rate - 5 / GAIT.runSpeed) < 1e-9);
  // the run button runs from runAsk; without it a brisk walk stays a walk until walkMax × walkSpeed
  assert.equal(run(heroState(), ground({ speed: 2.0 }), 0.2).motion, 'walk');
  assert.equal(run(heroState(), ground({ speed: 2.0, run: true }), 0.2).motion, 'run');
  assert.equal(run(heroState(), ground({ speed: GAIT.walkMax * GAIT.walkSpeed + 0.1 }), 0.2).motion, 'run');
  // moving: false stands even with a little speed left
  assert.equal(run(st, ground({ speed: 1, moving: false }), 0.2).motion, 'idle');
});

test('no flicker round the thresholds', () => {
  const st = heroState();
  run(st, ground({ speed: 0.3 }), 0.3);
  assert.equal(st.motion, 'idle', 'below the start speed: still standing');
  run(st, ground({ speed: 0.4 }), 0.1);
  assert.equal(st.motion, 'walk');
  run(st, ground({ speed: 0.3 }), 0.3);
  assert.equal(st.motion, 'walk', 'between still and start: keeps walking');
  const fast = GAIT.walkMax * GAIT.walkSpeed;
  run(st, ground({ speed: fast + 0.05 }), 0.1); assert.equal(st.motion, 'run');
  run(st, ground({ speed: fast - 0.05 }), 0.3); assert.equal(st.motion, 'run', 'just under: keeps running');
  run(st, ground({ speed: fast * 0.85 }), 0.1); assert.equal(st.motion, 'walk');
  let changes = 0; for (let i = 0; i < 120; i++) if (heroStep(st, ground({ speed: fast * (i % 2 ? 0.97 : 1.02) }), DT).changed) changes++;
  assert.ok(changes <= 1, 'speed jitter round the run line switches at most once');
});

test('a jump: push-off skipped, air, landing, back to the gait', () => {
  const st = heroState();
  run(st, ground({ speed: 0, moving: false }), 0.3);
  let d = heroStep(st, ground({ air: true, vy: 5, grounded: false, moving: false }), DT);
  assert.equal(d.motion, 'jump'); assert.ok(d.changed); assert.equal(d.seek, CLIP_TIME.jumpFrom); assert.equal(d.clip, 'Jump_Start');
  d = run(st, ground({ air: true, vy: 0, grounded: false, moving: false }), 0.8);
  assert.equal(d.motion, 'air'); assert.equal(d.clip, 'Jump_Loop');
  d = heroStep(st, ground({ moving: false }), DT);
  assert.equal(d.motion, 'land'); assert.equal(d.seek, CLIP_TIME.landFrom);
  d = run(st, ground({ moving: false }), CLIP_TIME.landHold - 0.05);
  assert.equal(d.motion, 'land');
  d = run(st, ground({ moving: false }), 0.2);
  assert.equal(d.motion, 'idle');
  // landing on the move hands back to the run sooner
  run(st, ground({ speed: 5, run: true }), 0.5);
  heroStep(st, ground({ speed: 5, air: true, vy: 5, grounded: false }), DT);
  run(st, ground({ speed: 5, air: true, vy: -2, grounded: false }), 0.9);
  heroStep(st, ground({ speed: 5, run: true }), DT);
  assert.equal(st.motion, 'land');
  assert.equal(run(st, ground({ speed: 5, run: true }), CLIP_TIME.landHoldMoving + 0.05).motion, 'run');
});

test('steps and bumps stay on the walk; a real fall shows', () => {
  const st = heroState();
  run(st, ground({ speed: 1.4 }), 0.3);
  run(st, ground({ speed: 1.4, air: true, vy: -0.5, grounded: false }), 0.1);
  assert.equal(st.motion, 'walk', 'a short drop keeps walking');
  assert.equal(heroStep(st, ground({ speed: 1.4 }), DT).motion, 'walk', 'and no landing after it');
  run(st, ground({ speed: 1.4, air: true, vy: -1, grounded: false }), 0.4);
  assert.equal(st.motion, 'fall');
});

test('wading slows to a walk with arms out; deep water swims', () => {
  const st = heroState();
  let d = run(st, ground({ speed: 5, run: true, swim: 0.6 }), 1);
  assert.equal(d.motion, 'wade', 'no running in deep wading water'); assert.equal(d.clip, 'walk');
  assert.ok(d.wade > 0.8, 'arms out');
  d = run(st, ground({ speed: 1.1, swim: 1 }), 0.5);
  assert.equal(d.motion, 'swim'); assert.equal(d.clip, 'Swim_Fwd_Loop'); assert.ok(Math.abs(d.rate - 1.1 / GAIT.swimSpeed) < 1e-9);
  d = run(st, ground({ speed: 0, moving: false, swim: 1 }), 0.5);
  assert.equal(d.motion, 'tread'); assert.equal(d.clip, 'Swim_Idle_Loop');
  d = run(st, ground({ speed: 1.1, swim: 1, air: true, vy: 5, grounded: false }), 0.5);
  assert.equal(d.motion, 'swim', 'no jumping out of the swim');
  d = run(st, ground({ speed: 1.0, swim: 0.1 }), 1.5);
  assert.equal(d.motion, 'walk'); assert.ok(d.wade < 0.05, 'arms back down on dry-ish ground');
});

test('leans into turns, eased, and the same inputs give the same frames', () => {
  const st = heroState();
  const d = run(st, ground({ speed: 5, run: true, turn: 1.5 }), 1);
  assert.ok(d.lean > 0.06 && d.lean <= 5 * Math.PI / 180 + 1e-9, 'a left turn leans left (toward +x), capped at 5°');
  assert.ok(run(heroState(), ground({ speed: 5, run: true, turn: -1.5 }), 1).lean < -0.06);
  assert.ok(Math.abs(run(st, ground({ speed: 5, run: true, turn: 0 }), 1).lean) < 0.01, 'straightens up');
  const a = heroState(), b = heroState();
  const seq = [ground({ speed: 1 }), ground({ speed: 3, turn: 0.4 }), ground({ air: true, vy: 4, grounded: false }), ground({ speed: 2, swim: 0.4 })];
  for (let i = 0; i < 400; i++) assert.deepEqual(heroStep(a, seq[(i >> 5) % 4], DT), heroStep(b, seq[(i >> 5) % 4], DT));
});
