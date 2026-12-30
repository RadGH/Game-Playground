// Dig and Haul: the owner's reports of 2026-12-29 (#344 to #349). node --test tests/r2.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, cell, rich, carve, fill, drop, lumpsIn, put } from './helpers.mjs';
import { SUB, SW, W, N, P, BACK, F } from '../js/sim/defs.js';

const lab = () => { const sim = newSim(); rich(sim); fill(sim, 2, 29, 17, 46, 'stone'); carve(sim, 3, 30, 16, 44); put(sim, 16, 44); return sim; };
const lift = (sim, x, y0, y1, dir) => { for (let y = y0; y >= y1; y--) sim.act('place', 'lift', cell(x, y), dir); };
/** Lumps at rest with nothing under them. */
const floating = sim => { const S = sim.S; let n = 0; for (let i = 0; i < S.lk.length - SW; i++) if (S.lk[i]) { const f = S.flag[i + SW]; const c = (((i / SW) | 0) / SUB | 0) * W + (((i % SW) / SUB) | 0), below = (((i / SW | 0) + 1) / SUB | 0) * W + (((i % SW) / SUB) | 0); if (!S.lk[i + SW] && (f === F.open) && c >= 0 && !S.tile[below]) n++; } return n; };

test('#344: a belt against the side of a lift\'s TOP tile feeds it, but never from the side it tips to', () => {
  const sim = lab(), S = sim.S; lift(sim, 8, 44, 40, -1); fill(sim, 3, 41, 7, 44, 'stone');   // (a shelf beside the top, or they roll back into its foot)
  sim.act('place', 'belt', cell(9, 40), -1);
  for (let i = 0; i < 3; i++) drop(sim, 9, 40, 'copper', i, 1);
  run(sim, 12); assert.equal(lumpsIn(sim, 9, 40, 9, 40), 0, 'the belt emptied into the lift');
  assert.ok(lumpsIn(sim, 3, 40, 7, 44) >= 3, 'and it tipped them out on the other side');
  const b = lab(); lift(b, 8, 44, 40, 1); b.act('place', 'belt', cell(9, 40), -1);
  drop(b, 9, 40, 'copper', 1, 1); run(b, 5);
  assert.equal(b.S.lifts[0].b.flat().length, 0, 'not from its own tipping side');
  assert.equal(S.lifts.length, 1);
});

test('#345: any tile turns the whole lift; building onto a lift, or driving along it, never turns it', () => {
  const sim = lab(), S = sim.S, dirs = () => [...S.objs.values()].filter(o => o.id === P.lift).map(o => o.dir);
  lift(sim, 8, 42, 38, 1);
  assert.ok(sim.act('flip', cell(8, 38))); assert.deepEqual(new Set(dirs()), new Set([-1]), 'turned from the top');
  assert.ok(sim.act('place', 'lift', cell(8, 40), 1)); assert.deepEqual(new Set(dirs()), new Set([1]), 'a tap with the bar in the middle turns it all');
  sim.act('place', 'lift', cell(8, 43), -1); sim.act('place', 'lift', cell(8, 37), -1);
  assert.deepEqual(new Set(dirs()), new Set([1]), 'a new bottom or top tile takes the lift\'s side');
  assert.equal(S.lifts.length, 1);
  put(sim, 8, 40); sim.act('lay', 'lift', -1); run(sim, 1, 0, 1); assert.deepEqual(new Set(dirs()), new Set([1]), 'laying while driving never turns it');
  sim.act('lay', null); sim.act('remove', cell(8, 43)); assert.deepEqual(new Set(dirs()), new Set([1]), 'nor does taking the bottom off');
});

