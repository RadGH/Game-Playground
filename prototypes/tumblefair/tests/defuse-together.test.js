import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, makeModule, moduleKinds, solve, KINDS, RULES, WORD_PAIRS } from '../js/games/defuse-together/sim.js';

// Round 12 rebuild: every module is the same lookup ("clue -> cut the COLOUR wire") and the same tap (cut a wire).
const DT = 0.05;
const make = (n, seed = 3) => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 10 + i, seat: i, name: 'P' + i })), difficulty: 'normal' });
const pids = n => Array.from({ length: n }, (_, i) => 10 + i);
const step = (g, s = 1) => { for (let i = 0; i < s / DT; i++) g.step(DT); return g.events.splice(0); };
/** The team: every reader's lines put together, the holder does what they say. */
const solveNow = g => solve(g.state().dev, [...g.pages[g.mi].values()].flat());
function checkResult(g, n) {
  const r = g.result();
  assert.equal(r.order.length, 1); assert.deepEqual([...r.order[0]].sort(), pids(n), 'every player exactly once, one group');
  assert.equal(Object.keys(r.scores).length, n); assert.equal(typeof r.coop.success, 'boolean'); assert.equal(r.unit, meta.unit);
  return r;
}

test('every clue kind: exactly one book line answers it, the wire is on the device, nothing is decided without the book', () => {
  for (const solo of [false, true]) for (const kind of KINDS) for (let s = 1; s < 150; s++) {
    const m = makeModule(makeRng(s * 31 + KINDS.indexOf(kind)), kind, solo);
    const acts = solve(m.dev, m.lines);
    assert.deepEqual(acts, [['cut', m.ans]], `${kind} ${s} solvable`);
    assert.equal(m.lines.filter(l => l.v === m.dev.v).length, 1, 'one line has the clue');
    assert.equal(new Set(m.lines.map(l => l.v)).size, m.lines.length, 'clues in a book never repeat');
    assert.equal(new Set(m.dev.w).size, m.dev.w.length, 'wire colours on a device never repeat');
    assert.ok(m.lines.every(l => m.dev.w.includes(l.col)), 'every line names a wire that is really there');
    assert.equal(m.dev.w.length, solo ? RULES.wires.solo : RULES.wires.team);
    assert.equal(m.lines.length, solo ? RULES.lines.solo : RULES.lines.team);
    if (kind === 'word') {
      const pair = WORD_PAIRS.find(p => p.includes(m.dev.v)), twin = m.lines.find(l => l.v !== m.dev.v && pair.includes(l.v));
      assert.ok(twin, 'the look-alike spelling is in the book too'); assert.notEqual(twin.col, m.lines.find(l => l.v === m.dev.v).col, 'and points at a different wire');
    }
  }
});

test('module order: a light first, every kind shows up, the near-twin words come last', () => {
  for (let s = 1; s < 100; s++) {
    const k = moduleKinds(makeRng(s), RULES.modules.team);
    assert.equal(k.length, RULES.modules.team); assert.equal(k[0], 'light');
    for (const kind of KINDS) assert.ok(k.includes(kind), `${kind} in ${k}`);
    assert.equal(k.indexOf('word'), k.length - 1);
  }
});

for (const n of [2, 3, 4]) test(`${n} players: the device moves round, the book is split so readers each hold different lines`, () => {
  const g = make(n, 40 + n);
  g.mods.forEach((m, i) => {
    const op = pids(n)[i % n], pg = g.pages[i];
    assert.ok(!pg.has(op), 'the holder has no page');
    const all = [...pg.values()].flat(); assert.equal(all.length, m.lines.length, 'every line dealt once');
    if (n >= 3) assert.ok([...pg.values()].every(l => l.length > 0 && l.length < m.lines.length), 'nobody holds the whole book');
  });
  assert.equal(g.mods.length, RULES.modules.team);
  assert.equal(g.priv(10).role, 'op'); assert.equal(g.priv(11).role, 'read'); assert.ok(g.priv(11).lines.length > 0); assert.equal(g.priv(10).lines.length, 0);
});

test('only the holder can cut; a wrong wire burns the fuse; a cut wire cannot be cut again', () => {
  const g = make(3, 7), st = g.state(), acts = solveNow(g);
  const f0 = g.fuse; g.act(11, 'cut', acts[0][1]); assert.deepEqual(g.state().dev, st.dev, 'a reader cannot act');
  const wrong = st.dev.w.findIndex((_, i) => i !== acts[0][1]);
  g.act(10, 'cut', wrong); g.act(10, 'cut', wrong);
  const ev = g.events.splice(0);
  assert.equal(ev.filter(e => e.e === 'oops').length, 1); assert.ok(g.fuse <= f0 - RULES.penalty.team + 1e-9); assert.equal(g.state().mistakes, 1);
  for (const bad of [-1, 9, 1.5, 'x', null]) g.act(10, 'cut', bad);
  assert.equal(g.state().mistakes, 1);
  g.act(10, 'cut', acts[0][1]); assert.ok(g.events.some(e => e.e === 'defused' && e.line != null && e.line !== 10), 'the reader who had the line is named');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a team that reads its lines out cuts every wire and wins early`, () => {
  for (let s = 0; s < 8; s++) {
    const g = make(n, 100 + s * 13 + n); let guard = 0;
    while (!g.over && guard++ < 200) {
      step(g, 2);                                                       // two seconds of talking per wire
      if (g.over || g.state().phase !== 'go') continue;
      const acts = solveNow(g); assert.ok(acts, 'the lines decide it');
      for (const [a, d] of acts) g.act(g.state().op, a, d);
    }
    const r = checkResult(g, n);
    assert.equal(r.coop.success, true); assert.equal(g.state().mistakes, 0); assert.ok(g.fuse > 0);
    if (n === 1) assert.equal(r.scores[10], RULES.points.solo * RULES.modules.solo);
    else assert.ok(Object.values(r.scores).every(v => v > 0), 'everyone helped');
  }
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): nobody touching it = it blows at the fuse, the team loses`, () => {
  const g = make(n, 60 + n); let t = 0;
  while (!g.over && t < meta.seconds) { g.step(DT); t += DT; }
  assert.ok(g.over); assert.ok(t <= RULES.fuse + 0.1 && RULES.fuse < meta.seconds);
  assert.ok(g.events.some(e => e.e === 'boom'));
  const r = checkResult(g, n); assert.equal(r.coop.success, false); assert.ok(Object.values(r.scores).every(v => v === 0));
});

test('guessing wildly burns the fuse down fast', () => {
  const g = make(2, 9); let k = 0;
  while (!g.over && k < 400) { const st = g.state(); if (st.phase === 'go') g.act(st.op, 'cut', k % st.dev.w.length); g.step(DT); k++; }
  assert.ok(g.over); assert.ok(k < 400, 'ends in well under 20 s');
});

test('same seed, same game; the state stays small', () => {
  const a = make(3, 21), b = make(3, 21);
  assert.deepEqual(a.mods, b.mods); assert.deepEqual(a.init(), b.init());
  assert.ok(JSON.stringify(a.state()).length < 400);
});
