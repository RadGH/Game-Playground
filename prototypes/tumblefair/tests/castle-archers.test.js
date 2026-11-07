import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { meta, create, aimAt, launch, stepArrow, goblinAt, makeGoblins, KINDS, LEVELS, COUNT_S, COOL_S, GATE_HP, archerAt, WALL_Y, GATE_X, A_MIN } from '../js/games/castle-archers/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
/** An archer bot: aims at the goblin nearest the gate (`sharp`: a solved arc; else a random-ish shot), every `every` s. */
export function archerBot(g, pid, { sharp = true, every = 0.7, wobble = 0, seed = 1 } = {}) {
  const r = makeRng(seed); let next = 0.2;
  return () => {
    if (g._phase !== 'play' || g._el < next || g._stats[pid].cool > 0) return;
    next = g._el + every;
    if (!sharp) { g.act(pid, 'shoot', { a: r.range(0.1, 0.9), p: r.range(0.3, 1) }); return; }
    const ids = [...g._live.keys()].map(id => g._goblins[id]).filter(gb => goblinAt(gb, g._el, g._level).x < 52);
    if (!ids.length) return;
    const gb = ids.sort((a, b) => goblinAt(a, g._el, g._level).x - goblinAt(b, g._el, g._level).x)[(pid - 1) % Math.min(2, ids.length)];
    const aim = aimAt(gb, g._posOf.get(pid), g._el, g._winds[g._waveOf(g._el)], g._level);
    if (aim) g.act(pid, 'shoot', { a: Math.max(A_MIN, Math.min(1.5, aim.a + (r() - 0.5) * wobble)), p: Math.max(0, Math.min(1, aim.p + (r() - 0.5) * wobble)) });
  };
}
const run = (g, bots) => { let t = 0; const ev = []; while (!g.over && t < meta.seconds + 3) { for (const b of bots) b(); g.step(0.05); ev.push(...g.events.splice(0)); t += 0.05; } return { t, ev }; };

test('an arrow flies on an arc; wind pushes it; goblins walk to the gate and kites fly', () => {
  const at = archerAt(0, 1), a = launch(0.5, 0.6, at), b = launch(0.5, 0.6, at);
  let peak = 0; while (a.y > 0) { stepArrow(a, 0, 1 / 60); stepArrow(b, 3, 1 / 60); peak = Math.max(peak, a.y); }
  assert.ok(peak > at.y + 2 && a.x > 15 && b.x > a.x + 1, `peak ${peak} x ${a.x} / ${b.x}`);
  const gobs = makeGoblins(makeRng(2), 2, LEVELS.normal);
  assert.ok(gobs.some(x => x.k === 'bruiser') && gobs.some(x => x.k === 'kite') && gobs.some(x => x.k === 'shield'));
  const k = gobs.find(x => x.k === 'kite'); assert.ok(goblinAt(k, k.t0 + 1, LEVELS.normal).y > 3);
  const gr = gobs[0]; assert.ok(goblinAt(gr, gr.t0 + 200, LEVELS.normal).x < 6, 'reaches the gate');
  assert.ok(makeGoblins(makeRng(2), 4, LEVELS.normal).length > makeGoblins(makeRng(2), 1, LEVELS.normal).length, 'more goblins for more archers');
  assert.equal(WALL_Y, 7);
});

