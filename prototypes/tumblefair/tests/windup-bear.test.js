import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, F } from '../js/shared/arena.js';
import { IN } from '../js/shared/protocol.js';
import * as mod from '../js/games/windup-bear/sim.js';
import { makeGame, tick, play, toward, checkCoop } from './boss-helpers.js';

const { meta, RULES, heartsFor, hpFor, stompAt, sitAt, inSwipe, atKey } = mod;
const A = meta.arena;
const inBounds = g => { for (const b of g.bodies.values()) assert.ok(Math.abs(b.x) <= A.hw + 1e-6 && Math.abs(b.z) <= A.hd + 1e-6, 'inside the yard'); };

/** A team bot: everyone goes to the key wedge behind the bear and cranks (a floppy bear: whacks it), and steps out of
 *  any telegraphed move. With `dodge: false` it ignores the telegraphs. */
function team(g, { dodge = true, crank = true } = {}) {
  let k = 0;
  return () => {
    k++; const st = g.state(), out = {}, pids = [...g.bodies.keys()];
    pids.forEach((p, i) => {
      const b = g.bodies.get(p), side = (i - (pids.length - 1) / 2) * 0.45, a = st.by + Math.PI + side;
      let x = st.bx + Math.sin(a) * 2.0, z = st.bz + Math.cos(a) * 2.0, press = 0;
      if (st.ph === 'floppy') { x = st.bx + Math.sin(a) * 2; z = st.bz + Math.cos(a) * 2; }
      // round the body: if the bear is between me and my spot, go round its side first
      const am = Math.atan2(b.x - st.bx, b.z - st.bz), ap = Math.atan2(x - st.bx, z - st.bz), d = Math.atan2(Math.sin(ap - am), Math.cos(ap - am));
      if (Math.abs(d) > 0.9) { const w = am + Math.sign(d) * 0.9; x = st.bx + Math.sin(w) * 2.4; z = st.bz + Math.cos(w) * 2.4; }
      if (dodge && st.mv) {
        const [, kind] = st.mv, p0 = kind === 'stomp' ? stompAt(st.bx, st.bz, st.by) : kind === 'sit' ? sitAt(st.bx, st.bz, st.by) : { x: st.bx, z: st.bz };
        const r = kind === 'stomp' ? RULES.stompR : kind === 'sit' ? RULES.sitR : kind === 'spin' ? RULES.spinR : 0;
        if (r && Math.hypot(b.x - p0.x, b.z - p0.z) < r + 0.9) { const dx = b.x - p0.x, dz = b.z - p0.z, dd = Math.hypot(dx, dz) || 1; x = b.x + dx / dd * 3; z = b.z + dz / dd * 3; }
      }
      const canHit = st.ph === 'floppy' ? Math.hypot(b.x - st.bx, b.z - st.bz) < RULES.floppyReach : atKey(b.x, b.z, st.bx, st.bz, st.by);
      if (crank && canHit && k % 2) press |= IN.A;
      out[p] = toward(b, x, z, press);
    });
    return out;
  };
}

for (const n of [1, 2, 3, 4]) test(`${n} player(s): nobody does anything — the bear wins, inside the clock, nobody leaves the yard`, () => {
  const g = makeGame(mod, n, 40 + n); let steps = 0;
  while (!g.over && steps < meta.seconds / DT + 5) { tick(g); inBounds(g); steps++; }
  assert.ok(g.over); assert.ok(steps <= meta.seconds / DT + 1);
  const r = checkCoop(g, meta, n); assert.equal(r.coop.success, false);
  assert.ok(Object.values(r.scores).every(s => s === 0));
  assert.equal(g.init().hearts, heartsFor(n)); assert.equal(g.init().hpMax, hpFor('normal', n));
});

for (const n of [1, 2, 3, 4]) test(`${n} player(s): a team that cranks from behind and dodges wins (scripted win)`, () => {
  let wins = 0;
  for (const seed of [1, 2, 3]) {
    const g = makeGame(mod, n, seed * 11 + n, 'easy'); const bot = team(g); let steps = 0;
    while (!g.over && steps < meta.seconds / DT + 5) { tick(g, bot()); inBounds(g); steps++; }
    const r = checkCoop(g, meta, n);
    if (r.coop.success) { wins++; assert.equal(g.state().hp, 0); assert.equal(Object.values(r.scores).reduce((a, b) => a + b, 0), g.init().hpMax, 'all damage credited'); }
  }
  assert.ok(wins >= 2, `${wins}/3 won`);
});

