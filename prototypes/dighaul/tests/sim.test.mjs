// Dig and Haul: the rules, played in node. Each test stages a small scene and asserts the RULE (not a tuning number):
// lumps are physical, every rig piece delivers, capacity backs up and spills, the signal limits everything, each
// layer's hazard bites and has its answer, upgrades are read, saves round-trip, and a bot builds a working first line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, cell, rich, carve, fill, drop, lumpsIn, put, W, G } from './helpers.mjs';
import { H, SUB, SW, HQ, P, BACK, F } from '../js/sim/defs.js';
import { firstLine, secondLevel } from '../tools/bot.mjs';

/** A stone box with an open room inside (x 3..16, y 30..44), everything unlocked and in signal. */
function lab(o = {}) { const sim = newSim(o); rich(sim); fill(sim, 2, 29, 17, 46, 'stone'); carve(sim, 3, 30, 16, 44); put(sim, 3, 44); return sim; }
const lumpAt = (sim, x, y, cx, cy) => sim.S.lk[(y * SUB + cy) * SW + x * SUB + cx];
const pour = (sim, x, y, n, kind = 'copper', every = 4) => { let done = 0; return () => { if (done < n && sim.S.tick % every === 0 && drop(sim, x, y, kind)) done++; return done; }; };

test('the ground: same seed, same ground; a sure first seam; plentiful ore in every layer', () => {
  const a = newSim({ seed: 7 }), b = newSim({ seed: 7 }), c = newSim({ seed: 8 });
  assert.deepEqual([...a.S.tile], [...b.S.tile]); assert.deepEqual([...a.S.ore], [...b.S.ore]);
  assert.notDeepEqual([...a.S.ore], [...c.S.ore]);
  assert.equal(a.D.lumps[a.S.ore[cell(17, G + 3)]].key, 'copper');
  for (const seed of [1, 2, 3]) {
    const s = newSim({ seed }), per = s.D.layers.map(() => ({ n: 0, ore: 0, kinds: new Set() }));
    for (let y = G; y < G + s.D.bedrock - 2; y++) for (let x = 1; x < W - 1; x++) { const q = per[s.D.layerAt(y)], k = s.S.ore[cell(x, y)]; if (s.S.tile[cell(x, y)]) q.n++; if (k) { q.ore++; q.kinds.add(s.D.lumps[k].key); } }
    per.forEach((q, i) => { assert.ok(q.ore / q.n > 0.14 && q.ore / q.n < 0.4, `seed ${seed} layer ${i}: ${Math.round(q.ore / q.n * 100)}% ore`); for (const o of s.D.layers[i].ores) assert.ok(q.kinds.has(o.k), `seed ${seed}: ${o.k} in layer ${i}`); });
    assert.ok(per[4].kinds.has('starglass'), 'starglass at the bottom');
  }
});

test('digging is easy: run into rock and it breaks in well under a second; soil vanishes, ore and stone drop lumps', () => {
  const sim = newSim(); const S = sim.S;
  const evs = run(sim, 3, 0, 1);
  assert.ok(S.m.y >= G + 6, `3 s of holding down dug ${S.m.y - G + 1} tiles`);
  assert.equal(S.lumps, 4, 'soil leaves nothing behind; the one coal tile on the way dropped its lumps');
  const sim2 = lab(); fill(sim2, 4, 44, 4, 44, 'soil', 'copper', 5); fill(sim2, 5, 44, 5, 44, 'stone');
  sim2.act('head', 1); run(sim2, 4, 1, 0);
  assert.equal(lumpsIn(sim2, 3, 30, 16, 44), 5 + 2, 'five copper from the ore tile, two rubble from the stone');
  assert.ok(evs.some(e => e.type === 'dug'));
});

test('there is no bag: the machine carries nothing, anywhere in its state or its save', () => {
  const sim = lab(); for (let n = 0; n < 6; n++) drop(sim, 6, 44, 'copper', n % 3, 0);
  run(sim, 1); const before = lumpsIn(sim, 3, 30, 16, 44);
  run(sim, 3, 1, 0); run(sim, 3, -1, 0);
  assert.equal(lumpsIn(sim, 3, 30, 16, 44), before, 'driving over lumps picks none up');
  const text = JSON.stringify(sim.serialize().m).toLowerCase();
  for (const word of ['bag', 'carry', 'cargo', 'hold', 'inventory']) assert.ok(!text.includes(word), `the machine has no "${word}"`);
});