test('#346: taking a lift down leaves nothing solid behind: no lump floats, whatever is built and taken down', () => {
  const sim = lab(), S = sim.S; lift(sim, 8, 44, 36, 1);
  for (let i = 0; i < 6; i++) { drop(sim, 8, 34, 'copper', i % 3); run(sim, 0.2); }
  for (let y = 36; y <= 44; y++) sim.act('remove', cell(8, y));
  run(sim, 4); assert.equal(floating(sim), 0);
  // a long random build: every tile's lump flags must be what a fresh look at the rig would give
  let a = 7; const rnd = n => { a = (a * 1103515245 + 12345) & 0x7fffffff; return (a >> 8) % n; };
  const keys = ['belt', 'lift', 'chute', 'hopper', 'deck', 'relay', 'sorter', 'splitter', 'tube', 'rail'];
  for (let n = 0; n < 1500; n++) {
    const c = cell(4 + rnd(10), 32 + rnd(12));
    const key = keys[rnd(keys.length)];
    if (rnd(3)) sim.act('place', key, c, key === 'tube' ? rnd(4) : rnd(2) ? 1 : -1); else sim.act('remove', c);
    S.sig.fill(1); if (n % 5 === 0) drop(sim, 4 + rnd(10), 31, 'copper');
    run(sim, 0.05);
  }
  const had = S.flag.slice(); for (let c = 0; c < N; c++) sim.rig.refresh(c);
  assert.deepEqual(S.flag, had, 'no stale solid places');
  for (let y = 32; y <= 43; y++) for (let x = 4; x <= 13; x++) while (sim.act('remove', cell(x, y)));
  run(sim, 6); assert.equal(floating(sim), 0, 'and all of it falls once the rig is gone');
});

test('#348: a relay stands at the back: belts and lifts share its tile; old saves keep theirs', () => {
  const sim = lab(), S = sim.S;
  assert.ok(sim.act('place', 'relay', cell(6, 44))); S.sig.fill(1);   // (a relay works the signal out again: this scene has it everywhere)
  assert.ok(sim.act('place', 'belt', cell(6, 44), 1), 'a belt in front of a relay');
  assert.ok(sim.act('place', 'belt', cell(7, 44), 1)); assert.ok(sim.act('place', 'relay', cell(7, 44)), 'a relay behind a belt'); S.sig.fill(1);
  assert.equal(sim.act('place', 'relay', cell(7, 44)), false, 'only one a tile'); assert.equal(S.relays.length, 2);
  assert.equal(sim.act('remove', cell(6, 44)), sim.D.piece.belt.name); assert.ok(S.back[cell(6, 44)] & BACK.relay, 'the belt comes down first');
  assert.equal(sim.act('remove', cell(6, 44)), sim.D.piece.relay.name); assert.equal(S.relays.length, 1);
  const g = JSON.parse(JSON.stringify(sim.serialize())); g.objs.push({ id: P.relay, c: cell(10, 44), dir: 0, on: true });
  const again = newSim({ save: g }); assert.ok(again.S.back[cell(10, 44)] & BACK.relay, 'an old relay moved to the back wall'); assert.equal(again.S.piece[cell(10, 44)], 0); assert.equal(again.S.relays.length, 2);
});

test('#349: lumps on a lift\'s head are swept off to its tipping side; with rock there, the bucket takes them', () => {
  const sim = lab(); lift(sim, 8, 44, 38, 1); fill(sim, 9, 39, 16, 44, 'stone');
  for (let i = 0; i < 3; i++) drop(sim, 8, 37, 'copper', i, 0);
  run(sim, 6); assert.equal(lumpsIn(sim, 8, 37, 8, 37), 0); assert.equal(lumpsIn(sim, 9, 38, 16, 44), 3, 'they went down on the tipping side');
  const b = lab(); lift(b, 8, 44, 38, 1); fill(b, 9, 30, 9, 37, 'stone'); fill(b, 9, 39, 16, 44, 'stone');
  for (let i = 0; i < 3; i++) drop(b, 8, 37, 'copper', i, 0);
  run(b, 12); assert.equal(lumpsIn(b, 8, 37, 8, 37), 0); assert.equal(lumpsIn(b, 9, 38, 16, 44), 3);
});
