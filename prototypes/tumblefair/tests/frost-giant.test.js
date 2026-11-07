// Frost Giant's Weak Spot (Winter Fair, M6): co-op boss on the boss pattern of Dragon's Weak Spot, plus snowballs you
// have to fetch from the piles, a freeze wave to hop and Pip, the solo helper.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../js/shared/rng.js';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import { meta, create, RULES, padAt, heartsFor, waveRadius, distFromGiant, holderOf } from '../js/games/frost-giant/sim.js';

const make = (n, seed = 3, difficulty = 'normal') => create({ seed, rng: makeRng(seed), players: Array.from({ length: n }, (_, i) => ({ pid: 10 + i, seat: i, name: 'P' + i })), difficulty });
function tick(g, inputs = {}) {
  for (const pid of g.bodies.keys()) g.input(pid, inputs[pid] ?? { mx: 0, mz: 0, b: 0 });
  g.step(DT); const ev = g.events.splice(0); g.state(); return ev;
}
function checkResult(g, n) {
  const r = g.result();
  assert.ok(r.coop && typeof r.coop.success === 'boolean');
  assert.equal(r.order.length, 1);
  assert.deepEqual([...r.order[0]].sort(), [...g.bodies.keys()].sort(), 'every player exactly once');
  assert.equal(Object.keys(r.scores).length, n); assert.equal(r.unit, meta.unit);
  return r;
}
function teamKnows(g) { const known = {}; for (const pid of g.bodies.keys()) for (const [i, s] of g.priv(pid).pat || []) known[i] = s; return known; }
const nearestPile = b => RULES.piles.slice().sort((p, q) => Math.hypot(b.x - p.x, b.z - p.z) - Math.hypot(b.x - q.x, b.z - q.z))[0];
/** A team bot: keeps snowballs topped up at the piles; in a window the nearest stocked player runs to the next
 *  crystal's pad and throws; dodges icicles about to land and hops as the freeze wave reaches it. */
function team(g, { hops = true, dodge = true, fetch = true } = {}) {
  let k = 0;
  return () => {
    k++;
    const st = g.state(), out = {}, pids = [...g.bodies.keys()], known = teamKnows(g);
    const target = st.ph === 'window' && known[st.st] != null ? padAt(known[st.st]) : null;
    const stocked = pids.filter(p => st.am[p] > 0);
    const thrower = target && stocked.length ? stocked.sort((a, b) => { const A = g.bodies.get(a), B = g.bodies.get(b); return Math.hypot(A.x - target.x, A.z - target.z) - Math.hypot(B.x - target.x, B.z - target.z); })[0] : null;
    pids.forEach((p, i) => {
      const b = g.bodies.get(p); let gx = (i - (pids.length - 1) / 2) * 2.6, gz = 1.5, press = 0;
      if (fetch && st.am[p] < RULES.ammoMax && p !== thrower) { const pl = nearestPile(b); gx = pl.x; gz = pl.z; }
      if (p === thrower) { gx = target.x; gz = target.z + 0.6; if (Math.hypot(b.x - target.x, b.z - target.z) < 1.1 && k % 2) press |= IN.A; }
      if (dodge) for (const r of st.rg) if (r[3] < 1.0 && Math.hypot(b.x - r[1], b.z - r[2]) < RULES.ringR + 0.7) { const dx = b.x - r[1], dz = b.z - r[2], d = Math.hypot(dx, dz) || 1; gx = b.x + dx / d * 3; gz = b.z + dz / d * 3; }
      if (hops && st.wv) { const t = st.wv[1], d = distFromGiant(b.x, b.z); if (t > -0.2 && Math.abs(d - waveRadius(Math.max(0, t + 0.15))) < 0.9) press |= IN.B; }
      const dx = gx - b.x, dz = gz - b.z, d = Math.hypot(dx, dz);
      out[p] = { mx: d < 0.2 ? 0 : dx / d * Math.min(1, d), mz: d < 0.2 ? 0 : dz / d * Math.min(1, d), b: press };
    });
    return out;
  };
}
function toWindow(g) { const bot = team(g); let k = 0; while (g.state().ph !== 'window') { assert.ok(k++ < 1000 && !g.over, 'a window opens'); const inp = bot(); for (const p in inp) inp[p].b &= ~IN.A; tick(g, inp); } }
const play = (g, bot) => { let steps = 0; while (!g.over && steps < meta.seconds / DT + 5) { tick(g, bot ? bot() : {}); steps++; } return steps; };

test('meta: a winter-only co-op boss', () => {
  assert.equal(meta.season, 'winter'); assert.ok(meta.tags.includes('holiday')); assert.equal(meta.scoring, 'coop');
  assert.equal(meta.kind, 'arena'); assert.equal(meta.min, 1); assert.equal(meta.max, 4);
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): nobody does anything — the giant wins, inside the clock`, () => {
  const g = make(n, 40 + n), steps = play(g);
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkResult(g, n); assert.equal(r.coop.success, false);
  assert.ok(Object.values(r.scores).every(s => s === 0));
  assert.equal(g.init().hearts, heartsFor(n));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a team that fetches snow, shares the order, dodges and hops usually beats it`, () => {
  let wins = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    const g = make(n, seed * 11 + n), steps = play(g, team(g));
    assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
    const r = checkResult(g, n); if (r.coop.success) wins++;
    if (r.coop.success) { assert.equal(g.state().hp, 0); assert.ok(steps < meta.seconds / DT, 'won before the bell'); assert.equal(Object.values(r.scores).reduce((a, b) => a + b, 0) + g.pipDamage, g.init().hpMax, 'all damage credited'); }
  }
  assert.ok(wins >= 4, `${wins}/5 won`);
});