test('lumps are things: they fall, heap at a slope, and spill over an edge', () => {
  const sim = lab(); fill(sim, 3, 40, 9, 44, 'stone');                 // a ledge with a pit to its right (x 10..16, floor 44)
  const p = pour(sim, 9, 31, 30); run(sim, 12, 0, 0, () => { p(); });
  run(sim, 4);
  const onLedge = lumpsIn(sim, 3, 30, 9, 39), inPit = lumpsIn(sim, 10, 30, 16, 44);
  assert.equal(onLedge + inPit, 30, 'none lost');
  assert.ok(inPit >= 8, `the heap spilled over the edge (${inPit} in the pit)`);
  assert.ok(onLedge >= 6, `and the rest lie in a heap on the ledge (${onLedge})`);
  let top = 0; for (let cy = 0; cy < 3; cy++) for (let cx = 0; cx < 3; cx++) if (lumpAt(sim, 9, 36, cx, cy)) top++;
  assert.equal(top, 0, 'a heap is a slope, not a tower');
});

test('a belt carries lumps along and off its end; into an HQ intake they pay', () => {
  const sim = newSim(); const S = sim.S, y = HQ.y;
  for (let x = 14; x <= 20; x++) assert.ok(sim.act('place', 'belt', cell(x, y), 1));
  const credits = S.hq.credits;
  const p = pour(sim, 14, y, 5); run(sim, 16, 0, 0, () => { p(); });
  assert.equal(S.stats.delivered, 5); assert.equal(S.hq.stock.copper, 5);
  assert.equal(S.hq.credits, credits + 5 * sim.K.price(sim.D.lumpId.copper));
  assert.equal(S.lumps, 0);
});

test('capacity: a belt carries only so much; more piles up on it and spills off the back', () => {
  const sim = lab(); for (let x = 6; x <= 14; x++) sim.act('place', 'belt', cell(x, 40), 1);   // a belt bridge, open below
  const p = pour(sim, 6, 31, 60, 'copper', 2);                       // 15 a second onto a belt that takes 5
  let high = 0; run(sim, 5, 0, 0, () => { p(); high = Math.max(high, lumpsIn(sim, 6, 37, 7, 39)); });
  assert.ok(high >= 3, `lumps stacked up over the belt (${high} above it)`);
  run(sim, 25);
  const off = lumpsIn(sim, 3, 41, 7, 44), end = lumpsIn(sim, 12, 41, 16, 44);
  assert.ok(off >= 3, `some spilled off the back of the belt (${off})`);
  assert.ok(end >= 20, `the rest rode to the end (${end})`);
  assert.equal(off + end, 60, 'none lost');
});

test('a bucket lift scoops from its open bottom tile, climbs, and tips into the tile beside its top', () => {
  const sim = lab(); for (let y = 44; y >= 40; y--) sim.act('place', 'lift', cell(8, y), 1);
  fill(sim, 9, 41, 16, 44, 'stone');                                  // a shelf beside the top of the lift
  assert.equal(sim.S.lifts.length, 1); assert.equal(sim.S.lifts[0].len, 5);
  for (let n = 0; n < 6; n++) drop(sim, 7, 44, 'copper', n % 3, n < 3 ? 1 : 0);
  for (let x = 6; x <= 7; x++) sim.act('place', 'belt', cell(x, 44), 1);
  run(sim, 20);
  assert.equal(lumpsIn(sim, 9, 38, 16, 40), 6, 'all six are on the shelf, five tiles up');
  assert.equal(lumpsIn(sim, 3, 41, 8, 44), 0);
});

