import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { F, DT } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES, SLEIGHS } from '../js/games/sleigh-loading/sim.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 80 + i, seat: i, name: 'P' + i })), difficulty, season: 'winter' });
function tick(g, inputs = {}) {
  const inp = {}; for (const pid of g.bodies.keys()) inp[pid] = (typeof inputs === 'function' ? inputs(pid) : inputs[pid]) ?? { mx: 0, mz: 0, b: 0 };   // decide first, then apply (like the room)
  for (const pid of g.bodies.keys()) g.input(pid, inp[pid]);
  g.step(DT); return g.events.splice(0);
}
function checkResult(g, n) {
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), [...g.bodies.keys()].sort());
  const flat = r.order.map(grp => grp.map(pid => r.scores[pid]));
  for (const grp of flat) assert.equal(new Set(grp).size, 1);
  for (let i = 1; i < flat.length; i++) assert.ok(flat[i - 1][0] > flat[i][0]);
  assert.equal(r.unit, meta.unit); return r;
}
const toGo = g => { const ev = []; for (let i = 0; i < (RULES.countdown + 0.1) / DT; i++) ev.push(...tick(g)); return ev; };
const inBounds = b => Math.abs(b.x) <= meta.arena.hw && Math.abs(b.z) <= meta.arena.hd && !meta.arena.blocks.some(o => Math.abs(b.x - o.x) < o.hw && Math.abs(b.z - o.z) < o.hd);
// a bot: carrying -> walk to my sleigh's mouth; else walk to the nearest landed present and press A on it
function bot(g, pid, i, speed = 1) {
  const c = g.carrier(pid), b = c.b; let tx, tz, press = 0;
  if (c.carry) { const s = SLEIGHS[c.sleigh]; tx = s.mx; tz = s.mz; }
  else {
    let best = null, bd = 1e9; for (const x of g.gifts) { if (x.held != null || x.fall > 0.3) continue; const d = Math.hypot(x.x - b.x, x.z - b.z); if (d < bd) { bd = d; best = x; } }
    if (!best) return { mx: 0, mz: 0, b: 0 };
    tx = best.x; tz = best.z; if (bd < RULES.grabR - 0.15 && best.fall <= 0 && i % 2) press = IN.A;
  }
  const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, d) * speed;
  return { mx: dx / d * k, mz: dz / d * k, b: press };
}

