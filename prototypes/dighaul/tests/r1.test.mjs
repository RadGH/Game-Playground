// Dig and Haul R1: the owner's reports #336-#342, played in node.
//   #337 Lay as I drive (the build bar and driving are one mode), #338 a drag re-points belts the bar's way, free,
//   #340 a platform is flush with the top of its tile, #342 a belt ending against a lift's side feeds it.
//   (#336 the whole price back: sim.test.mjs, "pieces cost credits".)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run, cell, rich, carve, fill, drop, lumpsIn, put } from './helpers.mjs';
import { SUB, SW, P, BACK } from '../js/sim/defs.js';
import { strokeDir, startsOnSame } from '../js/ui/stroke.js';
import { createSaves, exportText, importText } from '../js/save.js';

function lab() { const sim = newSim(); rich(sim); fill(sim, 2, 29, 17, 46, 'stone'); carve(sim, 3, 30, 16, 44); put(sim, 3, 44); return sim; }
const lumpAt = (sim, x, y, cx, cy) => sim.S.lk[(y * SUB + cy) * SW + x * SUB + cx];

/** A drag across tiles the way the page does it (main.js strokeTo): the first step decides whether it keeps the bar's way. */
function drag(sim, key, cells, bar) {
  const def = sim.D.piece[key], keep = startsOnSame(sim, key, cells[0]); let { dir, dir4 } = bar;
  for (let n = 1; n < cells.length; n++) {
    ({ dir, dir4 } = strokeDir(def, cells[n - 1], cells[n], { dir, dir4, keep }));
    if (n === 1) sim.act('place', key, cells[0], def.dir === 'v4' ? dir4 : dir);
    sim.act('place', key, cells[n], def.dir === 'v4' ? dir4 : dir);
  }
  return { dir, dir4 };
}

test('#338: a drag that starts on a belt turns every belt it crosses to the bar\'s way, free; a new run takes the drag\'s way', () => {
  const sim = lab(); const S = sim.S;
  for (let x = 5; x <= 10; x++) sim.act('place', 'belt', cell(x, 44), -1);              // a run going left
  const c0 = S.hq.credits;
  const out = drag(sim, 'belt', [10, 9, 8, 7, 6, 5].map(x => cell(x, 44)), { dir: 1, dir4: 3 });   // bar says right, dragged leftwards
  assert.equal(out.dir, 1, 'the bar still says right');
  for (let x = 5; x <= 10; x++) assert.equal(S.objs.get(cell(x, 44)).dir, 1, `belt ${x} runs right`);
  assert.equal(S.hq.credits, c0, 'turning them was free');
  // a drag that starts on an empty tile lays a new run the way you drag, and turns any belt it crosses to match
  const c1 = S.hq.credits, o2 = drag(sim, 'belt', [12, 11, 10, 9].map(x => cell(x, 44)), { dir: 1, dir4: 3 });
  assert.equal(o2.dir, -1); for (let x = 9; x <= 12; x++) assert.equal(S.objs.get(cell(x, 44)).dir, -1);
  assert.equal(S.hq.credits, c1 - 2 * sim.D.piece.belt.cost, 'only the two new belts were paid for');
  // and the belts really run the new way
  drop(sim, 6, 43, 'copper'); run(sim, 1); assert.ok(lumpsIn(sim, 7, 43, 8, 44) >= 1, 'a lump on the right-running belt moved right');
});

test('#342: a belt ending against the side of a lift partway up feeds it; the lumps ride to the top', () => {
  const sim = lab(); const S = sim.S;
  for (let y = 44; y >= 37; y--) sim.act('place', 'lift', cell(8, y), 1);              // 8 tall, tips right at 37
  fill(sim, 9, 38, 16, 44, 'stone');                                                     // a shelf beside its top
  for (let x = 4; x <= 7; x++) sim.act('place', 'belt', cell(x, 41), 1);               // ends against the lift's side, 3 up
  let n = 0; run(sim, 25, 0, 0, () => { if (n < 10 && S.tick % 12 === 0 && drop(sim, 4, 40, 'copper')) n++; });
  assert.equal(n, 10);
  assert.equal(lumpsIn(sim, 9, 30, 16, 37), 10, 'all ten went in at the side and tipped out at the top');
  assert.equal(lumpsIn(sim, 3, 30, 7, 44), 0, 'none piled up at the end of the belt');
  // a chute that ends against its side feeds it too
  sim.act('place', 'chute', cell(7, 39), 1); drop(sim, 7, 39, 'iron', 0, 0);
  run(sim, 8); assert.equal(lumpsIn(sim, 3, 39, 7, 40), 0, 'the chute emptied into the lift');
  // heavy lumps need heavy buckets, at the side as at the bottom
  S.hq.up.heavy = 0; drop(sim, 4, 40, 'lodestone'); const evs = run(sim, 12);
  assert.ok(evs.some(e => e.type === 'tooheavy'), 'it says the lump is too heavy'); assert.equal(lumpsIn(sim, 7, 41, 7, 41), 1, 'and the lump waits at the end of the belt');
  // the top tile is not fed from the side it tips to (from the other side it is: report #344, r2.test.mjs)
  assert.equal(sim.rig.feedSide(cell(8, 37), 1, -1), false); assert.equal(sim.rig.feedSide(cell(8, 44), 1), false, 'the bottom is fed from inside');
});