test('a lift has no height limit: a twelve-tall column is one lift that carries lumps to its top (#334), and its rate is its buckets', () => {
  const sim = lab();
  for (let y = 44; y >= 33; y--) sim.act('place', 'lift', cell(8, y), 1);
  fill(sim, 9, 34, 16, 44, 'stone');
  assert.equal(sim.S.lifts.length, 1); assert.equal(sim.S.lifts[0].len, 12);
  assert.equal(sim.rig.canPlace('lift', cell(8, 32)).note, '', 'no warning about height');
  for (let n = 0; n < 3; n++) drop(sim, 8, 44, 'copper', n, 2);
  run(sim, 20);
  assert.equal(lumpsIn(sim, 9, 33, 16, 33), 3, 'all three rode the whole stack and tipped out at the very top');
  assert.equal(lumpsIn(sim, 0, 34, 16, 44) - lumpsIn(sim, 8, 34, 8, 44), 0, 'none dropped out at the join');
  // rate: lumps a second = bucket size x speed
  const s2 = lab(); for (let y = 44; y >= 41; y--) s2.act('place', 'lift', cell(8, y), 1); fill(s2, 9, 42, 13, 44, 'stone');
  for (let x = 4; x <= 7; x++) s2.act('place', 'belt', cell(x, 44), 1); for (let x = 9; x <= 13; x++) s2.act('place', 'belt', cell(x, 41), 1);   // (a belt takes them away from the top)
  const p = pour(s2, 4, 42, 80, 'copper', 3); run(s2, 6, 0, 0, () => { p(); });
  const a = lumpsIn(s2, 9, 30, 16, 44); run(s2, 10, 0, 0, () => { p(); }); const rate = (lumpsIn(s2, 9, 30, 16, 44) - a) / 10;
  assert.ok(Math.abs(rate - s2.K.val('buckets') * s2.K.val('liftspeed')) < 0.35, `${rate} a second`);
  s2.S.hq.up.buckets = 2; const a2 = lumpsIn(s2, 9, 30, 16, 44); run(s2, 8, 0, 0, () => { p(); });
  assert.ok((lumpsIn(s2, 9, 30, 16, 44) - a2) / 8 > rate * 1.4, 'bigger buckets carry more');
});

test('a transfer: one lift tips into the open bottom tile of the next, in the column beside it, and so on up', () => {
  const sim = lab(); const max = 6;
  for (let k = 0; k < max; k++) sim.act('place', 'lift', cell(8, 44 - k), 1);                 // 44 .. 39, tips right at 39
  for (let k = 0; k < max; k++) sim.act('place', 'lift', cell(9, 44 - max + 1 - k), 1);       // 39 .. 34, tips right at 34
  fill(sim, 10, 35, 16, 44, 'stone');
  assert.equal(sim.S.lifts.length, 2);
  const p = pour(sim, 7, 43, 6, 'copper', 20); sim.act('place', 'belt', cell(7, 44), 1); run(sim, 30, 0, 0, () => { p(); });
  assert.equal(lumpsIn(sim, 10, 34, 16, 34), 6, 'six lumps went up both lifts: eleven tiles (the second lift hangs in the open shaft and loses none)');
  assert.equal(sim.S.lifts.every(l => l.state === 'run'), true);
});

test('a lift stops while its top is blocked, and says so; it runs again when the way is clear', () => {
  const sim = lab(); for (let y = 44; y >= 41; y--) sim.act('place', 'lift', cell(8, y), 1);
  fill(sim, 9, 41, 16, 44, 'stone');
  for (let n = 0; n < 3; n++) drop(sim, 8, 44, 'copper', n, 2);
  run(sim, 10);
  assert.equal(sim.S.lifts[0].state, 'blocked'); assert.equal(sim.rig.status(cell(8, 42)).state, 'bad');
  carve(sim, 9, 41, 12, 41); run(sim, 10);
  assert.equal(lumpsIn(sim, 9, 41, 12, 41), 3);
});

test('a chute staircase slides lumps down and sideways for nothing', () => {
  const sim = lab(); fill(sim, 3, 36, 16, 44, 'stone');
  for (let k = 0; k < 5; k++) { carve(sim, 5 + k, 35 + k, 5 + k, 35 + k); if (k) carve(sim, 5 + k, 34 + k, 5 + k, 34 + k); sim.act('place', 'chute', cell(5 + k, 35 + k), 1); }
  carve(sim, 10, 39, 12, 39);
  for (let n = 0; n < 5; n++) { drop(sim, 5, 33, 'copper'); run(sim, 1); }
  run(sim, 6);
  assert.equal(lumpsIn(sim, 9, 39, 12, 39), 5, 'all five came out at the foot, 5 across and 4 down');
});

test('a hopper swallows what falls in, holds it, lets it out at its rate, and overflows when full', () => {
  const sim = lab(); sim.act('place', 'hopper', cell(8, 40));
  const cap = sim.K.val('hoppers'); sim.act('hopper', cell(8, 40), 0);   // hold
  const p = pour(sim, 8, 31, cap + 5, 'copper', 2); run(sim, 8, 0, 0, () => { p(); }); run(sim, 4);
  const h = sim.S.objs.get(cell(8, 40));
  assert.equal(h.store.length, cap); assert.equal(lumpsIn(sim, 3, 30, 16, 44), 5, 'five more than it holds lie outside it');
  assert.equal(lumpsIn(sim, 8, 41, 8, 44), 0, 'held: nothing let out');
  sim.act('hopper', cell(8, 40), 1); run(sim, 5);
  const slow = lumpsIn(sim, 3, 41, 16, 44);
  assert.ok(Math.abs(slow - 5 * 30 / sim.T.hopperSlow) <= 2, `slow let out ${slow} in 5 s`);
  sim.act('hopper', cell(8, 40), 2); run(sim, 30);
  assert.equal(h.store.length, 0);
});

