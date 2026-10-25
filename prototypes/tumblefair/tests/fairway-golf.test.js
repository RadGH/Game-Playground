// Fairway Golf (Golf mode's "Fairway" course, 2026-10-24): the 18 holes, the shot physics, the bots that prove every
// hole can be played, a hole in one on every par 3, and whole rounds through a real room in Golf mode.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { world, withBots } from './helpers.js';
import { GAMES, eligible } from '../js/games/index.js';
import * as game from '../js/games/fairway-golf/sim.js';
import { HOLES, LIES, buildLayout, hydrate, lieAt, pickHoles, inEllipse, pointAt } from '../js/games/fairway-golf/course.js';

const { meta, create, shotFrom, planShot, levelOf, clubsFor, suggestClub, solveShot, flightPos, ST, PICKUP, HOLE_SECONDS, CLUB } = game;
const pidsOf = n => Array.from({ length: n }, (_, i) => 10 + i);
const make = ({ n = 1, hole = 0, holes = 18, course = 11, difficulty = 'normal', season = null } = {}) =>
  create({ seed: 3, rng: makeRng(3), players: pidsOf(n).map((pid, i) => ({ pid, seat: i, name: 'P' + i })), difficulty, hole, holes, course, season, card: Object.fromEntries(pidsOf(n).map(p => [p, []])) });
const calm = { mph: 0, dir: 0 };
const N = levelOf('normal');
/** Play a hole to the end with planning bots; skill 1 = tidy, 0 = sloppy. Returns the events. */
function playHole(g, pids, { skill = 1, seed = 1 } = {}) {
  const rng = makeRng(seed), gauss = () => (rng() + rng() + rng() - 1.5) * 1.15, ev = [];
  const sp = skill ? 0.02 : 0.08, sa = skill ? 0.05 : 0.4, sy = skill ? 0.003 : 0.025;
  const H = g._debug.hole(), wind = g._debug.wind(), L = g._debug.level();
  for (let guard = 0; !g.over && guard < 5000; guard++) {
    const st = g.state();
    if (st.go) for (const row of st.b) {
      if (!pids.includes(row[0]) || row[3] !== ST.ready) continue;
      const lie = LIES[row[5]], plan = planShot(H, { x: row[1], y: row[2] }, lie, wind, L);
      g.act(row[0], 'swing', { c: plan.c, p: Math.max(0, Math.min(1, plan.p + gauss() * sp)), a: Math.max(-1, Math.min(1, gauss() * sa)), aim: plan.aim + gauss() * sy });
    }
    g.step(0.05); ev.push(...g.events.splice(0));
  }
  return ev;
}

test('the course: 18 holes, par 70, real yardages, every feature lies where it is drawn', () => {
  assert.equal(HOLES.length, 18);
  assert.equal(HOLES.reduce((a, h) => a + h.par, 0), 70);
  const RANGE = { 3: [120, 220], 4: [320, 460], 5: [480, 580] };
  for (const T of HOLES) {
    for (const mirror of [false, true]) for (const pin of [0, 1, 2]) {
      const H = hydrate(buildLayout(T.n, { mirror, pin }));
      assert.ok(H.yards >= RANGE[T.par][0] && H.yards <= RANGE[T.par][1], `#${T.n} par ${T.par}: ${H.yards} yd`);
      assert.equal(lieAt(H, 0, 0), 'tee', `#${T.n} tee`);
      assert.equal(lieAt(H, H.cup.x, H.cup.y), 'green', `#${T.n} the cup is on the green`);
      for (const b of H.bunkers) assert.equal(lieAt(H, b[0], b[1]), 'sand', `#${T.n} bunker`);
      for (const w of H.water) if (!inEllipse(H.green, w[0], w[1], 3)) assert.equal(lieAt(H, w[0], w[1]), 'water', `#${T.n} water`);
      for (const k of H.creeks) assert.equal(lieAt(H, k.pts[1][0], k.pts[1][1]), 'water', `#${T.n} creek`);
      for (const [s0, s1] of H.spans) { const p = pointAt(H, (s0 + s1) / 2); assert.equal(lieAt(H, p.x, p.y), 'fairway', `#${T.n} fairway`); }
      assert.ok(H.trees.length > 40, `#${T.n} has woods`);
      for (const t of H.trees) assert.ok(!['green', 'fringe', 'sand', 'water', 'fairway', 'tee'].includes(lieAt(H, t[0], t[1])), `#${T.n}: a tree at ${t[0]},${t[1]} on ${lieAt(H, t[0], t[1])}`);
      const far = pointAt(H, H.len / 2), past = [-1, 1].map(k => lieAt(H, far.x + k * far.ny * (H.ow + 5), far.y - k * far.nx * (H.ow + 5)));
      assert.ok(past.every(l => l === 'oob' || l === 'water') && past.includes('oob'), `#${T.n} out of bounds past the woods: ${past}`);
      if (mirror) { const M = hydrate(buildLayout(T.n, { mirror: false, pin })); assert.equal(M.yards, H.yards); assert.ok(Math.abs(M.cup.x + H.cup.x) < 1e-9); }
    }
  }
});

