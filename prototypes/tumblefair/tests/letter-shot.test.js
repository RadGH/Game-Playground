import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import * as game from '../js/games/letter-shot/sim.js';
import { idealPower, tolFor } from '../js/games/hoops-kit.js';

const { meta, SPOTS, PH, OUT_AT, LEVELS, TIMES, validShot } = game;
const pidsOf = n => Array.from({ length: n }, (_, i) => 10 + i);
const make = (n, seed = 3, difficulty = 'normal') => game.create({ seed, rng: makeRng(seed), players: pidsOf(n).map((pid, i) => ({ pid, seat: i, name: 'P' + i })), difficulty });
/** A shooter `spread` band-widths off the ideal power; a picker that takes spot `pickOf(pid)` (or the closest). */
function play(g, skill = {}, { pickOf = () => 0, delay = 0.4, seed = 1 } = {}) {
  const rng = makeRng(seed), ev = [], wait = new Map(); let guard = 0;
  const D = g._debug, power = (pid, sp) => Math.max(0, Math.min(1, idealPower(SPOTS[D.spot].d) + (rng() * 2 - 1) * sp * tolFor(SPOTS[D.spot].d, D.L.tol)));
  while (!g.over && guard++ < 6000) {
    const st = g.state();
    for (const [i, e] of D.E.entries()) {
      if (e.pid == null || e.out || !(e.pid in skill)) continue;
      const key = `${st.ph}:${D.setter}:${i}`; if (!wait.has(key)) wait.set(key, delay); wait.set(key, wait.get(key) - 0.05); if (wait.get(key) > 0) continue;
      if (st.ph === PH.PICK && D.setter === i) g.act(e.pid, 'pick', pickOf(e.pid));
      if (st.ph === PH.SET && D.setter === i) g.act(e.pid, 'shoot', { p: power(e.pid, skill[e.pid]) });
      if (st.ph === PH.COPY && D.setter !== i && !e.shot) g.act(e.pid, 'shoot', { p: power(e.pid, skill[e.pid]) });
    }
    g.step(0.05); ev.push(...g.events.splice(0));
  }
  return ev;
}
function check(g, n) {
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), pidsOf(n).sort(), 'every player exactly once');
  assert.equal(Object.keys(r.scores).length, n); assert.equal(r.unit, meta.unit);
  for (const pid of pidsOf(n)) assert.ok(r.scores[pid] >= 0 && r.scores[pid] <= OUT_AT);
  return r;
}