test('without hopping or dodging the team is frozen out: it usually loses', () => {
  let wins = 0;
  for (const seed of [1, 2, 3, 4]) { const g = make(2, seed); play(g, team(g, { hops: false, dodge: false })); if (g.result().coop.success) wins++; }
  assert.ok(wins <= 1, `${wins}/4`);
});

test('snowballs: a throw with none does nothing; standing in a pile scoops up to three', () => {
  const g = make(1, 7), pid = 10, b = g.bodies.get(pid);
  assert.equal(g.state().am[pid], RULES.ammoStart);
  b.x = 0; b.z = 3;
  for (let i = 0; i < RULES.ammoStart; i++) { for (let k = 0; k < 10; k++) tick(g); tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } }); }
  assert.equal(g.state().am[pid], 0);
  for (let k = 0; k < 10; k++) tick(g);
  const ev = tick(g, { [pid]: { mx: 0, mz: 0, b: IN.A } }); assert.ok(ev.some(e => e.e === 'empty' && e.to === pid));
  const pl = RULES.piles[0]; b.x = pl.x; b.z = pl.z;
  for (let k = 0; k < 60; k++) { tick(g); b.x = pl.x; b.z = pl.z; }
  assert.equal(g.state().am[pid], RULES.ammoMax);
});

test('the order is private: each step is on exactly one phone, the public state never names a crystal', () => {
  for (const n of [2, 3, 4]) {
    const g = make(n, 9);
    toWindow(g);
    const seen = {};
    for (const pid of g.bodies.keys()) for (const [i] of g.priv(pid).pat) seen[i] = (seen[i] || 0) + 1;
    assert.equal(Object.keys(seen).length, g.state().len); assert.ok(Object.values(seen).every(c => c === 1));
    assert.ok(!/pat|order/.test(JSON.stringify(g.state())));
  }
  assert.notEqual(holderOf(0, 0, 4), holderOf(0, 1, 4));
});

test('the wrong crystal: no damage, knocked back, the window loses time', () => {
  const g = make(2, 6), [a] = [...g.bodies.keys()];
  toWindow(g);
  const want = teamKnows(g)[0], wrong = (want + 1) % 4, hp = g.state().hp;
  const b = g.bodies.get(a); b.flags &= ~F.STUN;
  for (let i = 0; i < 12; i++) tick(g);
  b.x = padAt(wrong).x; b.z = padAt(wrong).z;
  const ev = tick(g, { [a]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(ev.some(e => e.e === 'wrong')); assert.equal(g.state().hp, hp);
  assert.ok(g.bodies.get(a).flags & F.STUN);
});

test('the freeze wave hits a grounded player and misses one in the air', () => {
  for (const airborne of [false, true]) {
    const g = make(1, 8), pid = 10, b = g.bodies.get(pid);
    let guard = 0; const safe = team(g, { hops: false });
    while (!g.state().wv && guard++ < 2000) tick(g, safe());
    assert.ok(g.state().wv, 'a wave comes');
    const hearts = g.state().hearts; let hurt = false;
    b.x = 0; b.z = 0;
    while (g.state().wv && !g.over) {
      const t = g.state().wv[1], near = Math.abs(distFromGiant(b.x, b.z) - waveRadius(Math.max(0, t + 0.15))) < 0.9;
      const ev = tick(g, { [pid]: { mx: 0, mz: 0, b: airborne && near ? IN.B : 0 } });
      b.x = 0; b.z = 0;
      if (ev.some(e => e.e === 'hurt')) hurt = true;
    }
    assert.equal(hurt, !airborne, airborne ? 'hopped over it' : 'it froze the grounded player');
    if (!airborne) assert.equal(g.state().hearts, hearts - 1);
  }
});

test('solo: Pip helps in a window, more on Family than on Tricky; a solo player who does nothing still loses', () => {
  const pipHits = d => { let total = 0; for (const seed of [1, 2, 3]) { const g = make(1, seed, d); play(g, (() => { const t = team(g); return () => { const o = t(); for (const p in o) o[p].b &= ~IN.A; return o; }; })()); total += g.pipDamage; } return total; };
  const easy = pipHits('easy'), hard = pipHits('hard');
  assert.ok(easy > 0 && easy > hard, `pip easy ${easy} hard ${hard}`);
  const g = make(1, 3, 'easy'); play(g); assert.equal(g.result().coop.success, false);
});

test('same seed, same inputs: the same fight', () => {
  const run = () => { const g = make(3, 21), bot = team(g), log = []; let k = 0; while (!g.over && k++ < 2000) { log.push(...tick(g, bot()).map(e => e.e)); } return JSON.stringify([log, g.result()]); };
  assert.equal(run(), run());
});

test('nobody leaves the yard and the state stays small', () => {
  const g = make(4, 12), bot = team(g); let max = 0;
  while (!g.over) { tick(g, bot()); max = Math.max(max, JSON.stringify(g.state()).length); for (const b of g.bodies.values()) { assert.ok(Math.abs(b.x) <= meta.arena.hw + 0.01); assert.ok(Math.abs(b.z) <= meta.arena.hd + 0.01); } }
  assert.ok(max < 500, `state ${max}`);
});