test('the round: 18 = holes 1-18 in order, 9 = a front or back nine, 3 and 6 mix the pars; same course, same holes', () => {
  assert.deepEqual(pickHoles(5, 18), HOLES.map(h => h.n));
  for (let c = 0; c < 20; c++) {
    const nine = pickHoles(c, 9); assert.ok(nine.join() === '1,2,3,4,5,6,7,8,9' || nine.join() === '10,11,12,13,14,15,16,17,18');
    const three = pickHoles(c, 3); assert.deepEqual(three.map(n => HOLES[n - 1].par).sort(), [3, 4, 5]); assert.deepEqual(three, [...three].sort((a, b) => a - b));
    const six = pickHoles(c, 6); assert.equal(new Set(six).size, 6); assert.deepEqual(six.map(n => HOLES[n - 1].par).sort(), [3, 3, 4, 4, 5, 5]);
    assert.deepEqual(pickHoles(c, 6), six);
  }
  const g = make({ hole: 4, holes: 18 }), i = g.init();
  assert.equal(i.no, 5); assert.equal(i.hole, 4); assert.equal(i.holes, 18); assert.equal(i.round.length, 18);
  assert.equal(i.par, HOLES[4].par); assert.ok(i.yards > 100); assert.ok(i.layout.green && i.layout.trees.length);
  assert.deepEqual(Object.keys(i.card), ['10']);
  assert.equal(meta.mode, 'golf'); assert.ok(!eligible(2).includes('fairway-golf'), 'never in votes or lists');
  assert.ok(meta.seconds >= Math.max(...Object.values(HOLE_SECONDS)));
  assert.equal(GAMES['fairway-golf'].meta, meta);
});

test('clubs: the driver only off the tee, the putter only by the green; the suggestion fits the distance', () => {
  assert.ok(clubsFor('tee').includes('dr')); assert.ok(!clubsFor('fairway').includes('dr')); assert.ok(!clubsFor('fairway').includes('pt'));
  assert.deepEqual(clubsFor('green'), ['pt']); assert.ok(clubsFor('fringe').includes('pt'));
  const H = hydrate(buildLayout(2));
  assert.equal(suggestClub(H, 0, 0, 'tee'), 'i8', 'a 155-yard par 3 off the tee');
  assert.equal(suggestClub(H, H.cup.x, H.cup.y - 4, 'green'), 'pt');
  const g = make({ hole: 0 }); g.step(2);
  g.act(10, 'swing', { c: 'pt', p: 0.5, a: 0, aim: 0 }); assert.equal(g.events.filter(e => e.e === 'shot').length, 0, 'no putter off the tee');
  g.act(10, 'swing', { c: 'dr', p: 2, a: 0, aim: 0 }); assert.equal(g.events.filter(e => e.e === 'shot').length, 0, 'a power over 1 is refused');
  g.act(10, 'swing', { c: 'dr', p: 0.9, a: 0, aim: 0 }); assert.equal(g.events.filter(e => e.e === 'shot').length, 1);
});

