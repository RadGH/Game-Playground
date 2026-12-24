// Chimneylight — one flight over one village. Pure: no DOM, no clock, no random numbers (the plan carries them), so
// the node tests and the bot fly whole villages in memory. The page steps it 60 times a second (STEP).
//
//   const run = createRun(plan, tuning);
//   step(run, { move, dy, drop }, tuning);      move -1..1 (keys / stick, + = up), dy = pixels to climb this step
//                                                (touch drag), drop = null | 'red' | 'green' | 'gold'
//   run.events                                   what happened in this step (the page turns these into sparkle and sound)
import { surfaceAt, obstacleHalf } from './village.js';

export const STEP = 1 / 60;
export const DROP_BACK = 10;         // a gift leaves from the sleigh's seat, behind the middle of the team (the sleigh + its reindeer are drawn 44 px long round sleigh.x)
export const HALF = 18;              // half the team's length: what can bump into things
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createRun(plan, T) {
  return {
    plan, t: 0, done: false,
    sleigh: { x: 0, h: 96, th: 96, off: 0, offV: 0, ph: 96, safe: 0, cool: 0, wobble: 0 },
    gifts: [], puffs: [], events: [],
    delivered: plan.buildings.map(() => null),            // per building: null | 'right' | 'mixup'
    bellsLeft: plan.bells.map(() => true),
    owls: plan.owls.map(o => ({ x: o.x, h: o.h, awake: false, t: 0, hit: false })),
    smokeAt: plan.buildings.map(b => (b.smoke ? b.smoke.phase : Infinity)),
    score: 0, combo: 0, bestCombo: 0, right: 0, mixups: 0, perfects: 0, misses: 0, bumps: 0, bells: 0, dropped: 0,
  };
}

export const speedOf = (run, T) => run.plan.speed * (T.speedScale ?? 1);
export const multiplier = (run, T) => Math.max(1, Math.min(T.comboMax, run.combo));

/** One step of a falling gift. Returns null (still falling), { type: 'chimney', i, dx } or { type: 'land' }. */
export function stepGift(plan, g, dt, T) {
  const ph = g.h;
  for (const z of plan.gusts) if (g.x >= z.x && g.x <= z.x + z.w) { g.vx -= T.gustBlow * dt; break; }
  g.vx -= g.vx * T.giftDrag * dt;
  g.vh -= T.gravity * dt;
  g.x += g.vx * dt; g.h += g.vh * dt;
  for (let i = 0; i < plan.buildings.length; i++) {
    const b = plan.buildings[i];
    if (b.x - 4 > g.x) break;
    if (g.x > b.x + b.w + 4) continue;
    const dx = g.x - b.chim.x;
    if (Math.abs(dx) <= b.chim.w / 2 + T.forgive - 2 && ph >= b.chim.top && g.h < b.chim.top) return { type: 'chimney', i, dx };
  }
  const top = surfaceAt(plan, g.x);
  if (g.h <= top) { g.h = top; return { type: 'land' }; }
  return null;
}

/** Where a gift dropped now would go: { points: [[x, h], …], hit: null | { type, i, dx } }. The aim line and the bot use it. */
export function predict(run, T, every = 3) {
  const s = run.sleigh, g = { x: s.x - DROP_BACK, h: s.h - 6, vx: speedOf(run, T) * T.carry, vh: 0 };
  const points = [];
  for (let k = 0; k < 400; k++) {
    const hit = stepGift(run.plan, g, STEP, T);
    if (k % every === 0) points.push([g.x, g.h]);
    if (hit) { points.push([g.x, g.h]); return { points, hit }; }
  }
  return { points, hit: null };
}

function bump(run, T, top, what) {
  const s = run.sleigh, lost = Math.min(run.bells, T.bellsLost);
  run.bells -= lost; run.combo = 0; run.bumps++;
  s.safe = T.invuln;
  s.th = clamp(Math.max(s.th, top + 14), T.minH, T.maxH);
  run.events.push({ type: 'bump', what, lost, x: s.x, h: s.h });
}

