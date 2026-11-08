import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, makeLayout, hideBot, inBeam, edgeDist, nextSeeker, RULES } from '../js/games/hide-and-seek/sim.js';

const players = n => Array.from({ length: n }, (_, i) => ({ pid: i + 1, seat: i, name: 'P' + i }));
const mk = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: players(n), difficulty });
function run(g, drive, max = meta.seconds + 3) {
  let t = 0, k = 0; const ev = [];
  while (!g.over && t < max) { for (const pid of g.bodies.keys()) g.input(pid, drive(pid, k)); g.step(DT); g.state(); ev.push(...g.events.splice(0)); t += DT; k++; }
  return { t, ev };
}
const idle = () => ({ mx: 0, mz: 0, b: 0 });
const stepFor = (g, s, drive = idle) => run(g, drive, s);

test('the fairground: spots apart, clear of the middle, and solid (sent as posts + blocks)', () => {
  for (let s = 1; s < 80; s++) {
    const { spots, arena } = makeLayout(makeRng(s));
    assert.ok(spots.length >= 11, `seed ${s}: ${spots.length}`);
    assert.equal(arena.posts.length + arena.blocks.length, spots.length);
    for (const sp of spots) assert.ok(Math.hypot(sp.x, sp.z) >= 3);
  }
  assert.ok(inBeam(0, 0, 0, 0, 3, 5, 0.5)); assert.ok(!inBeam(0, 0, 0, 3, 0, 5, 0.5)); assert.ok(!inBeam(0, 0, 0, 0, 6, 5, 0.5));
});

test('who seeks: fewest turns seeking, then fewest points, then seat', () => {
  const ps = players(4);
  assert.equal(nextSeeker(ps, { 1: 0, 2: 0, 3: 0, 4: 0 }, { 1: 5, 2: 1, 3: 1, 4: 9 }), 2);
  assert.equal(nextSeeker(ps, { 1: 0, 2: 1, 3: 0, 4: 0 }, { 1: 5, 2: 1, 3: 1, 4: 9 }), 3);
  const g = mk(3, 4); const seekers = []; let last = null;
  run(g, (pid, k) => hideBot(g, pid, 1, k)); // whole game
  for (const s of g._P.values()) seekers.push(s.turns);
  assert.deepEqual(seekers, [1, 1, 1], 'with three players everyone seeks once');
  void last;
});

test('A climbs into a spot (one hider each), the seeker\'s A finds you there; B peeks for +1 if the lantern misses you', () => {
  const g = mk(3, 6), sk = g._seeker, [h1, h2] = [...g.bodies.keys()].filter(p => p !== sk);
  const sp = g._spots[0], B1 = g.bodies.get(h1), B2 = g.bodies.get(h2);
  B1.x = sp.x + 1.2; B1.z = sp.z; B2.x = sp.x - 1.2; B2.z = sp.z;
  g.input(h1, { mx: 0, mz: 0, b: IN.A }); g.input(h2, idle()); g.input(sk, idle()); g.step(DT);
  assert.equal(g._P.get(h1).spot, sp.i); assert.ok(B1.flags & F.FROZEN);
  g.input(h2, { mx: 0, mz: 0, b: IN.A }); g.step(DT);
  assert.notEqual(g._P.get(h2).spot, sp.i, 'taken: one hider a spot');
  // into the seek phase; put the seeker far away facing elsewhere, peek
  stepFor(g, RULES.hide + 0.1);
  const S = g.bodies.get(sk); S.x = -8; S.z = -6.5; S.yaw = Math.PI;
  g.input(h1, idle()); g.step(DT); g.input(h1, { mx: 0, mz: 0, b: IN.B }); g.step(DT);
  assert.ok(g._P.get(h1).peek > 0, 'peeking');
  const before = g._P.get(h1).pts; stepFor(g, RULES.peekT + 0.2, () => ({ mx: 0, mz: 0, b: 0 }));
  assert.equal(g._P.get(h1).pts, before + RULES.peekPts, 'a safe peek is a point');
  // the seeker walks up and looks inside
  S.x = sp.x + edgeDist(sp, sp.x, sp.z) + 1.0; S.z = sp.z; S.yaw = -Math.PI / 2;
  const sb = g._P.get(sk).pts;
  g.input(sk, { mx: 0, mz: 0, b: IN.A }); g.step(DT);
  assert.ok(g._P.get(h1).found, 'found inside the spot'); assert.equal(g._P.get(sk).pts, sb + RULES.found);
});