test('the strike: pure goes straight and far, a hook goes left, a slice right; rough, trees and sand cost distance', () => {
  const H = hydrate(buildLayout(13)), from = { x: 0, y: 0 };
  const pure = shotFrom(H, from, 'tee', 'dr', 0.9, 0, 0, calm, N), hook = shotFrom(H, from, 'tee', 'dr', 0.9, -0.7, 0, calm, N), slice = shotFrom(H, from, 'tee', 'dr', 0.9, 0.7, 0, calm, N);
  assert.ok(Math.abs(pure.at.x) < 1, 'straight'); assert.ok(pure.carry > 220 && pure.carry < 240);
  assert.ok(hook.at.x < -15 && slice.at.x > 15); assert.ok(hook.carry < pure.carry && slice.carry < pure.carry);
  assert.ok(Math.abs(shotFrom(H, from, 'tee', 'dr', 0.9, N.sweet * 0.9, 0, calm, N).at.x) < 1, 'inside the sweet spot is pure');
  const lie = l => shotFrom(H, { x: 0, y: 100 }, l, 'i7', 1, 0, 0, calm, N).carry;
  assert.ok(lie('fairway') > lie('rough') && lie('rough') > lie('woods') && lie('woods') > lie('sand'));
  // the sand wedge is the club for sand
  assert.ok(shotFrom(H, { x: 0, y: 100 }, 'sand', 'sw', 1, 0, 0, calm, N).carry > 0.8 * CLUB.sw.carry);
});

test('wind: a tailwind carries further, a headwind less, a crosswind pushes it; solveShot aims it back on', () => {
  const H = hydrate(buildLayout(13)), from = { x: 0, y: 0 };
  const at = w => shotFrom(H, from, 'tee', 'dr', 0.85, 0, 0, w, N);
  const c = at(calm).F, tail = at({ mph: 12, dir: 0 }).F, head = at({ mph: 12, dir: Math.PI }).F, cross = at({ mph: 12, dir: Math.PI / 2 });
  const landY = F => flightPos(F, 1).y;
  assert.ok(landY(tail) > landY(c) + 12 && landY(head) < landY(c) - 12);
  assert.ok(cross.at.x > 10, `cross ${cross.at.x}`);
  const w = { mph: 12, dir: Math.PI / 2 }, to = { x: 0, y: 180 }, s = solveShot(from, 'tee', 'i4', to, w);
  const F = shotFrom(H, from, 'tee', 'i4', s.p, 0, s.aim, w, N).F, land = flightPos(F, F.k);
  assert.ok(Math.hypot(land.x - to.x, land.y - to.y) < 0.5, `landed ${land.x},${land.y}`);
});

test('hazards: water is a penalty stroke and a dry drop, out of bounds is a stroke and play again, trees stop a low shot', () => {
  const H = hydrate(buildLayout(8));                                   // The Island
  const wet = shotFrom(H, { x: 0, y: 0 }, 'tee', 'i8', 0.8, 0, 0, calm, N);
  assert.equal(wet.res, 'water'); assert.equal(wet.pen, 1);
  assert.ok(!['water', 'oob'].includes(lieAt(H, wet.end.x, wet.end.y)), 'dropped on dry land'); assert.ok(wet.end.y < wet.at.y, 'behind where it went in');
  const H1 = hydrate(buildLayout(1)), out = shotFrom(H1, { x: 0, y: 0 }, 'tee', 'dr', 1, 0, 0.6, calm, N);
  assert.equal(out.res, 'oob'); assert.equal(out.pen, 1); assert.deepEqual(out.end, { x: 0, y: 0 });
  const H4 = hydrate(buildLayout(4)), corner = H4.trees.filter(t => Math.hypot(t[0] + 38, t[1] - 218) < 14);
  assert.ok(corner.length > 5, 'a clump on the corner');
  const cut = solveShot({ x: 0, y: 0 }, 'tee', 'dr', { x: -110, y: 370 }, calm), r = shotFrom(H4, { x: 0, y: 0 }, 'tee', 'dr', 1, 0, cut.aim, calm, N);
  assert.ok(r.tree, 'cutting the dogleg over the trees is stopped by them');
});

