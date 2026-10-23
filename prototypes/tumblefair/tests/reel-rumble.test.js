import test from 'node:test';
import assert from 'node:assert/strict';
import { DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import * as game from '../js/games/reel-rumble/sim.js';
import { charge, botHolds, startReel, stepReel, LINE, pickSpecies, castLanding } from '../js/games/fish-kit.js';
import { SPECIES, BY_ID, speciesIn, fishName } from '../js/games/fish-species.js';
import { makeRng } from '../js/shared/rng.js';
import { makeGame, pidsOf, tick, play } from './boss-helpers.js';

const { meta, LEVELS, CAST, pegsFor, castSpot, WATER } = game;
/** Every pid once, a group shares one score, best first (equal points may still be split by catches / kilos). */
function checkRanked(g, n) {
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), pidsOf(n).sort(), 'every player exactly once');
  assert.equal(Object.keys(r.scores).length, n); assert.equal(r.unit, meta.unit);
  for (const grp of r.order) assert.equal(new Set(grp.map(p => r.scores[p])).size, 1);
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]], 'best first');
  return r;
}
/** An angler bot: casts at the nearest fish shadow (with the power that reaches it), hooks on a bite after `react`
 *  ticks, then reels holding A while the line has room. sloppy: misjudges the cast by that share of the power. */
export function anglerBot(g, pids, { difficulty = 'normal', react = 2, sloppy = 0, margin = 0 } = {}) {
  const L = LEVELS[difficulty], plan = new Map(), wait = new Map();
  return () => {
    const out = {};
    for (const pid of pids) {
      const s = g._debug.player(pid);
      if (s.st === 0) {
        let p = plan.get(pid);
        if (!p) {
          const fish = g._debug.fishes().filter(f => f.st === 0).sort((a, b) => Math.hypot(a.x - s.peg.x, a.z - s.peg.z) - Math.hypot(b.x - s.peg.x, b.z - s.peg.z));
          const T = fish[0] || { x: s.peg.x, z: 0 }, dx = T.x - s.peg.x, dz = T.z - s.peg.z, d = Math.hypot(dx, dz);
          const want = Math.max(0, Math.min(1, (d - CAST.min) / (CAST.max - CAST.min))) * (1 - sloppy);
          let k = 1; while (k < 200 && charge(k * DT, L.period) < want && charge((k + 1) * DT, L.period) > charge(k * DT, L.period)) k++;
          p = { yaw: Math.atan2(dx, dz), k, n: 0 }; plan.set(pid, p);
        }
        if (p.n < p.k) { p.n++; out[pid] = { mx: Math.sin(p.yaw), mz: Math.cos(p.yaw), b: IN.A }; }
        else { out[pid] = { mx: Math.sin(p.yaw), mz: Math.cos(p.yaw), b: 0 }; plan.delete(pid); }
        continue;
      }
      plan.delete(pid);
      if (s.st === 3) { const w = (wait.get(pid) || 0) + 1; wait.set(pid, w); out[pid] = { mx: 0, mz: 0, b: w > react ? IN.A : 0 }; continue; }
      wait.set(pid, 0);
      if (s.st === 4) { out[pid] = { mx: 0, mz: 0, b: botHolds(s.R, difficulty, margin) ? IN.A : 0 }; continue; }
      out[pid] = { mx: 0, mz: 0, b: 0 };
    }
    return out;
  };
}

test('species table: unique ids, every water has fish and a few have junk, Halloween names exist', () => {
  assert.equal(new Set(SPECIES.map(s => s.id)).size, SPECIES.length);
  for (const s of SPECIES) { assert.ok(s.name && s.hw && s.kg[0] <= s.kg[1] && s.w > 0 && s.size > 0, s.id); assert.equal(s.junk ? s.pts : 0, 0); }
  for (const w of ['lake', 'pier', 'lagoon', 'ice']) assert.ok(speciesIn(w, { junk: false }).length >= 4, w);
  assert.ok(speciesIn('pier', { junk: true }).length >= 2);
  assert.equal(fishName('moonscale'), 'Moonscale'); assert.equal(fishName('moonscale', 'halloween'), 'Harvest Moonscale');
  // a long cast (bias) finds fighters more often than a short one
  const rng = makeRng(4), lake = speciesIn('lake'); let near = 0, far = 0;
  for (let i = 0; i < 3000; i++) { near += pickSpecies(rng, lake, 0).fight; far += pickSpecies(rng, lake, 0.8).fight; }
  assert.ok(far > near * 1.1, `${far} vs ${near}`);
});