test('the lantern spots a hider standing in the open; an empty look stops the seeker a moment', () => {
  const g = mk(2, 8), sk = g._seeker, [h] = [...g.bodies.keys()].filter(p => p !== sk);
  stepFor(g, RULES.hide + 0.1);
  const S = g.bodies.get(sk), H = g.bodies.get(h);
  S.x = 0; S.z = 0; S.yaw = 0; H.x = 0; H.z = 2.5;
  const { ev } = stepFor(g, 0.6, pid => (pid === sk ? idle() : idle()));
  assert.ok(ev.some(e => e.e === 'found' && e.pid === h && e.how === 'beam'));
  assert.equal(g._phase, 'reveal', 'everyone found: the round ends early');
  const g2 = mk(2, 9), sk2 = g2._seeker; stepFor(g2, RULES.hide + 0.1);
  const sp = g2._spots.find(s => ![...g2._P.values()].some(p => p.spot === s.i)), S2 = g2.bodies.get(sk2);
  S2.x = sp.x; S2.z = sp.z + edgeDist(sp, sp.x, sp.z) + 1.4; S2.yaw = Math.PI;
  g2.input(sk2, { mx: 0, mz: 0, b: IN.A }); g2.step(DT);
  assert.ok(g2.events.some(e => e.e === 'look' && e.empty) || g2._P.get([...g2.bodies.keys()].find(p => p !== sk2)).found);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a whole game of bots ends by itself with every pid once and a small state`, () => {
  const g = mk(n, 30 + n), { t, ev } = run(g, (pid, k) => hideBot(g, pid, pid % 2 ? 1 : 0, k));
  assert.ok(g.over && t <= meta.seconds + 0.1, `took ${t}`);
  const r = g.result(), all = r.order.flat();
  assert.equal(all.length, n); assert.deepEqual([...all].sort(), players(n).map(p => p.pid)); assert.equal(r.unit, 'points');
  for (let i = 1; i < r.order.length; i++) assert.ok(r.scores[r.order[i - 1][0]] > r.scores[r.order[i][0]]);
  assert.equal(ev.filter(e => e.e === 'round').length, n === 1 || n === 2 ? 2 : 3);
  if (n === 1) assert.ok(ev.some(e => e.e === 'round' && e.npc), 'solo: a round hiding from Lamplighter Lou');
  for (const b of g.bodies.values()) assert.ok(Math.abs(b.x) <= meta.arena.hw && Math.abs(b.z) <= meta.arena.hd);
  let big = 0; const h = mk(n, 1); for (let i = 0; i < 400; i++) { for (const pid of h.bodies.keys()) h.input(pid, hideBot(h, pid, 1, i)); h.step(DT); big = Math.max(big, JSON.stringify(h.state()).length); h.events.length = 0; }
  assert.ok(big < 400, `small state (${big})`);
});

for (const d of ['easy', 'normal', 'hard']) test(`${d}: a careful hider (far spot, peeks only when safe) beats a careless one`, () => {
  let good = 0, bad = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const g = mk(4, seed, d); run(g, (pid, k) => hideBot(g, pid, pid % 2 ? 1 : 0, k));
    const s = g.result().scores; good += s[1] + s[3]; bad += s[2] + s[4];
  }
  assert.ok(good > bad, `${d}: ${good} vs ${bad}`);
});

test('same seed, same presses, same game', () => {
  const once = () => { const g = mk(3, 13); run(g, (pid, k) => hideBot(g, pid, pid / 3, k)); return JSON.stringify(g.result()); };
  assert.equal(once(), once());
});

// Bug fix 2026-11-07: every phone (the seeker's too) used to be sent `hd` (pid -> spot) and hidden bodies stood on
// their spots. Walk whole games and look at exactly what the seeker's phone (and a watching screen) gets.
for (const n of [1, 3, 4]) test(`${n} player(s): the seeker is never sent where anyone is hiding until they are found or peek`, () => {
  const g = mk(n, 50 + n); let k = 0, checked = 0;
  while (!g.over && k < (meta.seconds + 3) / DT) {
    for (const pid of g.bodies.keys()) g.input(pid, hideBot(g, pid, 1, k));
    g.step(DT); k++;
    const s = g.state(), sk = g._seeker, evs = g.events.splice(0);
    assert.ok(!('hd' in s), 'no spot map in the public state');
    for (const [pid, P] of g._P) {
      if (P.spot < 0) continue;
      checked++;
      const b = g.bodies.get(pid), sp = g._spots[P.spot], peeking = P.peek > 0;
      if (!peeking) assert.ok(Math.hypot(b.x - sp.x, b.z - sp.z) > 1.5, 'a hidden body is not on (or next to) its spot');
      if (!peeking) assert.ok(!(pid in s.ps), 'no spot for a hider who is not peeking');
      if (sk != null && sk !== pid) assert.equal(g.priv(sk).spot, -1, "the seeker's private state holds no one else's spot");
      assert.equal(g.priv(pid).spot, P.spot, 'a hider is told their own spot');
    }
    for (const ev of evs) if ((ev.e === 'in' || ev.e === 'out') && s.ph === 'hide' && ev.pid != null) assert.equal(ev.to, ev.pid, 'during the count, climbing in/out goes only to the hider');
    for (const c of g._npcs) if (c.role === 'hide' && c.spot >= 0 && !c.found && !(c.peek > 0)) {
      const row = s.np.find(r => r[0] === c.id); assert.equal(row[5], -2); assert.equal(row[1], 0); assert.equal(row[2], 0);
    }
  }
  assert.ok(g.over && checked > 50, `walked a whole game (${checked} hidden checks)`);
});

test('M2: while the seeker counts, the seeker\'s phone is never sent where the hiders are (room hook)', async () => {
  const { world, withBots } = await import('./helpers.js');
  const w = world({ seed: 12 });
  const host = withBots(w.phone()); host.send({ t: 'create' });
  const code = host.room.code, others = [1, 2].map(() => { const p = withBots(w.phone()); p.send({ t: 'join', code }); return p; });
  host.send({ t: 'opt', key: 'mode', value: 'marathon' }); host.send({ t: 'opt', key: 'rounds', value: 1 }); host.send({ t: 'opt', key: 'pool', value: ['hide-and-seek'] });
  host.send({ t: 'start' });
  assert.ok(w.run(60000, () => host.phase === 'game'));
  const all = [host, ...others];
  let checked = 0;
  w.run(20000, () => {
    const g = host.last.s?.g; if (!g || g.ph !== 'hide' || g.sk == null) return false;
    const seeker = all.find(p => p.pid === g.sk), hider = all.find(p => p.pid !== g.sk);
    const sb = seeker.last.s?.b, hb = hider.last.s?.b;
    if (sb && hb) { for (const p of all) if (p.pid !== g.sk) assert.equal(p.pid in sb, false, 'a hider\'s body reached the seeker'); assert.ok(hider.pid in hb, 'hiders still see themselves'); checked++; }
    return false;
  });
  assert.ok(checked > 20, `checked ${checked} ticks of the count`);
});