test('the green: it tilts, a slow putt breaks downhill, a firm one lips out, a good one drops', () => {
  const H = hydrate(buildLayout(5));                                    // slope +x
  const from = { x: H.cup.x, y: H.cup.y - 6 };
  const r = shotFrom(H, from, 'green', 'pt', 0.25, 0, 0, calm, N);
  assert.ok(r.at.x > from.x + 0.2, `it broke right with the slope (${r.at.x - from.x})`);
  const p = planShotPutt(H, from), sunk = shotFrom(H, from, 'green', 'pt', p.p, 0, p.aim, calm, N);
  assert.equal(sunk.res, 'in');
  const hard = shotFrom(H, from, 'green', 'pt', 1, 0, Math.atan2(H.cup.x - from.x, H.cup.y - from.y), calm, N);
  assert.notEqual(hard.res, 'in', 'too firm runs past');
});
const planShotPutt = (H, from) => planShot(H, from, 'green', calm, N);

test('a hole in one: on every par 3 a perfect swing (right club, power and aim, pure strike) can hole out', () => {
  for (const T of HOLES.filter(h => h.par === 3)) {
    let found = null;
    for (const course of [1, 2, 3]) {
      const idx = HOLES.findIndex(h => h.n === T.n), g = make({ hole: idx, holes: 18, course }), H = g._debug.hole(), wind = g._debug.wind();
      const tee = { x: g.state().b[0][1], y: g.state().b[0][2] };
      for (const c of clubsFor('tee').filter(c => c !== 'pt' && CLUB[c].carry >= H.yards * 0.85 && CLUB[c].carry <= H.yards * 1.5)) {
        for (let back = 0; back <= 9 && !found; back += 0.25) {             // land this far short of the cup and let it roll
          const D = Math.hypot(H.cup.x - tee.x, H.cup.y - tee.y), to = { x: H.cup.x - (H.cup.x - tee.x) / D * back, y: H.cup.y - (H.cup.y - tee.y) / D * back };
          const s = solveShot(tee, 'tee', c, to, wind); if (s.p > 1) continue;
          for (let dp = -0.004; dp <= 0.004 && !found; dp += 0.002) for (let da = -0.0006; da <= 0.0006 && !found; da += 0.0003) {
            const r = shotFrom(H, tee, 'tee', c, s.p + dp, 0, s.aim + da, wind, N);
            if (r.res === 'in') found = { course, c, p: s.p + dp, aim: s.aim + da };
          }
        }
        if (found) break;
      }
      if (found) {
        // and the game itself scores it as a hole in one
        const g2 = make({ hole: idx, holes: 18, course: found.course }); g2.step(2);
        g2.act(10, 'swing', { c: found.c, p: found.p, a: 0, aim: found.aim });
        const ev = []; for (let k = 0; k < 400 && !g2.over; k++) { g2.step(0.05); ev.push(...g2.events.splice(0)); }
        const inn = ev.find(e => e.e === 'in'); assert.ok(inn, `#${T.n}: the game holed it`); assert.equal(inn.strokes, 1); assert.equal(inn.name, 'Hole in one!');
        assert.deepEqual(g2.result().hio, [10]);
        break;
      }
    }
    assert.ok(found, `#${T.n} ${T.name}: no hole in one found`);
  }
});