test('#340: a platform is a floor across the top of its tile, flush with the ground: the machine drives over a shaft on it, lumps lie level, down drops through', () => {
  const sim = lab(); const S = sim.S;
  fill(sim, 3, 41, 16, 44, 'stone'); carve(sim, 8, 41, 8, 44); put(sim, 5, 40);            // ground at row 41 with a shaft at x 8
  assert.ok(sim.act('place', 'deck', cell(8, 41)), 'a platform at the top of the shaft');
  let flew = false; run(sim, 3, 1, 0, s => { flew ||= s.S.m.thrust; return s.S.m.x < 11; }); run(sim, 0.5);
  assert.deepEqual([S.m.x, S.m.y], [11, 40], 'drove straight over the shaft'); assert.equal(flew, false, 'on its tracks, not a thruster hop');
  drop(sim, 8, 39, 'copper'); run(sim, 2);
  assert.ok(lumpAt(sim, 8, 40, 0, 2) || lumpAt(sim, 8, 40, 1, 2) || lumpAt(sim, 8, 40, 2, 2), 'the lump lies on the platform, level with the ground beside it');
  assert.equal(lumpsIn(sim, 8, 41, 8, 44), 0, 'nothing fell into the shaft');
  for (let y = 41; y <= 44; y++) sim.act('place', 'rail', cell(8, y));
  put(sim, 8, 40); run(sim, 2, 0, 1); assert.equal(S.m.y, 44, 'down drops through the platform onto the ladder');
  run(sim, 3, 0, -1); run(sim, 0.5); assert.deepEqual([S.m.x, S.m.y], [8, 40], 'and climbs back up through it to stand on top');
});

test('#340: a save from before moves each old deck down a tile (the same floor); one with rock under it is paid back', () => {
  const sim = lab(); const S = sim.S;
  fill(sim, 3, 41, 16, 44, 'stone'); carve(sim, 8, 41, 8, 44);
  sim.act('place', 'deck', cell(8, 40)); sim.act('place', 'deck', cell(5, 40));
  const g = JSON.parse(JSON.stringify(sim.serialize())); g.v = 1; const c0 = g.hq.credits;
  const again = newSim({ save: g });
  assert.equal(again.S.piece[cell(8, 41)], P.deck, 'the deck over the shaft is now the platform in its top tile');
  assert.equal(again.S.piece[cell(8, 40)], 0); assert.equal(again.S.piece[cell(5, 40)], 0, 'the one on rock is gone');
  assert.equal(again.S.hq.credits, c0 + sim.D.piece.deck.cost, 'and paid back');
  assert.equal(again.serialize().v, 2);
  // the device store and a save file take both versions (a v2 save once failed the title's check and vanished)
  const mem = new Map(), store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) }, saves = createSaves(store);
  for (const v of [1, 2]) { const s = JSON.parse(JSON.stringify(sim.serialize())); s.v = v; saves.writeGame(s); assert.ok(saves.game(), `a v${v} save is offered`); assert.ok(importText(exportText(s)), `a v${v} file loads`); }
});

test('#337: Lay as I drive puts the picked piece along the machine\'s path: ladders up and down, belts sideways, platforms under it', () => {
  const sim = lab(); const S = sim.S;
  fill(sim, 3, 37, 16, 44, 'soil'); carve(sim, 3, 36, 16, 36); put(sim, 5, 36);
  assert.ok(sim.act('lay', 'rail'));
  run(sim, 6, 0, 1, s => s.S.m.y < 44); run(sim, 0.6);
  assert.equal(S.m.y, 44, 'drilled a shaft down');
  for (let y = 37; y <= 44; y++) assert.ok(S.back[cell(5, y)] & BACK.rail, `a ladder at ${y}`);
  run(sim, 6, 0, -1, s => s.S.m.y > 36); assert.equal(S.m.y, 36, 'and climbed straight back up it');
  run(sim, 3, 1, 0, s => s.S.m.x < 8); assert.equal(S.back[cell(7, 36)] & BACK.rail, 0, 'no ladders laid driving sideways');
  // belts as it drives along a floor, the bar's way
  sim.act('lay', 'belt', -1); put(sim, 9, 36); run(sim, 3, 1, 0, s => s.S.m.x < 13); run(sim, 0.5);
  for (let x = 9; x <= 13; x++) assert.equal(S.objs.get(cell(x, 36))?.dir, -1, `a left-running belt at ${x}`);
  // platforms under it across a gap: it never falls in
  sim.act('lay', null); carve(sim, 14, 37, 15, 40); put(sim, 13, 36); sim.act('lay', 'deck');
  let flew = false; run(sim, 3, 1, 0, s => { flew ||= s.S.m.thrust; return s.S.m.x < 16; }); run(sim, 0.5);
  assert.deepEqual([S.m.x, S.m.y], [16, 36], 'drove across the gap on the platforms it laid'); assert.equal(flew, false, 'on its tracks, not a thruster hop');
  assert.equal(S.piece[cell(14, 37)], P.deck); assert.equal(S.piece[cell(15, 37)], P.deck);
  // out of credits it says so and lays nothing
  sim.act('lay', 'belt', 1); S.hq.credits = 0; put(sim, 6, 36); const evs = run(sim, 2, -1, 0, s => s.S.m.x > 4);
  assert.ok(evs.some(e => e.type === 'laypoor')); assert.equal(S.piece[cell(4, 36)], 0);
  assert.equal(sim.act('lay', 'hopper'), false, 'a hopper is not laid along a path');
});
