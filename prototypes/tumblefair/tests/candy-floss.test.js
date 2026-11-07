import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES, tubAt } from '../js/games/candy-floss/sim.js';

const make = (n, seed = 3) => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 30 + i, seat: i, name: 'P' + i })), difficulty: 'normal' });
function tick(g, inputs = {}) {
  for (const pid of g.bodies.keys()) g.input(pid, (typeof inputs === 'function' ? inputs(pid) : inputs[pid]) ?? { mx: 0, mz: 0, b: 0 });
  g.step(DT); return g.events.splice(0);
}
const toGo = g => { for (let i = 0; i < (RULES.countdown + 0.2) / DT; i++) tick(g); };
const toward = (b, x, z) => { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz) || 1; return d < 0.1 ? { mx: 0, mz: 0, b: 0 } : { mx: dx / d, mz: dz / d, b: 0 }; };

test('the machine spits puffs; walking into one grows your cloud; past 6 you get heavy', () => {
  const g = make(1); toGo(g);
  const [a] = g.bodies.keys(), A = g.bodies.get(a);
  for (let i = 0; i < 40; i++) tick(g);
  assert.ok(g.puffs.length >= 2, `${g.puffs.length} puffs`);
  g.puffs.push({ id: 900, x: A.x + 0.3, z: A.z, vx: 0, vz: 0, v: 3 }, { id: 901, x: A.x, z: A.z + 0.3, vx: 0, vz: 0, v: 4 });
  const ev = tick(g);
  assert.ok(ev.some(e => e.e === 'grab' && e.v === 3)); assert.ok(g.who(a).held >= 7); assert.ok(A.flags & F.CARRY);
});

test('your own tub banks it; someone else\'s does not', () => {
  const g = make(2); toGo(g);
  const [a, b] = g.bodies.keys(), A = g.bodies.get(a);
  g.who(a).held = 5; const t1 = tubAt(1); A.x = t1.x * 0.95; A.z = t1.z * 0.95;
  tick(g); assert.equal(g.who(a).bank, 0, 'not my tub');
  const t0 = tubAt(0); A.x = t0.x * 0.95; A.z = t0.z * 0.95;
  const ev = tick(g); assert.ok(ev.some(e => e.e === 'bank' && e.pid === a && e.v >= 5)); assert.equal(g.who(a).held, 0); assert.ok(g.who(a).bank >= 5);
  assert.ok(!(A.flags & F.CARRY));
  void b;
});

test('a bonk knocks half the floss off as puffs, and a stun', () => {
  const g = make(2); toGo(g);
  const [a, b] = g.bodies.keys(), A = g.bodies.get(a), B = g.bodies.get(b);
  A.x = -2.4; A.z = 0; A.yaw = Math.PI / 2; B.x = -1; B.z = 0; g.who(b).held = 9;
  const before = g.puffs.length, ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } });
  const bk = ev.find(e => e.e === 'bonk'); assert.ok(bk); assert.equal(bk.hit, b); assert.equal(bk.lost, 5);
  assert.equal(g.who(b).held, 4); assert.ok(B.flags & F.STUN);
  const added = g.puffs.filter(p => p.id > 0).length - before; assert.ok(added >= 5 - 1);
  assert.equal(g.puffs.slice(-5).reduce((s, p) => s + p.v, 0), 5, 'the lost floss is all still on the floor');
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s) grabbing and banking: ends by the clock, nothing escapes the stall`, () => {
  const g = make(n, 4 + n); toGo(g); let i = 0; const ev = [];
  while (!g.over && i++ < (meta.seconds + 5) / DT) {
    ev.push(...tick(g, pid => {
      const s = g.who(pid), me = g.bodies.get(pid);
      if (s.held >= 5) { const t = tubAt(s.slot); return toward(me, t.x, t.z); }
      let best = null, bd = 99; for (const p of g.puffs) { const d = Math.hypot(p.x - me.x, p.z - me.z); if (d < bd) { bd = d; best = p; } }
      return best ? { ...toward(me, best.x, best.z), b: (i % 30 === 0) ? IN.A : 0 } : { mx: 0, mz: 0, b: 0 };
    }));
    for (const b of g.bodies.values()) assert.ok(Math.hypot(b.x, b.z) <= meta.arena.r + 0.01);
    for (const p of g.puffs) assert.ok(Math.hypot(p.x, p.z) <= meta.arena.r);
  }
  assert.ok(g.over); assert.ok(i <= (meta.seconds + 1) / DT);
  assert.ok(ev.some(e => e.e === 'rush')); assert.ok(ev.some(e => e.e === 'bank'));
  const r = g.result(); assert.deepEqual(r.order.flat().sort(), [...g.bodies.keys()].sort()); assert.equal(r.unit, meta.unit);
  for (const pid of g.bodies.keys()) assert.equal(r.scores[pid], g.who(pid).bank + g.who(pid).held);
});
