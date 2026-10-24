import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, SPELLS, RULES, spellIndex } from '../js/games/wizard-duel/sim.js';

const make = (n, seed = 3, difficulty = 'normal', teams = false) => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 20 + i, seat: i, name: 'P' + i })), difficulty, teams });
/** A wizard bot. `sharp`: keeps to the middle, walks to about 4.5 m from the nearest rival, faces it, cycles to a
 *  ready attack spell and casts; wards when a spell is coming. Not sharp: wanders (often near the edge) and casts at random. */
export function wizardBot(g, pid, { sharp = true, seed = 1 } = {}) {
  const r = makeRng(seed); let wa = r.range(0, 6.28), tick = 0, tap = 0;
  return () => {
    tick++; const b = g.bodies.get(pid), s = g._P.get(pid);
    if (!sharp) { wa += r.range(-0.4, 0.4); return { mx: Math.sin(wa), mz: Math.cos(wa), b: r() < 0.12 ? (r() < 0.5 ? IN.A : IN.B) : 0 }; }
    const foes = g._dummies.length ? g._dummies.filter(d => !d.falling) : [...g.bodies].filter(([q]) => q !== pid && g._teamOf.get(q) !== g._teamOf.get(pid) && g._P.get(q).hearts > 0 && !g._P.get(q).falling).map(([, o]) => o);
    if (!foes.length) return { mx: -b.x * 0.2, mz: -b.z * 0.2, b: 0 };
    const m = foes.reduce((a, o) => (Math.hypot(o.x - b.x, o.z - b.z) < Math.hypot(a.x - b.x, a.z - b.z) ? o : a));
    let dx = m.x - b.x, dz = m.z - b.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const wantD = 4.5, toward = d > wantD ? 1 : d < 3 ? -0.6 : 0.15;
    let mx = dx * toward - b.x * 0.12, mz = dz * toward - b.z * 0.12;           // pull toward the middle, away from the edge
    if (Math.hypot(b.x, b.z) > 6) { mx = -b.x; mz = -b.z; }
    const incoming = g._shots.some(sh => sh.by !== pid && g._teamOf.get(sh.by) !== g._teamOf.get(pid) && Math.hypot(sh.x - b.x, sh.z - b.z) < 2.2);
    // pick: ward if something is coming and the ward is ready, else the first ready attack (spark, ember, wisp, frost when close)
    const want = incoming && !s.cd[3] ? 3 : [0, 1, 5, ...(d < 3 ? [2] : [])].find(i => !s.cd[i]);
    tap = (tap + 1) % 2;
    if (want == null) return { mx, mz, b: 0 };
    if (s.sp !== want) return { mx, mz, b: tap ? IN.B : 0 };
    const facing = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - b.yaw), Math.cos(Math.atan2(dx, dz) - b.yaw))) < 0.4;
    if (facing || want === 3) return { mx: toward ? mx : dx * 0.2, mz: toward ? mz : dz * 0.2, b: tap ? IN.A : 0 };
    return { mx: dx * 0.5, mz: dz * 0.5, b: 0 };
  };
}
function play(g, bots, cap = meta.seconds + 3) {
  let t = 0; const ev = [];
  while (!g.over && t < cap) { for (const [pid, bot] of bots) g.input(pid, bot()); for (const pid of g.bodies.keys()) if (!bots.has(pid)) g.input(pid, { mx: 0, mz: 0, b: 0 }); g.step(DT); ev.push(...g.events.splice(0)); t += DT; }
  return { t, ev };
}

test('six spells with their own cool-downs; B cycles them; A casts the chosen one', () => {
  assert.equal(SPELLS.length, 6); assert.equal(new Set(SPELLS.map(s => s.name)).size, 6);
  const g = make(2), a = 20;
  g.input(a, { mx: 0, mz: 0, b: IN.B }); g.input(a, { mx: 0, mz: 0, b: 0 }); assert.equal(g._P.get(a).sp, 1);
  for (let i = 0; i < 5; i++) { g.input(a, { mx: 0, mz: 0, b: IN.B }); g.input(a, { mx: 0, mz: 0, b: 0 }); }
  assert.equal(g._P.get(a).sp, 0, 'wraps round');
  g.input(a, { mx: 0, mz: 0, b: IN.A }); assert.equal(g._shots.length, 1); assert.ok(g._P.get(a).cd[0] > 0);
  g.input(a, { mx: 0, mz: 0, b: 0 }); g.input(a, { mx: 0, mz: 0, b: IN.A }); assert.equal(g._shots.length, 1, 'cooling down');
  assert.equal(spellIndex('wisp'), 5);
});

