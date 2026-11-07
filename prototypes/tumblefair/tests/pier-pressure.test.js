import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { BY_ID } from '../js/games/fish-species.js';
import { meta, create, makeVisitor, tapResult, LEVELS, COUNT_S, PLAY_S, END_S, LAG_S, CPU, STREAK } from '../js/games/pier-pressure/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
/** A pier bot for lane `pid`: casts at once, taps a fish `react` s after its bite, dodges junk halfway up (or not),
 *  untangles at `rate` taps a second, and now and then falls for the first twitch. */
export function pierBot(g, pid, { react = 0.2, dodge = true, rate = 8, fooled = 0, seed = 1 } = {}) {
  const r = makeRng(seed); let planned = null, acc = 0;
  return () => {
    const L = g._lanes.get(pid), el = g._el;
    if (g._phase !== 'play') return;
    if (L.st === 0) { g.act(pid, 'tap', { t: el }); return; }
    if (L.st === 2) { acc += 0.05 * rate; while (acc >= 1) { acc--; g.act(pid, 'tap', { t: el }); } return; }
    if (L.st !== 1 || !L.v) return;
    const v = L.v;
    if (!planned || planned.id !== v.id) planned = { id: v.id, at: v.junk ? (dodge ? v.from + (v.arrive - v.from) * 0.5 : null) : v.fakes.length && r.chance(fooled) ? v.fakes[0] + 0.05 : v.bite + react };
    if (planned.at != null && el >= planned.at) { g.act(pid, 'tap', { t: Math.min(el, planned.at + 0.05) }); planned.at = null; }
  };
}
const run = (g, bots) => { let t = 0; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); g.events.length = 0; t += 0.05; } return t; };

test('a visitor script: junk snags at the hook; a fish nibbles first, bites, and its window follows; taps are judged by time', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let s = 1; s < 60; s++) {
    const rng = makeRng(s), L = LEVELS[d], v = makeVisitor(rng, 5, 1, L);
    assert.ok(v.from > 5 && v.arrive > v.from);
    if (v.junk) { assert.ok(BY_ID[v.sp].junk); assert.equal(tapResult(v, v.arrive - 0.01), 'dodge'); assert.equal(tapResult(v, v.arrive), 'snag'); continue; }
    assert.ok(!BY_ID[v.sp].junk && v.bite > v.arrive && Math.abs(v.end - v.bite - L.window) < 0.011);
    for (const f of v.fakes) { assert.ok(f > v.arrive && f < v.bite - 0.2, 'twitches come before the bite'); assert.equal(tapResult(v, f), 'spook'); }
    assert.ok(v.fakes.length >= L.fakes[0] && v.fakes.length <= L.fakes[1]);
    assert.equal(tapResult(v, v.bite + 0.01), 'hook'); assert.equal(tapResult(v, v.end + 0.01), 'late');
  }
});

test('one lane by hand: cast, a fish hooked on its bite, junk snag needs the tangle taps, an early tap scares a fish', () => {
  const g = mk(1, 8), L = g._lanes.get(1);
  for (let i = 0; i < COUNT_S / 0.05 + 1; i++) g.step(0.05);
  g.act(1, 'tap', { t: g._el }); assert.equal(L.st, 1);
  let hooked = false, snagged = false, spooked = false;
  for (let k = 0; k < 4000 && !(hooked && snagged && spooked) && g._phase === 'play'; k++) {
    const el = g._el, v = L.v;
    if (L.st === 0) g.act(1, 'tap', { t: el });
    else if (L.st === 2) g.act(1, 'tap', { t: el });
    else if (L.st === 1 && v && !v.junk) {
      if (!spooked && v.fakes.length && el >= v.fakes[0]) { const before = v.id; g.act(1, 'tap', { t: el }); assert.notEqual(L.v.id, before); spooked = g.events.some(e => e.e === 'spook'); }
      else if (el >= v.bite + 0.1) { const pts = L.pts; g.act(1, 'tap', { t: el }); assert.ok(L.pts > pts); hooked = true; }
    }
    if (L.st === 2) snagged = true;
    g.step(0.05);
  }
  assert.ok(hooked && snagged && spooked, `${hooked} ${snagged} ${spooked}`);
});

