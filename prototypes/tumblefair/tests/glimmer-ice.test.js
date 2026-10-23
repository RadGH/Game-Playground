import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import * as game from '../js/games/glimmer-ice/sim.js';
import { BY_ID } from '../js/games/fish-species.js';
import { makeRng } from '../js/shared/rng.js';
import { makeGame, pidsOf, tick, play, toward } from './boss-helpers.js';

const { meta, HOLE, LEVELS, makeHoles, glowing, SPECIES_LIST } = game;
/** An ice bot that only knows what a player could see: glimmers from the public state. It walks to the open hole
 *  nearest a recent glimmer (avoiding taken ones), chips it if the ice is thick, drops its line, answers a bite after
 *  `react` ticks, and moves on if nothing bites for `patience` seconds. */
export function iceBot(g, pids, { react = 3, patience = 6, chip = true } = {}) {
  const seen = new Map(), mem = new Map(pids.map(p => [p, { target: -1, wait: 0, react: 0, prevA: 0, prevB: 0 }]));
  const holes = g.init().holes;
  return () => {
    const st = g.state(), now = g._debug.el, out = {};
    for (const [id, x, z] of st.f) seen.set(id, { x, z, t: now });
    for (const [id, s] of seen) if (now - s.t > 4) seen.delete(id);
    const taken = new Set(st.p.filter(r => r[2] >= 0).map(r => r[2]));
    for (const pid of pids) {
      const b = g.bodies.get(pid), m = mem.get(pid), row = st.p.find(r => r[0] === pid), [ , s, hole] = row;
      let inp = { mx: 0, mz: 0, b: 0 };
      const press = bit => { const was = bit === IN.A ? m.prevA : m.prevB; if (was) return 0; return bit; };
      if (s === 2) { m.react++; if (m.react > react) inp.b = press(IN.A); }
      else if (s === 1) { m.react = 0; m.wait += DT; if (chip && st.h[hole] > 75) inp.b = press(IN.B); else if (m.wait > patience) { inp.b = press(IN.A); m.target = -1; } }
      else if (s === 0) {
        m.wait = 0;
        if (m.target < 0 || taken.has(m.target) && hole !== m.target) {
          let best = -1, bs = 1e9;
          holes.forEach((h, i) => { if (taken.has(i)) return; let near = 6; for (const f of seen.values()) near = Math.min(near, Math.hypot(f.x - h.x, f.z - h.z)); const sc = near * 1.4 + Math.hypot(h.x - b.x, h.z - b.z) * 0.35 + st.h[i] / 100 * 2.5 + (pid % 3) * 0.01 * i; if (sc < bs) { bs = sc; best = i; } });
          m.target = best;
        }
        const h = holes[m.target];
        if (h) { const d = Math.hypot(h.x - b.x, h.z - b.z); if (d > 0.7) inp = toward(b, h.x, h.z); else if (st.h[m.target] >= HOLE.fishable * 100) inp.b = chip ? press(IN.B) : 0; else inp.b = press(IN.A); }
      }
      m.prevA = inp.b & IN.A; m.prevB = inp.b & IN.B; out[pid] = inp;
    }
    return out;
  };
}
function checkRanked(g, n) {
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), pidsOf(n).sort()); assert.equal(Object.keys(r.scores).length, n); assert.equal(r.unit, meta.unit);
  for (const grp of r.order) assert.equal(new Set(grp.map(p => r.scores[p])).size, 1);
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  return r;
}

test('holes are spread out inside the pond; glimmers follow a fixed schedule; only glimmering fish are sent', () => {
  for (let n = 1; n <= 4; n++) for (let s = 1; s < 20; s++) {
    const H = makeHoles(makeRng(s), n); assert.ok(H.length >= 7, `${H.length} holes`);
    for (const h of H) assert.ok(Math.hypot(h.x, h.z) < meta.arena.r - 1.2);
    for (let i = 0; i < H.length; i++) for (let j = i + 1; j < H.length; j++) assert.ok(Math.hypot(H[i].x - H[j].x, H[i].z - H[j].z) >= 2.5);
  }
  const g = makeGame(game, 2, 3), L = g._debug.L; let maxShown = 0, total = g._debug.fish().length;
  for (let i = 0; i < 200; i++) { tick(g); const st = g.state(); maxShown = Math.max(maxShown, st.f.length); for (const [id, , , , , bite] of st.f) { const f = g._debug.fish().find(x => x.id === id); assert.ok(bite || glowing(f, g._debug.el, L)); } }
  assert.ok(maxShown > 0 && maxShown < total, `${maxShown} of ${total} visible at once`);
  assert.ok(SPECIES_LIST.every(id => BY_ID[id].where.includes('ice')));
});