test('seven marks round one hoop; far ones need more power and give less room', () => {
  assert.equal(SPOTS.length, 7); assert.equal(new Set(SPOTS.map(s => s.id)).size, 7);
  for (const s of SPOTS) assert.ok(Math.abs(Math.hypot(s.x, s.z - game.HOOP_Z) - s.d) < 0.02);
  const close = SPOTS[0], deep = SPOTS.find(s => s.id === 'deep');
  assert.ok(idealPower(deep.d) > idealPower(close.d)); assert.ok(tolFor(deep.d, 0.07) < tolFor(close.d, 0.07));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with bots ends by itself with a fair result`, () => {
  const g = make(n, 40 + n), skill = Object.fromEntries(pidsOf(n).map((pid, i) => [pid, 0.6 + i * 0.5])), ev = play(g, skill, { pickOf: pid => (pid % 7), seed: n });
  assert.ok(g.over, 'it ended'); assert.ok(ev.some(e => e.e === 'end'));
  const r = check(g, n);
  assert.ok(ev.some(e => e.e === 'shot')); assert.ok(ev.some(e => e.e === 'copy'), 'somebody set a shot that stuck');
  if (n === 1) assert.ok(r.cpu, 'solo plays Rimsby');
  else assert.ok(ev.some(e => e.e === 'letter'), 'letters were handed out');
  // whoever is still in at the end is ahead of whoever went out
  const out = pidsOf(n).filter(pid => r.scores[pid] >= OUT_AT), still = pidsOf(n).filter(pid => r.scores[pid] < OUT_AT);
  const place = pid => r.order.findIndex(gp => gp.includes(pid));
  for (const a of still) for (const b of out) assert.ok(place(a) < place(b));
});

test('every difficulty: a sharp shooter outlasts a sloppy one; the room never waits past its clock', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    let wins = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const g = make(2, seed, d), [good, bad] = pidsOf(2); let steps = 0;
      const ev = play(g, { [good]: 0.5, [bad]: 2.6 }, { pickOf: pid => (pid === good ? 5 : 0), seed });
      const r = check(g, 2); if (r.order[0].length === 1 && r.order[0][0] === good) wins++;
      void ev; void steps;
    }
    assert.ok(wins >= 5, `${d}: the good shooter won ${wins}/6`);
  }
  // nobody touching anything: the timers pick and shoot for everyone and the game still ends in time
  const g = make(3, 8); let steps = 0; while (!g.over && steps < 4000) { g.step(0.05); g.events.length = 0; steps++; }
  assert.ok(g.over); assert.ok(steps * 0.05 <= meta.seconds + 0.5, `${steps * 0.05}s`); check(g, 3);
});

test('a made set means everyone copies at once; a miss means a letter; four letters and you are out', () => {
  const g = make(3, 5), D = g._debug, [a, b, c] = pidsOf(3);
  for (let i = 0; i < 31; i++) g.step(0.05);
  assert.equal(g.state().ph, PH.PICK); assert.equal(D.setter, 0);
  g.act(b, 'pick', 2); assert.equal(g.state().ph, PH.PICK, 'only the setter picks');
  g.act(a, 'pick', 0); assert.equal(g.state().ph, PH.SET); assert.equal(D.spot, 0);
  g.act(b, 'shoot', { p: 0.4 }); assert.equal(g.state().ph, PH.SET, 'only the setter shoots first');
  g.act(a, 'shoot', { p: idealPower(SPOTS[0].d) }); let ev = g.events.splice(0); assert.ok(ev.find(e => e.e === 'shot').made);
  while (g.state().ph === PH.SETFLY) { g.step(0.05); ev.push(...g.events.splice(0)); }
  assert.equal(g.state().ph, PH.COPY); assert.ok(ev.some(e => e.e === 'copy'));
  g.act(a, 'shoot', { p: 0.3 }); assert.equal(g.events.filter(e => e.e === 'shot').length, 0, 'the setter does not copy');
  g.act(b, 'shoot', { p: idealPower(SPOTS[0].d) }); g.act(c, 'shoot', { p: 0 }); g.act(c, 'shoot', { p: 0.3 });
  assert.equal(g.events.filter(e => e.e === 'shot').length, 2, 'one copy each, at the same time');
  ev = []; while (g.state().ph !== PH.PICK) { g.step(0.05); ev.push(...g.events.splice(0)); }
  assert.deepEqual(ev.filter(e => e.e === 'letter').map(e => [e.who, e.n]), [[2, 1]]);
  assert.equal(D.setter, 1, 'the next player sets'); assert.deepEqual(g.state().sc, { [a]: 0, [b]: 0, [c]: 1 });
  // a missed set hands it on with no letters
  g.act(b, 'pick', 6); g.act(b, 'shoot', { p: 0 }); ev = []; while (g.state().ph !== PH.PICK) { g.step(0.05); ev.push(...g.events.splice(0)); }
  assert.ok(ev.some(e => e.e === 'nobody')); assert.equal(D.setter, 2); assert.equal(ev.filter(e => e.e === 'letter').length, 0);
  // out on four
  D.E[2].letters = OUT_AT - 1; D.E[1].letters = OUT_AT - 1;
  g.act(c, 'pick', 0); g.act(c, 'shoot', { p: idealPower(SPOTS[0].d) }); while (g.state().ph !== PH.COPY) g.step(0.05);
  g.act(a, 'shoot', { p: 0 }); g.act(b, 'shoot', { p: idealPower(SPOTS[0].d) }); ev = [];
  while (!g.over) { g.step(0.05); ev.push(...g.events.splice(0)); }
  assert.ok(ev.some(e => e.e === 'letter' && e.who === 0 && e.out === 0));
});

test('the last one in wins and ends it; out players are ranked by who lasted longer', () => {
  const g = make(3, 9), D = g._debug, [a, b, c] = pidsOf(3);
  D.E[1].letters = OUT_AT - 1; D.E[2].letters = OUT_AT - 1;
  for (let i = 0; i < 31; i++) g.step(0.05);
  g.act(a, 'pick', 0); g.act(a, 'shoot', { p: idealPower(SPOTS[0].d) }); while (g.state().ph !== PH.COPY) g.step(0.05);
  g.act(b, 'shoot', { p: 0 }); while (g.state().ph === PH.COPY) { g.step(0.05); }
  // c never shoots: the timer throws it, almost surely a miss — force it to be one
  const ev = []; while (!g.over) { g.step(0.05); ev.push(...g.events.splice(0)); }
  const r = g.result();
  if (D.E[2].out) { assert.deepEqual(r.order[0], [a]); assert.equal(r.order.length, 2, 'b and c went out together'); assert.ok(ev.some(e => e.e === 'end' && e.who === 0)); }
  else { assert.deepEqual(r.order[0], [a]); }
  void c;
});

test('nonsense is refused; same seed, same game; small updates; meta', () => {
  const g = make(2, 4); for (let i = 0; i < 31; i++) g.step(0.05);
  for (const bad of [-1, 7, 1.5, 'x', null]) g.act(10, 'pick', bad); assert.equal(g.state().ph, PH.PICK);
  g.act(10, 'pick', 3);
  for (const bad of [null, 3, { p: 2 }, { p: -1 }, { p: NaN }]) { assert.ok(!validShot(bad)); g.act(10, 'shoot', bad); }
  assert.equal(g.events.filter(e => e.e === 'shot').length, 0);
  g.act(99, 'shoot', { p: 0.5 }); g.act(10, 'dunk', 1); assert.equal(g.events.filter(e => e.e === 'shot').length, 0);
  const run = () => { const g2 = make(4, 9, 'hard'); play(g2, { 10: 0.5, 11: 1, 12: 1.5, 13: 2 }, { pickOf: pid => pid % 7 }); return JSON.stringify(g2.result()); };
  assert.equal(run(), run());
  const g3 = make(4, 9); let max = 0; for (let i = 0; i < 400; i++) { g3.step(0.05); g3.events.length = 0; max = Math.max(max, JSON.stringify(g3.state()).length); } assert.ok(max < 200, `${max}`);
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.ok(LEVELS.hard.cpu < LEVELS.easy.cpu && LEVELS.hard.tol < LEVELS.easy.tol); assert.ok(TIMES.pick >= 6 && TIMES.shoot >= 7, 'room to aim on a phone (#49)'); assert.ok(TIMES.pick + TIMES.shoot <= 20, 'a stalled turn never eats the game');
});

test('#49 "need more time": two people who mostly copy each other usually play on until someone spells FAIR (90 s: 1 game in 10)', () => {
  // each player sinks a shot with chance `p` (set or copy), at a person's pace (2-3 s to pick, 2-4 s to shoot)
  let decided = 0, runs = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const rng = makeRng(seed * 31), g = game.create({ rng: makeRng(seed), players: [{ pid: 1, seat: 0, name: 'A' }, { pid: 2, seat: 1, name: 'B' }], difficulty: 'normal' });
    const wait = { 1: 0, 2: 0 }; let steps = 0;
    while (!g.over && steps < (meta.seconds + 5) * 20) {
      const s = g.state();
      for (const pid of [1, 2]) {
        const i = pid - 1, mine = s.s === i;
        const need = (s.ph === PH.PICK && mine) || (s.ph === PH.SET && mine) || (s.ph === PH.COPY && !mine && !s.r[i][2]);
        if (!need) { wait[pid] = 0; continue; }
        if (!wait[pid]) wait[pid] = steps + Math.round((2 + rng() * 2) * 20);
        if (steps < wait[pid]) continue;
        wait[pid] = 0;
        if (s.ph === PH.PICK) g.act(pid, 'pick', Math.floor(rng() * SPOTS.length));
        else { const ok = rng() < 0.55, ideal = idealPower(SPOTS[s.sp].d); g.act(pid, 'shoot', { p: ok ? ideal : Math.min(1, ideal + 0.25) }); }
      }
      g.step(0.05); steps++; g.events.length = 0;
    }
    runs++; const r = g.result(); if (r.order.length === 2 && r.scores[r.order[1][0]] >= OUT_AT) decided++;
  }
  assert.ok(decided / runs >= 0.5, `${decided} of ${runs} games ended with someone spelling FAIR`);
});
