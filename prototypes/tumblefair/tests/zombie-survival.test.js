import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, shamblerBot, RULES, KINDS } from '../js/games/zombie-survival/sim.js';

const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i })), difficulty });
function run(g, drive, max = meta.seconds + 3) {
  let t = 0, k = 0; const ev = []; let big = 0;
  while (!g.over && t < max) { for (const pid of g.bodies.keys()) g.input(pid, drive(pid, k)); g.step(DT); big = Math.max(big, JSON.stringify(g.state()).length); ev.push(...g.events.splice(0)); t += DT; k++; }
  return { t, ev, big };
}
const idle = () => ({ mx: 0, mz: 0, b: 0 });
const zombie = (g, x, z, k = 0) => { g._zs.push({ id: 900 + g._zs.length, k, x, z, vx: 0, vz: 0, yaw: 0, hp: KINDS[k].hp, st: 'walk', t: 0, sp: 1, wob: 0 }); return g._zs[g._zs.length - 1]; };

test('A bonks the Shambler in front: two bonks flop a walker, four a Big one, and you score for each', () => {
  const g = mk(1, 4), A = g.bodies.get(1); g._zs.length = 0; A.x = 0; A.z = 0; A.yaw = 0;
  const z = zombie(g, 0, 1.5);
  g.input(1, { mx: 0, mz: 0, b: IN.A }); g.step(DT);
  assert.equal(z.hp, 1); assert.equal(z.st, 'stun'); assert.ok(z.vz > 2, 'knocked back');
  assert.ok(g.events.some(e => e.e === 'swing' && e.hit.includes(z.id)));
  for (let i = 0; i < 12; i++) { g.input(1, idle()); g.step(DT); }
  z.x = 0; z.z = 1.5; g.input(1, { mx: 0, mz: 0, b: IN.A }); g.step(DT);
  assert.equal(z.st, 'flop'); assert.equal(g._P.get(1).pts, RULES.pts.bonk * 2 + KINDS[0].flop);
  A.yaw = 0; const big = zombie(g, 1.4, 0.9, 1); let hits = 0;
  for (let i = 0; i < 80 && big.st !== 'flop'; i++) { big.x = 1.4; big.z = 0.9; g.input(1, { mx: 0, mz: 0, b: i % 2 ? 0 : IN.A }); g.step(DT); if (big.hp < KINDS[1].hp - hits) hits++; }
  assert.equal(big.st, 'flop'); assert.equal(hits, 4, 'the swing turned round to the Big one and took four');
});

test('half a second of hug downs you; a friend standing by picks you up in 2 s (+3); everyone down = the night is lost', () => {
  const g = mk(2, 5), A = g.bodies.get(1), B = g.bodies.get(2); g._zs.length = 0;
  A.x = 0; A.z = 0; B.x = 5; B.z = 0; zombie(g, 0, 0.6);
  g.input(1, idle()); g.input(2, idle()); g.step(DT);
  assert.ok(!g._P.get(1).down && (A.flags & F.SLOW), 'a hug starts: slowed, not down yet');
  for (let i = 0; i < Math.ceil(RULES.hugT / DT); i++) { g.input(1, idle()); g.input(2, idle()); g.step(DT); }
  assert.ok(g._P.get(1).down); assert.ok(A.flags & F.FROZEN);
  g._zs.length = 0;
  B.x = 0.9; B.z = 0;
  const ev = [];
  for (let i = 0; i < Math.ceil(RULES.revive / DT) + 2; i++) { g.input(1, { mx: 1, mz: 0, b: IN.A }); g.input(2, idle()); g.step(DT); ev.push(...g.events.splice(0)); }
  assert.ok(!g._P.get(1).down, 'back up'); assert.equal(g._P.get(2).revives, 1); assert.equal(g._P.get(2).pts, RULES.pts.revive);
  assert.ok(ev.some(e => e.e === 'up' && e.by === 2));
  g._down(1); g._down(2); g.step(DT);
  const r = (() => { while (!g.over) g.step(DT); return g.result(); })();
  assert.equal(r.coop.success, false); assert.deepEqual(r.order, [[1, 2]]);
});