export function step(run, input, T) {
  const dt = STEP, plan = run.plan, s = run.sleigh;
  run.events.length = 0;
  if (run.done) return run;
  run.t += dt;

  // ---- the sleigh
  s.ph = s.h;
  s.x += speedOf(run, T) * dt;
  s.th = clamp(s.th + (input.move || 0) * T.climbSpeed * dt + (input.dy || 0), T.minH, T.maxH);
  let windy = false;
  for (const z of plan.gusts) if (s.x >= z.x && s.x <= z.x + z.w) { windy = true; break; }
  s.wobble += ((windy ? 1 : 0) - s.wobble) * Math.min(1, 5 * dt);
  s.offV -= s.offV * 5 * dt; s.off += s.offV * dt; s.off -= s.off * 2.4 * dt;
  const want = s.th + s.off + Math.sin(run.t * 9) * T.gustWobble * s.wobble;
  s.h = clamp(s.h + (want - s.h) * Math.min(1, T.followRate * dt), T.minH, T.maxH + 12);
  s.safe = Math.max(0, s.safe - dt); s.cool = Math.max(0, s.cool - dt);
  if (windy && !s.inGust) run.events.push({ type: 'gust' });
  s.inGust = windy;

  // ---- a gift leaves the sleigh
  if (input.drop && s.cool <= 0) {
    s.cool = T.dropCooldown; run.dropped++;
    run.gifts.push({ x: s.x - DROP_BACK, h: s.h - 6, vx: speedOf(run, T) * T.carry, vh: 0, colour: input.drop, px: s.x - DROP_BACK, ph: s.h - 6 });
    run.events.push({ type: 'drop', colour: input.drop });
  }

  // ---- gifts fall
  for (let k = run.gifts.length - 1; k >= 0; k--) {
    const g = run.gifts[k]; g.px = g.x; g.ph = g.h;
    const hit = stepGift(plan, g, dt, T);
    if (!hit) continue;
    run.gifts.splice(k, 1);
    if (hit.type === 'land') { run.combo = 0; run.misses++; run.events.push({ type: 'miss', x: g.x, h: g.h, colour: g.colour }); continue; }
    const b = plan.buildings[hit.i];
    if (b.kind !== 'house' || run.delivered[hit.i]) { run.events.push({ type: 'extra', i: hit.i, x: b.chim.x, h: b.chim.top, colour: g.colour }); continue; }
    if (b.want && b.want !== g.colour) {
      run.delivered[hit.i] = 'mixup'; run.mixups++; run.combo = 0; run.score += T.pointsMixup;
      run.events.push({ type: 'mixup', i: hit.i, x: b.chim.x, h: b.chim.top, colour: g.colour, points: T.pointsMixup });
      continue;
    }
    run.delivered[hit.i] = 'right'; run.right++; run.combo++; run.bestCombo = Math.max(run.bestCombo, run.combo);
    const perfect = Math.abs(hit.dx) <= T.perfect, mult = multiplier(run, T);
    const points = (T.pointsGift + (perfect ? T.pointsPerfect : 0)) * mult;
    if (perfect) run.perfects++;
    run.score += points;
    run.events.push({ type: 'deliver', i: hit.i, x: b.chim.x, h: b.chim.top, colour: g.colour, perfect, points, combo: run.combo, mult });
  }

  // ---- bakery smoke
  for (let i = 0; i < plan.buildings.length; i++) {
    const b = plan.buildings[i];
    if (!b.smoke || b.x > s.x + 420 || b.x + b.w < s.x - 200) continue;
    if (run.t >= run.smokeAt[i]) { run.smokeAt[i] = run.t + b.smoke.every; run.puffs.push({ x: b.chim.x, h: b.chim.top + 3, age: 0, hit: false }); }
  }
  for (let k = run.puffs.length - 1; k >= 0; k--) {
    const p = run.puffs[k]; p.age += dt; p.h += 24 * dt; p.x -= 3 * dt;
    if (p.age > 3.4) { run.puffs.splice(k, 1); continue; }
    if (!p.hit && Math.abs(p.x - s.x) < HALF && Math.abs(p.h - s.h) < 11) { p.hit = true; s.offV += T.knock; run.events.push({ type: 'knock', x: p.x, h: p.h }); }
  }

  // ---- owls
  for (let i = 0; i < run.owls.length; i++) {
    const o = run.owls[i], src = plan.owls[i];
    if (!o.awake) { if (src.x - s.x < 420) o.awake = true; else continue; }
    o.t += dt; o.x -= T.owlSpeed * dt; o.h = src.h + Math.sin(o.t * 2.2 + src.phase) * src.amp;
    if (!o.hit && s.safe <= 0 && Math.abs(o.x - s.x) < HALF && Math.abs(o.h - s.h) < 9) { o.hit = true; bump(run, T, s.h - 14, 'owl'); }
  }

  // ---- roofs, pines, the spire and the clock tower
  if (s.safe <= 0) {
    let top = 0;
    for (const dx of [-HALF, -9, 0, 9, HALF]) top = Math.max(top, surfaceAt(plan, s.x + dx));
    if (top > s.h - 5) bump(run, T, top, 'roof');
    else for (const o of plan.obstacles) {
      if (Math.abs(o.x - s.x) > o.w / 2 + HALF + 4) continue;
      const low = s.h - 5;
      if (low < o.h && Math.abs(o.x - s.x) < obstacleHalf(o, Math.max(0, low)) + HALF - 3) { bump(run, T, o.h, o.kind); break; }
    }
  }

  // ---- bells
  for (let i = 0; i < plan.bells.length; i++) {
    if (!run.bellsLeft[i]) continue;
    const b = plan.bells[i];
    if (b.x < s.x - 24) continue;
    if (b.x > s.x + 24) break;
    if (Math.abs(b.x - s.x) < HALF + 2 && Math.abs(b.h - s.h) < 11) { run.bellsLeft[i] = false; run.bells++; run.score += T.pointsBell; run.events.push({ type: 'bell', x: b.x, h: b.h, points: T.pointsBell }); }
  }

  if (s.x >= plan.length) { run.done = true; run.events.push({ type: 'done' }); }
  return run;
}

/** The village card: how many houses are happy, the stars, the score. thresholds = levels.json "stars". */
export function resultOf(run, thresholds = [0.5, 0.75, 0.9]) {
  const houses = run.plan.houses, joy = houses ? (run.right + run.mixups * 0.5) / houses : 0;
  const stars = thresholds.filter(t => joy >= t - 1e-9).length;
  return { houses, right: run.right, mixups: run.mixups, lit: run.right + run.mixups, joy, stars, score: Math.round(run.score), perfects: run.perfects, bells: run.bells, bellsOf: run.plan.bells.length,
    bestCombo: run.bestCombo, misses: run.misses, bumps: run.bumps };
}