test('a sorter drops the ticked kinds through its trapdoor; a splitter sends every second lump down', () => {
  const sim = lab(); for (let x = 5; x <= 12; x++) sim.act('place', x === 8 ? 'sorter' : 'belt', cell(x, 40), 1);
  fill(sim, 13, 41, 16, 44, 'stone');
  const kinds = ['copper', 'rubble', 'rubble', 'copper', 'rubble', 'copper'];
  let n = 0; run(sim, 30, 0, 0, () => { if (n < kinds.length && sim.S.tick % 20 === 0) drop(sim, 5, 39, kinds[n++]); });
  const under = [], shelf = [];
  for (let sy = 41 * SUB; sy < 45 * SUB; sy++) for (let sx = 3 * SUB; sx < 13 * SUB; sx++) if (sim.S.lk[sy * SW + sx]) under.push(sim.D.lumps[sim.S.lk[sy * SW + sx]].key);
  for (let sy = 38 * SUB; sy < 41 * SUB; sy++) for (let sx = 13 * SUB; sx < 17 * SUB; sx++) if (sim.S.lk[sy * SW + sx]) shelf.push(sim.D.lumps[sim.S.lk[sy * SW + sx]].key);
  assert.deepEqual(under, ['rubble', 'rubble', 'rubble']); assert.deepEqual(shelf, ['copper', 'copper', 'copper']);
  sim.act('sorter', cell(8, 40), 'copper');
  assert.ok(sim.S.objs.get(cell(8, 40)).drop.copper, 'ticking a kind makes it drop too');
  const s2 = lab(); for (let x = 5; x <= 12; x++) s2.act('place', x === 8 ? 'splitter' : 'belt', cell(x, 40), 1);
  n = 0; run(s2, 40, 0, 0, () => { if (n < 10 && s2.S.tick % 20 === 0) { drop(s2, 5, 39, 'copper'); n++; } });
  assert.equal(lumpsIn(s2, 3, 41, 10, 44), 5, 'five under the splitter'); assert.equal(lumpsIn(s2, 11, 41, 16, 44), 5, 'five off the end');
});

test('a tube carries lumps up and round a corner with no height limit, one to a tile', () => {
  const sim = lab(); fill(sim, 9, 34, 16, 44, 'stone');
  for (let y = 43; y >= 33; y--) sim.act('place', 'tube', cell(8, y), 3);     // up
  sim.act('place', 'tube', cell(8, 32), 0);                                    // then right, out onto the shelf
  for (let n = 0; n < 4; n++) drop(sim, 8, 44, 'lodestone', n % 3, n < 3 ? 2 : 1);
  run(sim, 25);
  assert.equal(lumpsIn(sim, 9, 31, 16, 33), 4, 'four heavy lumps, eleven tiles up');
  assert.ok(sim.S.tubes.every(t => !t.k));
});

test('range: the machine cannot leave the signal, nothing can be built outside it, a relay extends it', () => {
  const sim = newSim(); const S = sim.S; S.hq.credits = 1e5;
  let y = G; while (S.sig[cell(19, y)]) y++;
  assert.ok(y - G > 8 && y - G < 22, `the first signal ends ${y - G} tiles down`);
  carve(sim, 19, G, 19, y - 1); put(sim, 19, y - 1);
  const evs = run(sim, 2, 0, 1);
  assert.equal(S.m.y, y - 1, 'it will not drive out of the signal'); assert.ok(evs.some(e => e.type === 'nosignal'));
  carve(sim, 17, y, 17, y);
  assert.equal(sim.rig.canPlace('belt', cell(17, y)).ok, false);
  assert.match(sim.rig.canPlace('belt', cell(17, y)).why, /signal/i);
  assert.ok(sim.act('place', 'relay', cell(19, y - 1)));
  assert.ok(S.sig[cell(19, y + 3)], 'the relay carries it on');
  run(sim, 2, 0, 1); assert.ok(S.m.y > y, 'and the machine goes on down');
});