test('a team that ignores the telegraphs loses its hearts (scripted loss), early', () => {
  for (const n of [1, 2]) {
    const g = makeGame(mod, n, 5);
    // stand right in front of its nose the whole time
    const steps = play(g, meta, () => { const st = g.state(), out = {}; for (const [p, b] of g.bodies) out[p] = toward(b, st.bx + Math.sin(st.by) * 2.2, st.bz + Math.cos(st.by) * 2.2); return out; });
    const r = checkCoop(g, meta, n); assert.equal(r.coop.success, false); assert.equal(g.state().hearts, 0);
    assert.ok(steps < meta.seconds / DT, 'it ended before the bell');
  }
});

test('cranking only works from the key wedge behind it; enough cranks in a row make it floppy, whacks then hurt double', () => {
  const g = makeGame(mod, 2, 7); const [p, q] = g.bodies.keys();
  while (g.state().ph === 'ready') tick(g);
  const st = g.state(), P = g.bodies.get(p), Q = g.bodies.get(q);
  // in front: a swing at the air
  P.x = st.bx + Math.sin(st.by) * 2; P.z = st.bz + Math.cos(st.by) * 2;
  let ev = tick(g, { [p]: { mx: 0, mz: 0, b: IN.A } });
  assert.ok(ev.some(e => e.e === 'swing' && e.pid === p)); assert.equal(g.state().sc[p], 0);
  // behind: it cranks (hold the bear still by keeping both behind it, pressing in turns)
  let flop = false, k = 0;
  while (!flop && k++ < 200) {
    const s = g.state();
    for (const [B, i] of [[P, 0], [Q, 1]]) { const a = s.by + Math.PI + (i ? 0.3 : -0.3); B.x = s.bx + Math.sin(a) * 2; B.z = s.bz + Math.cos(a) * 2; assert.ok(atKey(B.x, B.z, s.bx, s.bz, s.by)); }
    ev = tick(g, { [p]: { mx: 0, mz: 0, b: k % 2 ? IN.A : 0 }, [q]: { mx: 0, mz: 0, b: k % 2 ? 0 : IN.A } });
    for (const B of [P, Q]) B.flags &= ~F.STUN;
    if (ev.some(e => e.e === 'flop')) flop = true;
  }
  assert.ok(flop, 'went floppy'); assert.equal(g.state().ph, 'floppy');
  ev = []; for (let i = 0; i < 8 && !ev.some(e => e.e === 'whack'); i++) ev = tick(g, { [p]: { mx: 0, mz: 0, b: i % 2 ? IN.A : 0 } });
  const w = ev.find(e => e.e === 'whack'); assert.ok(w); assert.equal(w.dmg, RULES.floppyDmg); assert.ok(RULES.floppyDmg > RULES.crankDmg);
});

test('the moves hit where they are telegraphed, and a roll goes through the spin', () => {
  assert.ok(inSwipe(0, 2, 0, 0, 0)); assert.ok(!inSwipe(0, -2, 0, 0, 0)); assert.ok(atKey(0, -2, 0, 0, 0)); assert.ok(!atKey(0, 2, 0, 0, 0));
  const s = stompAt(0, 0, 0), t = sitAt(0, 0, 0); assert.ok(s.z > 0 && t.z < 0);
  // play until a spin is telegraphed with one player close: rolling at the end avoids it, standing still does not
  for (const roll of [false, true]) {
    let found = false;
    for (let seed = 1; seed < 40 && !found; seed++) {
      const g = makeGame(mod, 1, seed); const [p] = g.bodies.keys(), B = g.bodies.get(p); let k = 0;
      while (!g.over && k++ < 1600) {
        const st = g.state();
        if (st.mv && st.mv[1] === 'spin') {
          const a = st.by + 1.6; B.x = st.bx + Math.sin(a) * 2.4; B.z = st.bz + Math.cos(a) * 2.4;
          if (st.mv[2] > 0.2) { tick(g); continue; }
          const h0 = st.hearts; let ev = [];
          for (let i = 0; i < 8; i++) ev.push(...tick(g, { [p]: { mx: 0, mz: 0, b: roll && i === 0 ? IN.B : 0 } }));
          found = true;
          if (roll) assert.equal(g.state().hearts, h0, 'rolled through'); else assert.equal(g.state().hearts, h0 - 1, 'hit by the spin');
          break;
        }
        tick(g, { [p]: toward(B, Math.max(-7, Math.min(7, st.bx + 4)), st.bz) });          // keep away until then
      }
    }
    assert.ok(found, 'a spin came');
  }
});