for (const n of [1, 2, 3, 4]) test(`${n} archer(s): sharp bots hold the gate, the game ends by itself, everyone in the result`, () => {
  const g = mk(n, 40 + n), bots = Array.from({ length: n }, (_, i) => archerBot(g, i + 1, { seed: i + 1, every: 0.65 + i * 0.1, wobble: 0.02 }));
  const { t, ev } = run(g, bots);
  assert.ok(g.over && t < meta.seconds, `took ${t}`);
  const r = g.result();
  assert.equal(r.coop.success, true, `gate ${g._gate}`); assert.deepEqual(r.order, [Array.from({ length: n }, (_, i) => i + 1)]);
  assert.ok(Object.values(r.scores).reduce((a, b) => a + b, 0) >= g._goblins.length, 'every goblin was worth something');
  assert.ok(ev.some(e => e.e === 'down') && ev.some(e => e.e === 'wave' && e.w === 2));
  assert.ok(JSON.stringify(g.state()).length < 700, 'small state');
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: aimed arrows hold the gate, wild ones lose it`, () => {
  for (const seed of [1, 2]) {
    const good = mk(2, seed, d); run(good, [archerBot(good, 1, { seed: 1 }), archerBot(good, 2, { seed: 2 })]);
    const bad = mk(2, seed, d); run(bad, [archerBot(bad, 1, { sharp: false, seed: 1 }), archerBot(bad, 2, { sharp: false, seed: 2 })]);
    assert.equal(good.result().coop.success, true, `${d} good: gate ${good._gate}`);
    assert.equal(bad.result().coop.success, false, `${d} wild: gate ${bad._gate}`);
    const gs = good.result().scores, bs = bad.result().scores; assert.ok(gs[1] + gs[2] > bs[1] + bs[2]);
  }
});

test('a shield takes two hits; one arrow per cool-down; nonsense ignored; the gate falls if nobody shoots', () => {
  const g = mk(1, 9);
  for (let i = 0; i < COUNT_S / 0.05 + 2; i++) g.step(0.05);
  for (const bad of [null, {}, { a: 3, p: 0.5 }, { a: 0.3, p: 2 }, { a: 'x', p: 0.5 }]) g.act(1, 'shoot', bad);
  assert.equal(g._stats[1].shots, 0);
  g.act(1, 'shoot', { a: 0.3, p: 0.5 }); g.act(1, 'shoot', { a: 0.3, p: 0.5 }); assert.equal(g._stats[1].shots, 1);
  for (let i = 0; i < COOL_S / 0.05 + 1; i++) g.step(0.05);
  g.act(1, 'shoot', { a: 0.3, p: 0.5 }); assert.equal(g._stats[1].shots, 2);
  g.act(9, 'shoot', { a: 0.3, p: 0.5 }); assert.ok(!g._stats[9]);
  run(g, []); assert.equal(g.result().coop.success, false); assert.equal(g._gate, 0);
  assert.equal(KINDS.shield.hp, 2); assert.equal(GATE_HP, 100);
});

test('same seed, same goblins and the same result', () => {
  const once = () => { const g = mk(3, 13); run(g, [1, 2, 3].map(p => archerBot(g, p, { seed: p, wobble: 0.08 }))); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});

test('report #46: a goblin bashing the gate can still be shot — every kind, from every spot on the wall', () => {
  for (const n of [1, 4]) for (const k of Object.keys(KINDS)) for (let seat = 0; seat < n; seat++) {
    const g = mk(n, 5), pid = seat + 1;
    for (let i = 0; i < COUNT_S / 0.05 + 2; i++) g.step(0.05);
    // walk the game on until some goblin of this kind is at the gate (or plant one there)
    const gb = g._goblins.find(x => x.k === k) || g._goblins[0]; gb.k = k; gb.t0 = -1000;
    g._live.clear(); g._live.set(gb.id, { hp: KINDS[k].hp, shield: k === 'shield', atGate: false });
    assert.ok(goblinAt(gb, g._el, g._level).x <= GATE_X + KINDS[k].w / 2 + 1e-6, 'at the gate');
    const aim = aimAt(gb, g._posOf.get(pid), g._el, g._winds[g._waveOf(g._el)], g._level);
    assert.ok(aim, `${k}: seat ${seat} of ${n} has an aim at the gate`);
    assert.ok(aim.a >= A_MIN, 'inside the aim the phone allows');
    const before = g._live.get(gb.id).hp;
    g.act(pid, 'shoot', { a: aim.a, p: aim.p });
    let hit = false; for (let i = 0; i < 60 && !hit; i++) { g.step(0.05); hit = g.events.splice(0).some(e => (e.e === 'hit' || e.e === 'down') && e.id === gb.id); }
    assert.ok(hit, `${k}: seat ${seat} of ${n} hits the goblin at the gate (hp ${before})`);
  }
});

test('a downward shot is loosed over the front of the wall, a level or upward one from the archer', () => {
  const at = archerAt(0, 4);
  assert.equal(launch(0.4, 0.5, at).x, at.x);
  assert.ok(launch(-1.2, 0.2, at).x > GATE_X - 0.5, 'leans over the parapet');
});