test('range: a line beyond a relay stops when the relay goes, and a relay outside the signal carries nothing', () => {
  const sim = newSim(); const S = sim.S; S.hq.credits = 1e5;
  let y = G; while (S.sig[cell(12, y)]) y++;
  carve(sim, 8, y - 1, 16, y + 4);
  sim.act('place', 'relay', cell(12, y - 1));
  for (let x = 9; x <= 13; x++) assert.ok(sim.act('place', 'belt', cell(x, y + 3), 1));
  assert.ok(sim.act('place', 'relay', cell(12, y + 4)), 'a second relay, inside the first one\'s reach');
  drop(sim, 9, y + 3, 'copper', 1, 1); run(sim, 1.5);
  const moved = lumpsIn(sim, 9, y + 3, 9, y + 3) === 0; assert.ok(moved, 'the belt runs inside the relay\'s signal');
  sim.act('remove', cell(12, y - 1));
  assert.equal(S.sig[cell(11, y + 3)], 0, 'the second relay went dark with the first');
  const at = JSON.stringify([...S.lk.entries()].filter(e => e[1])); run(sim, 3);
  assert.equal(JSON.stringify([...S.lk.entries()].filter(e => e[1])), at, 'the belt has stopped');
  assert.equal(sim.rig.status(cell(11, y + 3)).state, 'bad');
});

test('pieces cost credits and taking one down gives the whole price back (#336)', () => {
  const sim = newSim(); const S = sim.S, c0 = S.hq.credits, cost = sim.D.piece.lift.cost;
  assert.ok(sim.act('place', 'lift', cell(15, HQ.y), 1)); assert.equal(S.hq.credits, c0 - cost);
  assert.equal(sim.act('remove', cell(15, HQ.y)), 'Bucket lift');
  assert.equal(S.hq.credits, c0, 'the whole price back');
  for (const p of sim.D.pieces) { if (!sim.K.unlocked(p.key)) continue; const c = cell(14, HQ.y), before = S.hq.credits; assert.ok(sim.act('place', p.key, c, 1), p.key); sim.act('remove', c); assert.equal(S.hq.credits, before, `${p.name}: placed and taken down costs nothing`); }
  assert.equal(sim.D.line.salvage, undefined, 'no Careful salvage upgrade any more');
  S.hq.credits = 3; assert.equal(sim.rig.canPlace('lift', cell(15, HQ.y)).ok, false);
  assert.equal(sim.rig.canPlace('sorter', cell(15, HQ.y)).ok, false, 'a locked piece cannot be placed');
});

test('gravel: digging under loose gravel brings it down as rubble, tile after tile', () => {
  const sim = lab(); fill(sim, 6, 38, 6, 43, 'gravel'); fill(sim, 6, 44, 6, 44, 'soil');
  put(sim, 5, 44); const evs = run(sim, 4, 1, 0);
  assert.equal(evs.filter(e => e.type === 'gravelfall').length, 6, 'the whole column came down');
  assert.ok(lumpsIn(sim, 3, 30, 16, 44) >= 6 * sim.T.gravelLumps - 2);
});

test('wet clay swallows lumps left on it; a platform in the dug-out floor keeps them', () => {
  const sim = lab({ tuning: { mudTime: 5 } }); fill(sim, 3, 45, 16, 45, 'clay'); carve(sim, 3, 44, 16, 44);
  fill(sim, 3, 44, 16, 44, 'clay'); carve(sim, 3, 43, 16, 43);
  carve(sim, 10, 44, 10, 44); sim.act('place', 'deck', cell(10, 44));
  drop(sim, 6, 42, 'silver'); drop(sim, 10, 42, 'silver');
  const evs = run(sim, 8);
  assert.equal(lumpsIn(sim, 6, 43, 6, 43), 0, 'the one on the clay is gone'); assert.equal(lumpsIn(sim, 10, 43, 10, 43), 1, 'the one on the deck is safe');
  assert.equal(evs.filter(e => e.type === 'sunk').length, 1); assert.equal(sim.S.stats.lost, 1);
});