test('B plants a barricade (three, one more every 15 s); Shamblers stop and chew through it', () => {
  const g = mk(1, 6), A = g.bodies.get(1); g._zs.length = 0; A.x = 0; A.z = 0; A.yaw = 0;
  g.input(1, { mx: 0, mz: 0, b: IN.B }); g.step(DT);
  assert.equal(g._bars.length, 1); assert.equal(g._P.get(1).bars, RULES.barricades - 1);
  const bar = g._bars[0]; assert.ok(Math.abs(bar.z - RULES.barAhead) < 0.01);
  for (const x of [-3, 3]) { A.x = x; g.input(1, idle()); g.step(DT); g.input(1, { mx: 0, mz: 0, b: IN.B }); g.step(DT); }
  A.x = 6; g.input(1, idle()); g.step(DT); g.input(1, { mx: 0, mz: 0, b: IN.B }); g.step(DT);
  assert.equal(g._bars.length, 3, 'only three to carry');
  A.x = 0; A.z = 6; const z = zombie(g, 0, -2); g._zs.splice(0, g._zs.length - 1);
  let chewed = false;
  for (let i = 0; i < 60; i++) { g.input(1, idle()); g.step(DT); if (z.st === 'chew') chewed = true; assert.ok(z.z < bar.z, 'held back'); }
  assert.ok(chewed && bar.hp < RULES.barHp);
});

test('solo: three hugs to spare, you get up by yourself; the fourth ends it', () => {
  const g = mk(1, 2); g._zs.length = 0;
  for (let i = 0; i < RULES.soloLives; i++) { g._down(1); for (let k = 0; k < 120 && g._P.get(1).down && !g.over; k++) { g.input(1, idle()); g.step(DT); } if (i < RULES.soloLives - 1) assert.ok(!g._P.get(1).down, 'up again'); }
  while (!g.over) { g.input(1, idle()); g.step(DT); }
  assert.equal(g.result().coop.success, false);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): sensible bots last until sunrise, the game ends by itself, everyone placed, small state`, () => {
  const g = mk(n, 20 + n), { t, ev, big } = run(g, (pid, k) => shamblerBot(g, pid, 1, k));
  assert.ok(g.over && t <= meta.seconds + 0.1, `took ${t}`);
  const r = g.result(); assert.equal(r.coop.success, true); assert.deepEqual(r.order, [[...g.bodies.keys()]]); assert.equal(r.unit, 'points');
  for (const s of Object.values(r.scores)) assert.ok(s > 5);
  assert.ok(ev.some(e => e.e === 'wave') && ev.some(e => e.e === 'flop'));
  for (const b of g.bodies.values()) assert.ok(Math.abs(b.x) <= meta.arena.hw && Math.abs(b.z) <= meta.arena.hd);
  for (const z of g._zs) assert.ok(Math.abs(z.x) <= meta.arena.hw && Math.abs(z.z) <= meta.arena.hd);
  assert.ok(big < 900, `state up to ${big} bytes`);
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a team that bonks, backs off and revives outlasts one that flails`, () => {
  let good = 0, bad = 0, gs = 0, bs = 0;
  for (const seed of [1, 2, 3, 4]) {
    const a = mk(2, seed, d), ra = run(a, (pid, k) => shamblerBot(a, pid, 1, k)); if (a.result().coop.success) good++; gs += ra.t;
    const b = mk(2, seed, d), rb = run(b, (pid, k) => shamblerBot(b, pid, 0, k)); if (b.result().coop.success) bad++; bs += rb.t;
  }
  assert.ok(good > bad && gs > bs, `${d}: good won ${good}, sloppy ${bad}`);
  // in one team, the careful player scores more than the flailing one
  const m = mk(2, 7, d); run(m, (pid, k) => shamblerBot(m, pid, pid === 1 ? 1 : 0, k));
  const r = m.result(); assert.ok(r.scores[1] > r.scores[2], JSON.stringify(r.scores));
});

test('harder nights are faster and busier; same seed and presses = same night', () => {
  assert.ok(RULES.speed.hard > RULES.speed.normal && RULES.speed.normal > RULES.speed.easy);
  assert.ok(RULES.every.hard < RULES.every.easy);
  const once = () => { const h = mk(3, 13); run(h, (pid, k) => shamblerBot(h, pid, pid === 2 ? 0 : 1, k)); return JSON.stringify(h.result()); };
  assert.equal(once(), once());
  assert.ok(meta.how.length >= 2 && meta.how.length <= 4); assert.match(meta.blurb, /!$/);
});