test('the reel fight: holding forever snaps the line, never reeling lets it go, a sensible rhythm lands it', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const L = LINE[d];
    let rng = makeRng(1), R = startReel(rng, 'bubble-carp', 7, L), r = null;
    while (!r) r = stepReel(R, true, DT, rng, L); assert.equal(r, 'snap', d);
    rng = makeRng(1); R = startReel(rng, 'bubble-carp', 7, L); r = null;
    while (!r) r = stepReel(R, false, DT, rng, L); assert.equal(r, 'free', d);
    rng = makeRng(1); R = startReel(rng, 'sunny-perch', 7, L); r = null;
    while (!r) r = stepReel(R, botHolds(R, d), DT, rng, L); assert.equal(r, 'land', d);
  }
  // junk drags but can never snap
  const rng = makeRng(2), R = startReel(rng, 'soggy-boot', 7); let r = null; while (!r) r = stepReel(R, true, DT, rng); assert.equal(r, 'land');
  // bigger fish take longer to land
  const time = id => { const g = makeRng(3), R = startReel(g, id, 7); let r = null; while (!r) r = stepReel(R, botHolds(R), DT, g); assert.equal(r, 'land', id); return R.t; };
  assert.ok(time('tiddler') < time('bubble-carp') && time('bubble-carp') < time('barrel-bass'));
});

test('casting: pegs sit apart on the dock; a cast lands in the water, further with more power', () => {
  for (let n = 1; n <= 4; n++) { const p = pegsFor(n); for (let i = 1; i < n; i++) assert.ok(p[i].x - p[i - 1].x > 3); }
  const peg = pegsFor(1)[0], a = castSpot(peg, Math.PI, 0.1), b = castSpot(peg, Math.PI, 0.9);
  assert.ok(b.z < a.z); assert.ok(b.z >= WATER.z0 && a.z <= WATER.z1);
  assert.ok(Math.abs(castLanding(0, 0, 0, 1, CAST).d - CAST.max) < 1e-9);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole bot game runs the clock, everyone lands fish, results are sane`, () => {
  const g = makeGame(game, n, 20 + n), bot = anglerBot(g, pidsOf(n)), ev = [];
  let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { ev.push(...tick(g, bot())); steps++; }
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkRanked(g, n);
  for (const pid of pidsOf(n)) {
    const lands = ev.filter(e => e.e === 'land' && e.pid === pid);
    assert.ok(lands.length >= 3, `${pid} landed ${lands.length}`);
    assert.equal(r.scores[pid], lands.reduce((a, e) => a + e.pts, 0));
  }
  assert.ok(ev.some(e => e.e === 'bite') && ev.some(e => e.e === 'hook'));
  const j = JSON.stringify(g.state()); assert.ok(j.length < 900, `state ${j.length} bytes`);
});

test('every difficulty: a good angler beats a sloppy, slow one; the bot still scores on hard', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    let good = 0, poor = 0;
    for (const seed of [1, 2, 3]) {
      const g = makeGame(game, 2, seed, d), [a, b] = pidsOf(2), A = anglerBot(g, [a], { difficulty: d }), B = anglerBot(g, [b], { difficulty: d, react: 14, sloppy: 0.4, margin: -0.4 });
      play(g, meta, () => ({ ...A(), ...B() }));
      const r = g.result(); good += r.scores[a]; poor += r.scores[b];
    }
    assert.ok(good > poor, `${d}: ${good} vs ${poor}`); assert.ok(good >= 15, `${d}: ${good}`);
  }
});

test('timing: A before a bite reels the bobber back; a bite not answered in time is lost', () => {
  const g = makeGame(game, 1, 5), s = g._debug.player(10);
  for (let i = 0; i < 10; i++) tick(g, { 10: { mx: 0, mz: -1, b: IN.A } });
  tick(g, { 10: { mx: 0, mz: -1, b: 0 } }); assert.equal(s.st, 1);
  for (let i = 0; i < 40 && s.st === 1; i++) tick(g); assert.equal(s.st, 2);
  const ev = tick(g, { 10: { mx: 0, mz: 0, b: IN.A } }); assert.ok(ev.some(e => e.e === 'back')); assert.equal(s.st, 5);
  // cast again and ignore the bite
  for (let i = 0; i < 30 && s.st !== 0; i++) tick(g);
  for (let i = 0; i < 10; i++) tick(g, { 10: { mx: 0, mz: -1, b: IN.A } }); tick(g);
  const all = []; for (let i = 0; i < 600 && !all.some(e => e.e === 'miss'); i++) all.push(...tick(g));
  assert.ok(all.some(e => e.e === 'bite') && all.some(e => e.e === 'miss')); assert.equal(s.st, 2, 'bobber still in after a miss');
});

test('nobody plays: everyone ties on 0 and the clock ends it; same seed, same match', () => {
  const g = makeGame(game, 3, 2), steps = play(g, meta);
  assert.ok(g.over && steps <= meta.seconds / DT + 1); const r = checkRanked(g, 3); assert.equal(r.order.length, 1);
  const run = () => { const g2 = makeGame(game, 3, 9, 'hard'), bot = anglerBot(g2, pidsOf(3), { difficulty: 'hard' }); play(g2, meta, bot); return JSON.stringify(g2.result()); };
  assert.equal(run(), run());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/); void BY_ID;
});