test('hot rock: belts beside it burn out unless they are steel; the machine overheats and cools', () => {
  const sim = lab({ tuning: { burnTime: 4 } }); const S = sim.S;
  for (let x = 5; x <= 9; x++) { sim.act('place', 'belt', cell(x, 44), 1); S.hot[cell(x, 44)] = x >= 7 ? 1 : 0; }
  const evs = run(sim, 6);
  assert.equal(evs.filter(e => e.type === 'burnt').length, 3); assert.ok(S.objs.get(cell(8, 44)).burnt); assert.ok(!S.objs.get(cell(5, 44)).burnt);
  drop(sim, 5, 43, 'gold'); run(sim, 8);
  assert.equal(lumpsIn(sim, 8, 43, 16, 44), 0, 'nothing rides past a burnt belt'); assert.equal(sim.rig.status(cell(8, 44)).state, 'bad');
  const c0 = S.hq.credits; sim.act('remove', cell(8, 44)); assert.equal(S.hq.credits, c0, 'a burnt belt gives nothing back');
  S.hq.up.steel = 1; sim.act('place', 'belt', cell(8, 44), 1); run(sim, 6); assert.ok(!S.objs.get(cell(8, 44)).burnt, 'steel belts do not burn');
  put(sim, 12, 44); S.hot[cell(12, 44)] = 1;
  const e2 = run(sim, 100 / sim.T.heatUp + 1); assert.ok(e2.some(e => e.type === 'overheat')); assert.ok(S.m.over);
  fill(sim, 13, 44, 13, 44, 'stone'); sim.act('head', 1); run(sim, 2, 1, 0); assert.ok(S.tile[cell(13, 44)], 'overheated: the drill will not turn');
  S.hot[cell(12, 44)] = 0; run(sim, 5); assert.ok(!S.m.over);
  S.hq.up.cooling = 2; S.hot[cell(12, 44)] = 1; run(sim, 30); assert.equal(S.m.heat, 0, 'full cooling: no heat at all');
});

test('heavy lumps: a plain lift leaves them in its boot, belts carry them at half speed', () => {
  const sim = lab(); const S = sim.S; S.hq.up.heavy = 0;
  for (let y = 44; y >= 41; y--) sim.act('place', 'lift', cell(8, y), 1); fill(sim, 9, 42, 16, 44, 'stone');
  drop(sim, 8, 44, 'lodestone', 0, 2); drop(sim, 8, 44, 'copper', 1, 2);
  const evs = run(sim, 8);
  assert.equal(lumpsIn(sim, 9, 30, 16, 41), 1); assert.equal(lumpsIn(sim, 8, 44, 8, 44), 1); assert.ok(evs.some(e => e.type === 'tooheavy'));
  S.hq.up.heavy = 1; run(sim, 8); assert.equal(lumpsIn(sim, 9, 30, 16, 41), 2, 'heavy buckets lift it');
  const s2 = lab(); for (let x = 4; x <= 15; x++) s2.act('place', 'belt', cell(x, 44), 1); for (let x = 4; x <= 15; x++) s2.act('place', 'belt', cell(x, 40), 1);
  drop(s2, 4, 43, 'lodestone'); drop(s2, 4, 39, 'copper'); run(s2, 4);
  const xOf = y => { for (let sx = 0; sx < SW; sx++) for (let cy = 0; cy < 3; cy++) if (s2.S.lk[(y * SUB + cy) * SW + sx]) return sx; return -1; };
  assert.ok(xOf(40) - 4 * SUB > (xOf(44) - 4 * SUB) * 1.6, 'the copper has gone nearly twice as far');
});

test('the plough pushes lumps along a floor; without it the machine drives past them', () => {
  const sim = lab(); const S = sim.S; S.hq.up.plough = 0;
  for (let n = 0; n < 3; n++) drop(sim, 6, 44, 'copper', n, 2);
  run(sim, 1); put(sim, 4, 44); run(sim, 1.2, 1, 0);
  assert.equal(lumpsIn(sim, 6, 44, 6, 44), 3, 'no plough: they stay where they were');
  S.hq.up.plough = 1; put(sim, 4, 44); run(sim, 1.4, 1, 0);
  assert.equal(lumpsIn(sim, 6, 44, 6, 44), 0); assert.equal(lumpsIn(sim, 3, 44, 16, 44), 3, 'pushed along, none lost');
  assert.ok(lumpsIn(sim, S.m.x + 1, 44, 16, 44) === 3, 'they are ahead of the machine');
});

