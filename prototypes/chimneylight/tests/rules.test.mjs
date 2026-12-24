// Chimneylight rules: node --test prototypes/chimneylight/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../shared/tune.js';
import { buildVillage, surfaceAt, clockText, COLOURS, obstacleHalf } from '../js/rules/village.js';
import { createRun, step, predict, resultOf, STEP, stepGift } from '../js/rules/sim.js';
import { createBot } from '../js/rules/bot.js';

const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const book = read('../data/levels.json'), spec = read('../data/tuning.json');
const tuning = (over = {}) => Object.assign(makeTuning(spec), over);
const fly = (plan, T, pilot) => { const run = createRun(plan, T); let n = 0; while (!run.done && n++ < 60 * 400) step(run, pilot(run, T), T); return run; };
const idle = () => ({ move: 0, dy: 0, drop: null });

test('every village builds the same from its seed, in order, with room to fly', () => {
  for (const v of book.villages) {
    const a = buildVillage(v), b = buildVillage(v);
    assert.deepEqual(a, b, v.id);
    assert.equal(a.houses, v.houses);
    const secs = a.length / v.speed;
    assert.ok(secs >= 45 && secs <= 100, `${v.id} takes ${Math.round(secs)} s`);
    for (let i = 1; i < a.buildings.length; i++) assert.ok(a.buildings[i].x > a.buildings[i - 1].x + a.buildings[i - 1].w + 8, `${v.id}: buildings overlap`);
    for (const b2 of a.buildings) { assert.ok(b2.chim.top > b2.wallH + b2.roofH, 'a chimney stands above its roof'); assert.ok(b2.chim.top < 100); }
    for (const o of a.obstacles) assert.ok(o.h <= 130, 'room to fly over');
    for (const bell of a.bells) assert.ok(bell.h > surfaceAt(a, bell.x) + 8, `${v.id}: a bell inside a roof`);
    const wants = a.buildings.filter(x => x.want).map(x => x.want);
    for (const w of wants) assert.ok(v.lesson ? COLOURS.includes(w) : v.colours.includes(w));
  }
});

test('the first village is the lesson: no hazards, and only its last houses ask for a colour', () => {
  const p = buildVillage(book.villages[0]);
  assert.equal(p.obstacles.length + p.owls.length + p.gusts.length, 0);
  const houses = p.buildings.filter(b => b.kind === 'house');
  assert.ok(houses.slice(0, -3).every(b => !b.want));
  assert.deepEqual(houses.slice(-3).map(b => b.want), COLOURS);
});

test('a gift dropped when the aim line ends in a chimney goes down that chimney', () => {
  const T = tuning(), plan = buildVillage(book.villages[1]), run = createRun(plan, T);
  let hit = null, n = 0;
  while (!hit && n++ < 6000) { step(run, idle(), T); const p = predict(run, T); if (p.hit?.type === 'chimney' && Math.abs(p.hit.dx) < 1 && plan.buildings[p.hit.i].kind === 'house') hit = p.hit; }
  assert.ok(hit, 'the aim line found a chimney');
  const b = plan.buildings[hit.i];
  step(run, { move: 0, dy: 0, drop: b.want || 'red' }, T);
  assert.equal(run.events[0].type, 'drop');
  let got = null;
  for (let k = 0; k < 300 && !got; k++) { step(run, idle(), T); got = run.events.find(e => e.type === 'deliver'); }
  assert.ok(got, 'delivered'); assert.equal(got.i, hit.i); assert.equal(got.perfect, true);
  assert.equal(run.delivered[hit.i], 'right'); assert.equal(run.combo, 1);
  assert.equal(run.score, T.pointsGift + T.pointsPerfect);
});

test('wrong colour is a mix-up, a second gift is spare, a gift in the snow ends the streak', () => {
  const T = tuning(), plan = buildVillage(book.villages[2]);
  const i = plan.buildings.findIndex(b => b.want), b = plan.buildings[i], wrong = COLOURS.find(c => c !== b.want);
  const run = createRun(plan, T); run.combo = 3;
  const into = colour => { run.gifts.push({ x: b.chim.x, h: b.chim.top + 2, vx: 0, vh: -20, colour }); for (let k = 0; k < 30; k++) { step(run, idle(), T); const e = run.events.find(x => ['deliver', 'mixup', 'extra', 'miss'].includes(x.type)); if (e) return e; } };
  const e1 = into(wrong); assert.equal(e1.type, 'mixup'); assert.equal(run.combo, 0); assert.equal(run.score, T.pointsMixup); assert.equal(run.delivered[i], 'mixup');
  const e2 = into(b.want); assert.equal(e2.type, 'extra'); assert.equal(run.score, T.pointsMixup);
  run.combo = 2; run.gifts.push({ x: 60, h: 0.2, vx: 0, vh: -20, colour: 'red' }); step(run, idle(), T); step(run, idle(), T);
  assert.equal(run.misses, 1); assert.equal(run.combo, 0);
});