test('a winter holiday game with the shape the room expects', () => {
  assert.equal(meta.season, 'winter'); assert.ok(meta.tags.includes('holiday')); assert.equal(meta.kind, 'arena');
  assert.equal(meta.min, 1); assert.equal(meta.max, 4); assert.equal(meta.card, 'card-sleigh-loading');
  assert.ok(RULES.countdown + RULES.play + RULES.endPause <= meta.seconds);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s) with bots: presents fall, get loaded, nobody leaves the yard or walks into a sleigh, the clock ends it`, () => {
  const g = make(n, n + 2); let i = 0; const ev = [];
  while (!g.over && i++ < (meta.seconds + 5) / DT) {
    ev.push(...tick(g, pid => bot(g, pid, i)));
    for (const id of [...g.bodies.keys(), -1]) { const c = g.carrier(id); if (c) assert.ok(inBounds(c.b), `${id} at ${c.b.x},${c.b.z}`); }
    for (const x of g.gifts) assert.ok(Math.abs(x.x) <= meta.arena.hw && Math.abs(x.z) <= meta.arena.hd);
  }
  assert.ok(g.over); assert.ok(i * DT <= meta.seconds + 0.5);
  assert.ok(ev.some(e => e.e === 'drop') && ev.some(e => e.e === 'land'));
  const loads = ev.filter(e => e.e === 'load');
  for (const pid of g.bodies.keys()) assert.ok(loads.some(e => e.id === pid), `${pid} loaded something`);
  const r = checkResult(g, n);
  for (const pid of g.bodies.keys()) assert.equal(r.scores[pid], loads.filter(e => e.id === pid).reduce((s, e) => s + e.pts, 0), 'score = points loaded');
});

test('nobody moves during the countdown; presents only appear after GO', () => {
  const g = make(2), [a] = g.bodies.keys(), A = g.bodies.get(a), x = A.x;
  for (let i = 0; i < 2 / DT; i++) assert.equal(tick(g, { [a]: { mx: 1, mz: 0, b: IN.A } }).filter(e => e.e === 'drop').length, 0);
  assert.equal(A.x, x);
});

test('pick up a landed present, it slows you down, and it loads only at YOUR sleigh', () => {
  const g = make(2, 5), [a, b] = g.bodies.keys(); toGo(g);
  const c = g.carrier(a), A = c.b;
  g.gifts.push({ id: 900, x: 0, z: 2, kind: 'big', pts: 2, fall: 0, held: null });
  A.x = 0.3; A.z = 2; A.vx = A.vz = 0;
  const ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(ev.some(e => e.e === 'grab' && e.id === a && e.kind === 'big')); assert.ok(A.flags & F.CARRY); assert.ok(A.flags & F.SLOW, 'big presents are heavy');
  // the OTHER player's sleigh does nothing
  const other = SLEIGHS[g.carrier(b).sleigh]; A.x = other.mx; A.z = other.mz;
  assert.ok(!tick(g).some(e => e.e === 'load'));
  const mine = SLEIGHS[c.sleigh]; A.x = mine.mx; A.z = mine.mz;
  const ev2 = tick(g); assert.ok(ev2.some(e => e.e === 'load' && e.id === a && e.pts === 2));
  assert.equal(g.state().sc[a], 2); assert.ok(!(A.flags & (F.CARRY | F.SLOW)));
});

test('a falling present cannot be grabbed, and one that lands on you bonks you (and you drop what you carry)', () => {
  const g = make(2, 6), [a] = g.bodies.keys(); toGo(g);
  const A = g.bodies.get(a); A.x = 1; A.z = 1; A.vx = A.vz = 0;
  g.gifts.push({ id: 901, x: 1.2, z: 1, kind: 'small', pts: 1, fall: 0.3, held: null });
  assert.ok(!tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } }).some(e => e.e === 'grab' && e.gift === 901), 'still in the air');
  g.gifts.push({ id: 902, x: 0.6, z: 1, kind: 'small', pts: 1, fall: 0, held: null });
  tick(g); assert.ok(tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } }).some(e => e.e === 'grab' && e.id === a));
  let ev = []; for (let i = 0; i < 10; i++) ev.push(...tick(g));
  assert.ok(ev.some(e => e.e === 'bonk' && e.id === a), 'bonked'); assert.ok(ev.some(e => e.e === 'spill' && e.id === a), 'dropped it');
  assert.ok(!(A.flags & F.CARRY));
});

test('B tackles: a carrier hit by a tackle drops the present; you cannot tackle with your arms full', () => {
  const g = make(2, 8), [a, b] = g.bodies.keys(); toGo(g);
  const A = g.bodies.get(a), B = g.bodies.get(b), cb = g.carrier(b);
  g.gifts.push({ id: 903, x: 2, z: 0, kind: 'small', pts: 1, fall: 0, held: null });
  B.x = 2; B.z = 0; tick(g, { [b]: { mx: 0, mz: 0, b: IN.A } }); assert.ok(cb.carry, 'b carries');
  assert.ok(!tick(g, { [b]: { mx: 0, mz: 0, b: IN.B } }).some(e => e.e === 'tackle'), 'arms full: no tackle');
  A.x = 0.6; A.z = 0; A.yaw = Math.PI / 2; A.vx = A.vz = 0;
  let ev = []; for (let i = 0; i < 8; i++) ev.push(...tick(g, { [a]: { mx: 1, mz: 0, b: i === 0 ? IN.B : 0 } }));
  assert.ok(ev.some(e => e.e === 'tackle' && e.id === a));
  const sh = ev.find(e => e.e === 'shove'); assert.ok(sh); assert.equal(sh.id, b); assert.equal(sh.drop, 1);
  assert.ok(ev.some(e => e.e === 'spill' && e.id === b)); assert.equal(cb.carry, null); assert.ok(B.flags & F.STUN);
  const spilled = g.gifts.find(x => x.id === 903); assert.equal(spilled.held, null);
  // tackle cooldown
  const ev2 = []; for (let i = 0; i < 8; i++) ev2.push(...tick(g, { [a]: { mx: 1, mz: 0, b: i % 2 ? IN.B : 0 } }));
  assert.ok(!ev2.some(e => e.e === 'tackle'), 'cooldown');
});

test('solo: Twinkle the elf loads her own sleigh; she beats an idle player, and a simple bot beats her on easy and normal', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const idle = make(1, 13, diff), [me] = idle.bodies.keys();
    while (!idle.over) tick(idle);
    assert.equal(idle.result().scores[me], 0); assert.ok(idle.elfScore >= 8, `${diff}: elf loaded ${idle.elfScore}`);
    const g = make(1, 13, diff); let i = 0; const ev = [];
    while (!g.over) { ev.push(...tick(g, pid => bot(g, pid, i))); i++; }
    const mine = g.result().scores[me];
    if (diff !== 'hard') assert.ok(mine > g.elfScore, `${diff}: bot ${mine} vs elf ${g.elfScore}`);
    else assert.ok(mine > 0 && g.elfScore > 0, `hard: bot ${mine} vs elf ${g.elfScore}`);
    assert.ok(ev.some(e => e.e === 'end' && 'elf' in e)); assert.deepEqual(g.result().order, [[me]]);
  }
});

test('hard Twinkle tackles a player who carries past her', () => {
  const g = make(1, 4, 'hard'), [me] = g.bodies.keys(); toGo(g);
  const elf = g.carrier(-1), M = g.bodies.get(me);
  g.gifts.length = 0; g.gifts.push({ id: 904, x: elf.b.x - 1.2, z: elf.b.z, kind: 'small', pts: 1, fall: 0, held: null });
  M.x = elf.b.x - 1.2; M.z = elf.b.z;
  let ev = tick(g, { [me]: { mx: 0, mz: 0, b: IN.A } }); for (let i = 0; i < 20; i++) ev.push(...tick(g));
  assert.ok(ev.some(e => e.e === 'tackle' && e.id === -1), 'she tackles'); assert.ok(ev.some(e => e.e === 'spill' && e.id === me));
});

test('same seed, same inputs: same match', () => {
  const run = () => { const g = make(4, 9); let i = 0; const ev = []; while (!g.over) { ev.push(...tick(g, pid => ({ ...bot(g, pid, i), b: bot(g, pid, i).b | (i % 23 === 0 ? IN.B : 0) }))); i++; } return JSON.stringify([ev, g.result()]); };
  assert.equal(run(), run());
});

test('"Rival when alone" off: no Twinkle; you load your own presents and it plays out', () => {
  const g = create({ seed: 4, rng: makeRng(4), players: [{ pid: 80, seat: 0, name: 'P' }], difficulty: 'normal', rivals: false });
  assert.equal(g.init().elf, null); assert.equal(g.carrier(-1), undefined); let i = 0; const ev = [];
  while (!g.over) { ev.push(...tick(g, pid => bot(g, pid, i))); i++; }
  assert.equal(g.state().elf, undefined); assert.ok(g.result().scores[80] > 0); assert.ok(!('elf' in ev.find(e => e.e === 'end')));
});