test('getting about: a one-tile hop on the base machine, rails to climb, thrusters to fly', () => {
  const sim = lab(); const S = sim.S; S.hq.up.thrust = 0; S.m.fuel = sim.K.val('thrust');
  fill(sim, 5, 44, 16, 44, 'stone'); put(sim, 4, 44);
  run(sim, 0.4, 0, -1); run(sim, 2, 1, 0, s => s.S.m.x < 5); run(sim, 1);
  assert.deepEqual([S.m.x, S.m.y], [5, 43], 'hopped up a one-tile step');
  fill(sim, 7, 41, 16, 43, 'stone'); put(sim, 6, 43); S.m.fuel = sim.K.val('thrust');
  run(sim, 1.5, 0, -1); run(sim, 1);
  assert.equal(S.m.y, 43, 'a three-tile wall is too high to hop');
  for (let y = 43; y >= 40; y--) sim.act('place', 'rail', cell(6, y));
  run(sim, 2, 0, -1); run(sim, 2, 1, 0, s => s.S.m.x < 7); run(sim, 1);
  assert.deepEqual([S.m.x, S.m.y], [7, 40], 'climbed the rail and stepped off its top');
  S.hq.up.thrust = 2; put(sim, 4, 44); run(sim, 1); run(sim, 1.2, 0, -1);
  assert.ok(S.m.y <= 39, `thrusters carried it up ${44 - S.m.y} tiles`);
  run(sim, 4); assert.equal(S.m.y, 44, 'and it came back down when the fuel ran out');
});

test('a blast charge clears a block of rock and wrecks the rig in it', () => {
  const sim = lab(); const S = sim.S; fill(sim, 3, 40, 16, 43, 'stone', 'iron', 3); put(sim, 8, 44);
  sim.act('place', 'belt', cell(9, 44), 1); const c0 = S.hq.credits;
  assert.ok(sim.act('charge')); assert.equal(sim.act('charge'), false, 'one at a time');
  put(sim, 3, 44); const evs = run(sim, sim.T.chargeFuse + 1);
  assert.ok(evs.some(e => e.type === 'blast')); assert.equal(S.tile[cell(8, 43)], 0); assert.equal(S.tile[cell(7, 43)], 0); assert.ok(S.tile[cell(10, 43)]);
  assert.equal(S.objs.has(cell(9, 44)), false, 'the belt in the blast is gone'); assert.equal(S.hq.credits, c0 - sim.T.chargeCost, 'and paid nothing back');
  assert.ok(lumpsIn(sim, 3, 30, 16, 46) >= 9, 'the ore in the blast dropped as lumps');
  S.hq.up.charges = 0; S.m.chargeAt = 0; assert.equal(sim.act('charge'), false, 'no charges before the upgrade');
});

test('drill heads: the right head is fast, the wrong one slow, hard rock needs the Cutter', () => {
  const time = (rock, head, up = {}) => { const sim = lab(); Object.assign(sim.S.hq.up, { autohead: 0 }, up); fill(sim, 4, 44, 4, 44, rock); sim.act('head', head); let t = 0; run(sim, 20, 1, 0, () => { t++; return !!sim.S.tile[cell(4, 44)]; }); return sim.S.tile[cell(4, 44)] ? Infinity : t / 30; };
  assert.ok(time('soil', 0) < 0.4); assert.ok(time('stone', 1) < 0.8);
  assert.ok(time('stone', 0) > time('stone', 1) * 2.5, 'the Auger is slow in stone');
  assert.equal(time('basalt', 1), Infinity, 'nothing but the Cutter cuts basalt'); assert.ok(time('basalt', 2) < 1.2);
  assert.ok(time('stone', 0, { autohead: 1 }) < time('stone', 1) + 0.1, 'auto head fits the Breaker by itself');
  assert.ok(time('stone', 1, { drill: 4 }) < time('stone', 1) * 0.5, 'the drill motor is read');
  const sim = newSim(); assert.equal(sim.act('head'), false, 'only the Auger at the start');
});