test('every hole can be played: a tidy bot finishes each of the 18 under par + 3, on every difficulty', () => {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    for (let i = 0; i < 18; i++) {
      const g = make({ hole: i, holes: 18, course: 7 + i, difficulty }), ev = playHole(g, [10], { seed: i });
      const r = g.result(), par = HOLES[i].par;
      assert.ok(ev.some(e => e.e === 'in' && e.pid === 10), `${difficulty} #${i + 1}: holed out`);
      assert.ok(r.scores[10] < par + PICKUP, `${difficulty} #${i + 1}: ${r.scores[10]} on a par ${par}`);
    }
  }
});

test('good beats sloppy over 18 holes, and nobody ever scores worse than par + 3 on a hole', () => {
  let good = 0, bad = 0;
  for (let i = 0; i < 18; i++) {
    const g = make({ n: 2, hole: i, holes: 18, course: 40 }), H = g._debug.hole(), wind = g._debug.wind(), L = g._debug.level();
    const rng = makeRng(i + 1), gauss = () => (rng() + rng() + rng() - 1.5) * 1.15;
    for (let guard = 0; !g.over && guard < 5000; guard++) {
      const st = g.state();
      if (st.go) for (const row of st.b) {
        if (row[3] !== ST.ready) continue;
        const tidy = row[0] === 10, plan = planShot(H, { x: row[1], y: row[2] }, LIES[row[5]], wind, L);
        g.act(row[0], 'swing', { c: plan.c, p: Math.max(0, Math.min(1, plan.p + gauss() * (tidy ? 0.02 : 0.09))), a: Math.max(-1, Math.min(1, gauss() * (tidy ? 0.05 : 0.45))), aim: plan.aim + gauss() * (tidy ? 0.003 : 0.03) });
      }
      g.step(0.05); g.events.length = 0;
    }
    const r = g.result(); good += r.scores[10]; bad += r.scores[11];
    for (const s of Object.values(r.scores)) assert.ok(s <= HOLES[i].par + PICKUP);
    assert.equal(r.order.flat().length, 2);
  }
  assert.ok(good < bad - 6, `tidy ${good} vs sloppy ${bad}`);
});

test('same seed, same shots: the same hole, wind, flights and result; and no Halloween in golf', () => {
  const run = () => { const g = make({ n: 3, hole: 2, holes: 9, course: 99 }); const ev = playHole(g, pidsOf(3), { seed: 4 }); return JSON.stringify([g.init(), ev, g.result()]); };
  assert.equal(run(), run());
  const a = make({ hole: 1, holes: 3, course: 5 }).init(), b = make({ hole: 1, holes: 3, course: 5, season: 'halloween' }).init();
  assert.deepEqual(a, b, 'the season changes nothing');
  assert.ok(!meta.season && !meta.tags.includes('holiday'));
});

test('the clock: nobody swings, the hole ends on its own clock and everyone scores par + 3', () => {
  const g = make({ n: 2, hole: 1, holes: 18 }), par = HOLES[1].par;           // a par 3
  let t = 0; while (!g.over && t < 200) { g.step(0.05); t += 0.05; }
  assert.ok(g.over); assert.ok(Math.abs(t - (HOLE_SECONDS[par] + 1.5)) < 0.2, `${t}s`);
  const r = g.result(); assert.deepEqual(r.scores, { 10: par + PICKUP, 11: par + PICKUP }); assert.equal(r.order.length, 1);
  assert.equal(g.state().sc[10], par + PICKUP, 'the score bar says the same as the results');
});