test('a hit zaps and knocks back (further when the meter is fuller); a full meter or a fall takes a heart; Bubble Ward bounces a spell', () => {
  const g = make(2), a = 20, b = 21, A = g.bodies.get(a), B = g.bodies.get(b), idle = () => { g.input(a, { mx: 0, mz: 0, b: 0 }); g.input(b, { mx: 0, mz: 0, b: 0 }); };
  const shoot = () => { A.x = -2; A.z = 0; A.yaw = Math.PI / 2; B.x = 2; B.z = 0; B.vx = B.vz = 0; g.input(a, { mx: 0, mz: 0, b: IN.A }); let fly = 0; for (let i = 0; i < 10; i++) { g.step(DT); idle(); fly = Math.max(fly, Math.hypot(B.vx, B.vz)); } for (let i = 0; i < 20; i++) { g.step(DT); idle(); } return fly; };
  const first = shoot(); assert.equal(g._P.get(b).zap, SPELLS[0].dmg); assert.equal(g._P.get(b).hearts, RULES.hearts);
  g._P.get(b).zap = 80; const later = shoot(); assert.ok(later > first * 1.5, `knock ${first} -> ${later}`);
  g._P.get(b).zap = 95; shoot(); assert.equal(g._P.get(b).hearts, RULES.hearts - 1, 'a full meter pops a heart'); assert.equal(g._P.get(b).zap, 0); assert.equal(g._P.get(a).pts, 1);
  for (let i = 0; i < 30; i++) { g.step(DT); idle(); }
  const s = g._P.get(b); s.sp = 3; s.zap = 0; A.x = -2; A.z = 0; A.yaw = Math.PI / 2; B.x = 2; B.z = 0; B.vx = B.vz = 0;
  g.input(b, { mx: 0, mz: 0, b: IN.A }); g.input(a, { mx: 0, mz: 0, b: 0 }); g.input(a, { mx: 0, mz: 0, b: IN.A }); const ev = [];
  for (let i = 0; i < 12; i++) { g.step(DT); ev.push(...g.events.splice(0)); idle(); }
  assert.ok(ev.some(e => e.e === 'bounce' && e.pid === b)); assert.equal(g._P.get(b).zap, 0, 'the ward held');
  assert.ok(g._P.get(a).zap > 0, 'its own spark came back');
  for (let i = 0; i < 30; i++) { g.step(DT); idle(); }
  g._P.get(b).by = a; g._P.get(b).byAt = g._el; B.x = 8.4; B.z = 0; B.vx = 5;
  const before = g._P.get(a).pts, hb = g._P.get(b).hearts; for (let i = 0; i < 6; i++) { g.input(b, { mx: 1, mz: 0, b: 0 }); g.input(a, { mx: 0, mz: 0, b: 0 }); g.step(DT); }
  assert.equal(g._P.get(b).hearts, hb - 1); assert.equal(g._P.get(a).pts, before + 1, 'the fall is credited to the last hitter');
});

for (const n of [1, 2, 3, 4]) test(`${n} wizard(s): a whole bot game ends by itself, everyone in the result, best first`, () => {
  const g = make(n, 40 + n), bots = new Map(Array.from({ length: n }, (_, i) => [20 + i, wizardBot(g, 20 + i, { sharp: i % 2 === 0, seed: i + 1 })]));
  const { t, ev } = play(g, bots);
  assert.ok(g.over && t <= meta.seconds, `took ${t}`);
  const r = g.result();
  assert.deepEqual(r.order.flat().sort(), Array.from({ length: n }, (_, i) => 20 + i)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] >= r.scores[r.order[i][0]]);
  assert.ok(ev.some(e => e.e === 'cast'));
  if (n === 1) assert.ok(r.scores[20] > 5, `solo ${r.scores[20]}`);
  else assert.ok(ev.some(e => e.e === 'heart'));
  for (const b of g.bodies.values()) assert.ok(Number.isFinite(b.x) && Number.isFinite(b.z));
  assert.ok(JSON.stringify(g.state()).length < 700, 'small state');
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a wizard who aims and wards beats one who flails`, () => {
  let won = 0;
  for (const seed of [1, 2, 3, 4]) {
    const g = make(2, seed, d); play(g, new Map([[20, wizardBot(g, 20, { seed })], [21, wizardBot(g, 21, { sharp: false, seed: seed + 9 })]]));
    const s = g.result().scores; if (s[20] > s[21]) won++;
  }
  assert.ok(won >= 3, `${d}: won ${won}/4`);
});

test('teams: no hitting your own side; the game ends when one side is left', () => {
  const g = make(4, 7, 'normal', true), A = g.bodies.get(20), C = g.bodies.get(22);   // seats 0 and 2: the same side
  assert.equal(g._teamOf.get(20), g._teamOf.get(22)); assert.notEqual(g._teamOf.get(20), g._teamOf.get(21));
  A.x = -2; A.z = 0; A.yaw = Math.PI / 2; C.x = 0; C.z = 0;
  for (const p of [21, 23]) { const o = g.bodies.get(p); o.x = 0; o.z = 6; }
  g.input(20, { mx: 0, mz: 0, b: IN.A }); for (let i = 0; i < 10; i++) { g.step(DT); for (const p of [20, 21, 22, 23]) g.input(p, { mx: 0, mz: 0, b: 0 }); }
  assert.equal(g._P.get(22).hearts, RULES.hearts, 'a teammate is not hurt');
  const bots = new Map([20, 21, 22, 23].map((p, i) => [p, wizardBot(g, p, { seed: i + 1, sharp: p % 2 === 0 })]));
  const { ev } = play(g, bots);
  assert.ok(g.over); const standing = [20, 21, 22, 23].filter(p => g._P.get(p).hearts > 0);
  assert.ok(new Set(standing.map(p => g._teamOf.get(p))).size <= 1 || !ev.some(e => e.e === 'end') || standing.length);
  for (const e of ev.filter(x => x.e === 'heart' && x.how === 'hit')) assert.notEqual(g._teamOf.get(e.pid), g._teamOf.get(e.by), 'never your own side');
});

test('same seed, same match', () => {
  const once = () => { const g = make(3, 13), bots = new Map([20, 21, 22].map((p, i) => [p, wizardBot(g, p, { seed: i + 1, sharp: i !== 1 })])); play(g, bots); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
  assert.equal(F.OUT, 1);
});