test('a hole by hand: chip it open, drop the line (frozen in place), a bite answered lands a fish; holes freeze over', () => {
  const g = makeGame(game, 1, 4), pid = 10, b = g.bodies.get(pid), s = g._debug.player(pid), H = g._debug.holes, i = 0;
  H[i].ice = 0.9; b.x = H[i].x + 0.6; b.z = H[i].z;
  tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } }); assert.equal(s.st, 0, 'too icy to fish');
  for (let k = 0; k < 3; k++) { tick(g, { [pid]: { mx: 0, mz: 0, b: IN.B } }); for (let w = 0; w < 7; w++) tick(g, { [pid]: { mx: 0, mz: 0, b: 0 } }); }
  assert.ok(H[i].ice < HOLE.fishable, `ice ${H[i].ice}`);
  tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } }); assert.equal(s.st, 1); assert.ok(b.flags & F.FROZEN);
  tick(g, { [pid]: { mx: 1, mz: 0, b: 0 } }); assert.ok(Math.hypot(b.x - H[i].x - 0.6, b.z - H[i].z) < 0.05, 'cannot walk off with a line in');
  // bring a fish to the hole and wait for the bite
  const f = g._debug.fish()[0]; f.x = H[i].x + 0.5; f.z = H[i].z;
  const ev = []; for (let k = 0; k < 200 && s.st === 1; k++) { ev.push(...tick(g)); if (H[i].ice > 0.5) H[i].ice = 0; }
  assert.equal(s.st, 2, 'a bite'); assert.ok(ev.some(e => e.e === 'nib'));
  const ev2 = tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } }); const c = ev2.find(e => e.e === 'catch'); assert.ok(c); assert.equal(s.pts, BY_ID[c.sp].pts);
  for (let k = 0; k < 30; k++) tick(g); assert.equal(s.st, 0); assert.ok(!(b.flags & F.FROZEN));
  // a hole left alone seals; a line in a sealing hole is frozen in
  tick(g, { [pid]: { mx: 0, mz: 0, b: 0 } }); H[i].ice = 0.5; tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } }); assert.equal(s.st, 1);
  for (const x of g._debug.fish()) { x.x = 7; x.z = 0; x.shy = 99; }
  const ev3 = []; for (let k = 0; k < 400 && s.st !== 0; k++) ev3.push(...tick(g));
  assert.ok(ev3.some(e => e.e === 'seal' && e.hole === i) && ev3.some(e => e.e === 'frozenIn' && e.pid === pid)); assert.equal(s.st, 0);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole bot game, everyone lands fish, sane results, small state`, () => {
  const g = makeGame(game, n, 50 + n), bot = iceBot(g, pidsOf(n)), ev = [];
  let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { ev.push(...tick(g, bot())); steps++; }
  assert.ok(g.over);
  const r = checkRanked(g, n);
  for (const pid of pidsOf(n)) { const c = ev.filter(e => e.e === 'catch' && e.pid === pid); assert.ok(c.length >= 2, `${pid} caught ${c.length}`); assert.equal(r.scores[pid], c.reduce((a, e) => a + e.pts, 0)); }
  assert.ok(ev.some(e => e.e === 'chip')); assert.ok(JSON.stringify(g.state()).length < 600);
});

test('every difficulty: a watchful, quick angler beats one who never chips and is slow; holes freeze faster on hard', () => {
  assert.ok(LEVELS.hard.freeze > LEVELS.normal.freeze && LEVELS.normal.freeze > LEVELS.easy.freeze && LEVELS.hard.glow < LEVELS.easy.glow);
  for (const d of ['easy', 'normal', 'hard']) {
    let a = 0, b = 0;
    for (const seed of [1, 2, 3]) { const g = makeGame(game, 2, seed, d), [p, q] = pidsOf(2), A = iceBot(g, [p]), B = iceBot(g, [q], { react: 30, chip: false, patience: 20 }); play(g, meta, () => ({ ...A(), ...B() })); const r = g.result(); a += r.scores[p]; b += r.scores[q]; }
    assert.ok(a > b, `${d}: ${a} vs ${b}`);
  }
});

test('nobody plays: a tie at 0 by the clock; same seed, same match; meta', () => {
  const g = makeGame(game, 3, 2); play(g, meta); const r = checkRanked(g, 3); assert.equal(r.order.length, 1);
  const run = () => { const g2 = makeGame(game, 4, 9, 'hard'); play(g2, meta, iceBot(g2, pidsOf(4))); return JSON.stringify(g2.result()); };
  assert.equal(run(), run());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});