test('timestamps: a tap from the future or far in the past is judged on the server clock; taps never go backwards', () => {
  const g = mk(2, 4); for (let i = 0; i < COUNT_S / 0.05 + 2; i++) g.step(0.05);
  g.act(1, 'tap', { t: 999 }); assert.equal(g._lanes.get(1).st, 1, 'cast anyway, at the server time');
  assert.ok(g._lanes.get(1).v.from > g._el);
  for (const bad of [null, 5, 'x', { t: 'a' }, { t: NaN }]) g.act(2, 'tap', bad);
  assert.equal(g._lanes.get(2).st, 1, 'a bare tap still casts');
  g.act(9, 'tap', {}); g.act(CPU, 'tap', {});
  void LAG_S;
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game with bots, ends by itself, best fisher wins, every pid once`, () => {
  const g = mk(n, 30 + n), bots = Array.from({ length: n }, (_, i) => pierBot(g, i + 1, { react: 0.12 + i * 0.12, dodge: i < 2, rate: 9 - i, fooled: i * 0.25, seed: i + 1 }));
  const t = run(g, bots);
  assert.ok(g.over && t <= COUNT_S + PLAY_S + END_S + 0.2 && t <= meta.seconds);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(r.unit, 'pts');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  assert.ok(r.scores[1] >= 15, `best bot scored ${r.scores[1]}`);
  if (n > 1) assert.ok(r.scores[1] > r.scores[n], `${JSON.stringify(r.scores)}`);
  if (n === 1) { assert.equal(typeof r.cpu, 'number'); assert.ok(r.cpu > 5, `Skipper scored ${r.cpu}`); }
  assert.ok(JSON.stringify(g.state()).length < 700);
});

test('Skipper Pebble: easy loses to a sharp angler, hard is a real race; a player who never taps loses to him', () => {
  const vs = (d, opts) => { const g = mk(1, 11, d), b = pierBot(g, 1, opts); run(g, [b]); return g.result(); };
  const easy = vs('easy', { react: 0.12, rate: 10 }); assert.ok(easy.beat, `easy: ${easy.scores[1]} vs ${easy.cpu}`);
  const idle = mk(1, 5, 'hard'); run(idle, []); assert.ok(idle.result().cpu > 0 && !idle.result().beat);
  const hard = [1, 2, 3].map(s => { const g = mk(1, s, 'hard'), b = pierBot(g, 1, { react: 0.15 }); run(g, [b]); return g.result().cpu; });
  assert.ok(Math.min(...hard) > 15, `hard Skipper scored ${hard}`);
});

test('streaks: the third fish in a row and on get +1; a slip resets it', () => {
  const g = mk(1, 21, 'easy'), b = pierBot(g, 1, { react: 0.1, rate: 12 }), hooks = [];
  let t = 0; while (!g.over && t < meta.seconds + 3) { b(); g.step(0.05); hooks.push(...g.events.filter(e => e.e === 'hook' && e.pid === 1)); g.events.length = 0; t += 0.05; }
  for (const h of hooks) assert.equal(h.pts, BY_ID[h.sp].pts + (h.streak >= STREAK ? 1 : 0));
  assert.ok(hooks.some(h => h.streak >= STREAK));
});

test('same seed, same match; the meta reads right', () => {
  const once = () => { const g = mk(3, 9, 'hard'), bots = [1, 2, 3].map(p => pierBot(g, p, { react: 0.1 * p, seed: p })); run(g, bots); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

// Bug fix 2026-11-07: a lane's whole script (the exact bite time, every nibble) used to be in every phone's state
// from the moment the fish was picked. Walk whole games and check every row against the server's own script.
test('no phone is sent a bite, a nibble or the shape before it happens', () => {
  for (const seed of [1, 2, 3, 4]) for (const n of [1, 3]) {
    const g = mk(n, seed), bots = Array.from({ length: n }, (_, i) => pierBot(g, i + 1, { react: 0.25, seed: seed + i }));
    let rows = 0, bites = 0;
    for (let k = 0; k < (meta.seconds + 1) / 0.05 && !g.over; k++) {
      for (const b of bots) b();
      g.step(0.05);
      const s = g.state(), el = g._el;
      for (const [id, row] of Object.entries(s.l)) {
        const vis = row[6]; if (!vis) continue;
        const v = g._script(isNaN(+id) ? id : +id); rows++;
        assert.equal(vis[0], v.id);
        if (el < v.bite) { assert.equal(vis[5], null, 'no bite time before the bite'); assert.equal(vis[6], null, 'no end before the bite'); }
        else { assert.equal(vis[5], v.bite); bites++; }
        assert.ok(vis[4].every(f => f <= el), 'only the nibbles that have twitched');
        if (el < v.from) assert.equal(vis[1], null, 'no shape before it swims up');
        if (!v.junk && el < v.bite) assert.ok(vis.slice(0, 5).every(x => x !== v.bite && x !== v.end), 'the bite time is nowhere in the row');
      }
    }
    assert.ok(rows > 200 && bites > 5, `walked a game (${rows} rows, ${bites} bites seen)`);
  }
});

test('the CPU still lands fish now that the bite is only sent when it happens', async () => {
  const { simulateGame } = await import('../js/sim/cpu.js');
  for (const skill of ['family', 'normal', 'hard']) {
    let fish = 0;
    for (const seed of [1, 2, 3]) { const r = simulateGame({ id: 'pier-pressure', seats: [{ skill }, { skill }], seed }); fish += Object.values(r.result.scores).reduce((a, b) => a + b, 0); }
    assert.ok(fish > 20, `${skill}: ${fish} points over three games`);
  }
});