test('small net updates: a state is a few numbers per player and only changes when something happens', () => {
  const g = make({ n: 4, hole: 0, holes: 18 }); const sizes = []; let changes = 0, prev = '';
  const rng = makeRng(2);
  for (let k = 0; k < 125 / 0.05 && !g.over; k++) {
    const st = g.state();
    if (st.go) for (const row of st.b) if (row[3] === ST.ready && rng() < 0.05) { const plan = planShot(g._debug.hole(), { x: row[1], y: row[2] }, LIES[row[5]], g._debug.wind(), g._debug.level()); g.act(row[0], 'swing', { c: plan.c, p: plan.p, a: 0, aim: plan.aim }); }
    g.step(0.05); g.events.length = 0;
    const s = JSON.stringify(g.state()); sizes.push(s.length); if (s !== prev) { changes++; prev = s; }
  }
  assert.ok(Math.max(...sizes) < 220, `largest state ${Math.max(...sizes)} bytes`);
  assert.ok(changes < 160, `${changes} changes in a hole`);
});

// ---------------------------------------------------------------- through a real room
function golfRoom(n, holes, seed = 5, difficulty = 'normal') {
  const w = world({ seed });
  const host = withBots(w.phone()); host.send({ t: 'create' });
  for (let i = 1; i < n; i++) withBots(w.phone()).send({ t: 'join', code: host.room.code });
  for (const [key, value] of [['mode', 'golf'], ['golf', 'fairway'], ['rounds', holes], ['difficulty', difficulty]]) host.send({ t: 'opt', key, value });
  host.send({ t: 'start' });
  assert.ok(w.run(6 * 60 * 60e3, () => host.phase === 'final'), `stuck in ${host.phase}`);
  return { w, host };
}
for (const n of [1, 2, 3, 4]) test(`Golf mode, Fairway, ${n} player(s): a 3-hole round through a real room`, () => {
  const { host } = golfRoom(n, 3, 10 + n);
  const res = host.got.filter(m => m.t === 'phase' && m.phase === 'results');
  assert.equal(res.length, 3);
  assert.ok(res.every(r => r.game === 'fairway-golf'));
  assert.deepEqual(res.map(r => HOLES[r.result.hole - 1].par).sort(), [3, 4, 5], 'a par 3, a par 4 and a par 5');
  const intros = host.got.filter(m => m.t === 'phase' && m.phase === 'intro');
  assert.deepEqual(intros.map(m => m.init.hole), [0, 1, 2]); assert.ok(intros.every(m => m.init.holes === 3 && m.season == null));
  for (const r of res) { assert.equal(r.result.order.flat().length, n); for (const s of Object.values(r.result.scores)) assert.ok(s >= 1 && s <= r.result.par + PICKUP); }
  const f = host.last.phase.standings, total = pid => res.reduce((a, r) => a + r.result.scores[pid], 0);
  assert.equal(f.length, n); for (const row of f) assert.equal(row.strokes, total(row.pid));
  assert.ok(f.every((r, i) => i === 0 || f[i - 1].strokes <= r.strokes), 'fewest strokes first');
  // the card a later hole is handed has the earlier holes on it
  assert.deepEqual(Object.values(intros[2].init.card)[0].length, 2);
  const states = host.got.filter(m => m.t === 's'); assert.ok(Math.max(...states.map(m => JSON.stringify(m).length)) < 300);
  assert.equal(host.got.filter(m => m.t === 'phase' && (m.phase === 'vote' || m.phase === 'board')).length, 0);
});
for (const n of [1, 4]) test(`Golf mode, Fairway, ${n} player(s): a full 18-hole round, holes 1-18 in order`, () => {
  const { host } = golfRoom(n, 18, 30 + n, n === 4 ? 'hard' : 'easy');
  const res = host.got.filter(m => m.t === 'phase' && m.phase === 'results');
  assert.deepEqual(res.map(r => r.result.hole), HOLES.map(h => h.n));
  const f = host.last.phase.standings;
  for (const row of f) { const t = res.reduce((a, r) => a + r.result.scores[row.pid], 0); assert.equal(row.strokes, t); assert.ok(t < 70 + 18 * PICKUP); }
});