test('the streak multiplies points up to the cap (and the cap is read from tuning)', () => {
  const T = tuning({ comboMax: 3, perfect: 0 }), plan = buildVillage(book.villages[0]), run = createRun(plan, T);
  const got = [];
  plan.buildings.slice(0, 5).forEach(b => { run.gifts.push({ x: b.chim.x + 1, h: b.chim.top + 1, vx: 0, vh: -30, colour: 'red' }); step(run, idle(), T); step(run, idle(), T); });
  // (events are cleared each step: read the score instead)
  assert.equal(run.right, 5);
  assert.equal(run.score, T.pointsGift * (1 + 2 + 3 + 3 + 3));
  assert.equal(run.bestCombo, 5); got.push(1);
});

test('flying into a roof or a pine is a bump: streak gone, bells lost, then a safe moment', () => {
  const T = tuning(), plan = buildVillage(book.villages[1]), run = createRun(plan, T);
  run.bells = 5; run.combo = 4; run.sleigh.th = T.minH; run.sleigh.h = T.minH;
  let bumped = null, n = 0;
  while (!bumped && n++ < 4000) { step(run, { move: -1, dy: 0, drop: null }, T); bumped = run.events.find(e => e.type === 'bump'); }
  assert.ok(bumped, 'a low sleigh hits something');
  assert.equal(run.combo, 0); assert.equal(run.bells, 5 - T.bellsLost); assert.ok(run.sleigh.safe > 0);
  const before = run.bumps; for (let k = 0; k < 30; k++) step(run, { move: -1, dy: 0, drop: null }, T);
  assert.equal(run.bumps, before, 'no second bump while safe');
  const o = plan.obstacles[0]; assert.ok(obstacleHalf(o, 0) > obstacleHalf(o, o.h * 0.9));
});

test('owls, smoke and gusts each do their own thing', () => {
  const T = tuning();
  { // an owl in the way bumps
    const plan = buildVillage(book.villages[2]), run = createRun(plan, T); let e = null, n = 0;
    const o = plan.owls[0];
    while (!e && n++ < 60 * 120) { const live = run.owls[0]; step(run, { move: 0, dy: live.awake ? (live.h - run.sleigh.th) : 0, drop: null }, T); e = run.events.find(x => x.type === 'bump' && x.what === 'owl'); if (run.sleigh.x > o.x + 60) break; }
    assert.ok(e, 'the owl was met');
  }
  { // a smoke puff tosses the sleigh up without ending the streak
    const plan = buildVillage(book.villages[3]), run = createRun(plan, T), b = plan.buildings.find(x => x.smoke);
    run.sleigh.x = b.chim.x - 4; run.sleigh.h = run.sleigh.th = b.chim.top + 30; run.combo = 2;
    run.puffs.push({ x: b.chim.x, h: b.chim.top + 30, age: 0.5, hit: false });
    step(run, idle(), T); assert.ok(run.events.find(e => e.type === 'knock')); assert.equal(run.combo, 2);
    const h0 = run.sleigh.h; for (let k = 0; k < 12; k++) step(run, idle(), T); assert.ok(run.sleigh.h > h0 + 2, 'tossed up');
  }
  { // a gust blows a falling gift back
    const plan = buildVillage(book.villages[4]), z = plan.gusts[0];
    const a = { x: z.x + 10, h: 400, vx: 20, vh: 0 }, b = { x: z.x - 3000, h: 400, vx: 20, vh: 0 };
    for (let k = 0; k < 40; k++) { stepGift(plan, a, STEP, T); stepGift({ ...plan, gusts: [] }, b, STEP, T); }
    assert.ok(a.vx < b.vx - 5);
  }
});

test('the pilot earns three stars in every village; doing nothing earns none; a village ends', () => {
  const T = tuning();
  for (const v of book.villages) {
    const plan = buildVillage(v), run = fly(plan, T, createBot()), res = resultOf(run, book.stars);
    assert.ok(run.done, `${v.id} ends`);
    assert.equal(res.stars, 3, `${v.id}: the pilot lit ${res.lit} of ${res.houses} (bumps ${res.bumps}, misses ${res.misses})`);
    assert.ok(res.bumps <= 3, `${v.id}: ${res.bumps} bumps`);
    const lazy = resultOf(fly(plan, T, idle), book.stars);
    assert.equal(lazy.stars, 0); assert.equal(lazy.lit, 0);
  }
});

test('stars follow the share of happy houses, a mix-up counts half', () => {
  const plan = buildVillage(book.villages[1]), T = tuning(), run = createRun(plan, T);
  run.right = 9; assert.equal(resultOf(run, book.stars).stars, 1);                // 9 of 18
  run.mixups = 9; assert.equal(resultOf(run, book.stars).stars, 2);               // 13.5 of 18
  run.right = 17; run.mixups = 0; assert.equal(resultOf(run, book.stars).stars, 3);
  run.right = 8; assert.equal(resultOf(run, book.stars).stars, 0);
});

test('the clock runs from six to midnight', () => {
  assert.equal(clockText([18, 19], 0), '6:00'); assert.equal(clockText([18, 19], 0.5), '6:30');
  assert.equal(clockText([23, 24], 1), '12:00'); assert.equal(clockText([23, 24], 0.99), '11:59');
  const ends = book.villages.map(v => v.clock); for (let i = 1; i < ends.length; i++) assert.equal(ends[i][0], ends[i - 1][1]);
  assert.equal(ends.at(-1)[1], 24);
});