test('upgrades: every line is read by the game, tiers are held back by the HQ stage, stock is spent', () => {
  const sim = newSim(); const S = sim.S, K = sim.K;
  for (const l of sim.D.lines) { const before = K.val(l.key); S.hq.up[l.key] = l.levels.length; assert.notEqual(K.val(l.key), before, `${l.key} changes its number`); S.hq.up[l.key] = 0; assert.match(l.text, /\{[vn]\}|new piece|drill head|by itself|carry|no longer/i); }
  S.hq.credits = 1e6; S.hq.stock = { copper: 100, coal: 100 };
  assert.equal(K.canUpgrade('thrust').ok, false); assert.match(K.canUpgrade('thrust').why, /stage 2/);
  assert.ok(sim.act('upgrade', 'drill')); assert.equal(K.lv('drill'), 1);
  assert.ok(sim.act('hqup')); assert.equal(S.hq.level, 2); assert.equal(S.hq.stock.copper, 85); assert.equal(S.hq.stock.coal, 90);
  assert.ok(sim.act('upgrade', 'thrust')); assert.equal(S.hq.stock.coal, 70); assert.equal(S.m.fuel, K.val('thrust'));
  assert.match(K.canUpgrade('buckets').why, /iron/);
  assert.equal(sim.rig.canPlace('sorter', cell(15, HQ.y)).ok, false); sim.act('upgrade', 'sorter'); assert.ok(sim.rig.canPlace('sorter', cell(15, HQ.y)).ok);
  const r0 = S.sig.reduce((a, b) => a + b, 0); sim.act('upgrade', 'aerial'); assert.ok(S.sig.reduce((a, b) => a + b, 0) > r0, 'a bigger aerial reaches further');
  // every HQ stage can be reached, and the last one is the goal
  rich(sim, { signal: false }); S.hq.level = 1; let n = 0; while (sim.act('hqup')) n++; assert.equal(n, sim.D.hq.length - 1); assert.equal(K.canHq().done, true);
  for (const l of sim.D.lines) while (sim.act('upgrade', l.key)); for (const l of sim.D.lines) assert.equal(K.canUpgrade(l.key).done, true, `${l.key} can be bought to the end`);
  for (const p of sim.D.pieces) assert.ok(K.unlocked(p.key));
});

test('a save holds everything: the same game comes back, and plays on the same', () => {
  const sim = lab(); const S = sim.S;
  for (let x = 5; x <= 8; x++) sim.act('place', 'belt', cell(x, 44), 1); for (let y = 44; y >= 41; y--) sim.act('place', 'lift', cell(9, y), -1);
  sim.act('place', 'hopper', cell(12, 40)); sim.act('place', 'tube', cell(14, 44), 3); sim.act('place', 'sorter', cell(4, 44), 1); sim.act('sorter', cell(4, 44), 'coal');
  sim.act('place', 'rail', cell(9, 43)); sim.act('place', 'lamp', cell(5, 43)); sim.act('place', 'relay', cell(15, 44)); sim.act('place', 'chute', cell(13, 43), -1); sim.act('hopper', cell(12, 40), 2);
  const p = pour(sim, 5, 42, 20, 'copper', 3), p2 = pour(sim, 12, 36, 8, 'iron', 5); run(sim, 7, 1, 0, () => { p(); p2(); });
  const g = JSON.parse(JSON.stringify(sim.serialize()));
  const again = newSim({ save: g });
  assert.deepEqual(again.serialize(), g, 'saved, loaded and saved again: the same');
  const a = run(sim, 6, -1, 0), b = run(again, 6, -1, 0);
  assert.deepEqual(again.serialize(), JSON.parse(JSON.stringify(sim.serialize())), 'and six seconds on, still the same');
  assert.equal(a.length, b.length);
  assert.equal(again.S.back[cell(9, 43)], BACK.rail); assert.equal(again.S.piece[cell(12, 40)], P.hopper); assert.equal(again.S.flag[(44 * SUB + 2) * SW + 5 * SUB], F.solid);
});

test('a bot digs the first seam and builds a line that brings it home', () => {
  const sim = newSim({ seed: 3 }); const S = sim.S;
  const log = firstLine(sim);
  assert.ok(S.stats.delivered >= 12, `${S.stats.delivered} lumps reached HQ (${log.join('; ')})`);
  assert.ok(S.hq.credits > sim.T.startCredits, 'the line paid for itself');
  assert.ok(S.hq.stock.copper >= 10);
  assert.equal(H > 100, true);
});

test('the bot goes a level deeper: a transfer between two lifts, and everything it drills over the belt comes home', () => {
  for (const seed of [3, 11]) {
    const sim = newSim({ seed }); const S = sim.S; firstLine(sim);
    const before = S.stats.delivered, made = secondLevel(sim);
    assert.equal(S.lifts.length, 2, 'two lifts');
    assert.ok(made >= 4, `seed ${seed}: the bot drilled ${made} lumps on the lower level`);
    assert.ok(S.stats.delivered - before >= made - 2, `seed ${seed}: ${S.stats.delivered - before} of ${made} came home (${S.lumps} still lying)`);
    assert.ok(S.lifts.every(l => l.state === 'run'));
  }
});
