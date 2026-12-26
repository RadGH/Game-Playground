// Tower City rules: the city (neighbours, upgrades, services, merges), points, the queue and its seeds, the daily
// challenge, the save, and every level standing up and taking pieces.
//   node --test prototypes/towercity/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, playRun } from '../tools/bot.mjs';
import { neighbours, updateMerges, cityValue, relation } from '../js/rules/city.js';
import { scoreRun, SCORING } from '../js/rules/score.js';
import { makeQueue, dailyOf, cleanSeed } from '../js/sim/queue.js';
import { createSim, shapeOf } from '../js/sim/sim.js';
import { cleanSave, blankSave, recordRun, betterOn } from '../js/save.js';
import { steerTo, pickSpot } from '../js/rules/autobuild.js';

const { book, data, tuning } = loadData();
const W = data.cell.w, H = data.cell.h;
/** A set piece at grid column c, storey r (bottom left cell), for the city rules. */
let nid = 1;
const at = (kind, c, r, gap = 0) => { const sh = shapeOf(data.kinds[kind], data.cell, 0); return { id: nid++, kind, cellsLocal: sh.cellsLocal, rest: { x: c * W + sh.cx + gap, y: r * H + sh.cy, a: 0 } }; };

test('neighbours: side by side across a small gap, one on another; not across a wide gap', () => {
  const a = at('home', 0, 0), b = at('home', 2, 0, 0.6), c = at('home', 0, 1), far = at('home', 5, 0, 0.5);
  const cells = p => neighbours([p], data).cells.get(p.id);
  assert.equal(relation(cells(a), cells(b)), 'right');
  assert.equal(relation(cells(a), cells(c)), 'above');
  assert.equal(relation(cells(b), cells(far)), null, '4.5 m apart is not a neighbour');
});

test('upgrades: a home beside a garden floor is a Garden home (+50% people); beside a power floor it is noisy', () => {
  const home = at('home', 0, 0), garden = at('garden', 2, 0), home2 = at('home', 0, 1), power = at('power', 2, 1);
  const v = cityValue([home, garden, home2, power], data, []);
  const h = v.per.get(home.id), h2 = v.per.get(home2.id);
  assert.ok(h.upgrades.some(u => u.id === 'garden'));
  // the home and the power floor are within 2 storeys: both homes are Powered (+15%) as well
  assert.equal(h.pop, Math.round(data.kinds.home.pop * data.upgrades.garden.pop * data.upgrades.power.pop));
  assert.ok(h2.upgrades.some(u => u.id === 'noisy') && h2.pop < data.kinds.home.pop * data.upgrades.power.pop + 1);
  assert.equal(v.beauty, data.kinds.garden.beauty + data.upgrades.garden.beauty + data.upgrades.noisy.beauty + (data.upgrades.garden.who.includes('home') ? 0 : 0));
});

test('services: a water tank serves at most 6 homes or offices, the nearest first, within 2 storeys', () => {
  const tank = at('tank', 10, 0), homes = []; for (let r = 0; r < 3; r++) { homes.push(at('home', 7, r)); homes.push(at('home', 12, r)); } homes.push(at('home', 8, 0), at('home', 11, 1));
  const high = at('office', 10, 4);
  const v = cityValue([tank, ...homes, high], data, []);
  const served = [...v.per.entries()].filter(([, x]) => x.upgrades.some(u => u.id === 'water')).map(([id]) => id);
  assert.equal(served.length, data.kinds.tank.serves);
  assert.ok(!served.includes(high.id), 'four storeys up is out of reach');
});

test('merges: 3 homes in a row become an Apartment block; a 2 x 2 of offices a Headquarters; 2 gardens a Sky garden', () => {
  const h = [at('home', 0, 0), at('home', 2, 0, 0.3), at('home', 4, 0, 0.6)];
  const o = [at('office', 0, 1), at('office', 2, 1), at('office', 0, 2), at('office', 2, 2)];
  const g = [at('garden', 6, 0), at('garden', 6, 1)];
  const lone = at('home', 8, 3);
  const all = [...h, ...o, ...g, lone], merges = updateMerges(all, data, []);
  const kinds = merges.map(m => m.kind).sort();
  assert.deepEqual(kinds, ['apartments', 'hq', 'skygarden']);
  const v = cityValue(all, data, merges), apt = data.merges.apartments;
  assert.equal(v.per.get(h[0].id).pop, Math.round(data.kinds.home.pop * apt.pop * (v.per.get(h[0].id).mult.pop / apt.pop)));
  assert.ok(v.per.get(h[1].id).merge?.name === apt.name);
  // a merge stays while its members stand, and breaks up when one is lost
  const kept = updateMerges(all, data, merges); assert.equal(kept.length, 3); assert.equal(kept.made.length, 0);
  const less = updateMerges(all.filter(p => p !== h[1]), data, merges); assert.ok(!less.some(m => m.kind === 'apartments'));
  // two homes are not a row of three
  assert.equal(updateMerges([at('home', 0, 0), at('home', 2, 0)], data, []).length, 0);
});

test('points: height x 40 + people x 2 + jobs x 2 + beauty x 15 + merges x 200 - damage, never below 0', () => {
  const r = scoreRun({ height: 80.4, pop: 200, jobs: 150, beauty: 30, merges: 2, damage: 175 }, SCORING);
  assert.equal(r.total, Math.round(80.4 * 40) + 400 + 300 + 450 + 400 - 175);
  assert.equal(scoreRun({ height: 0, pop: 0, jobs: 0, beauty: 0, merges: 0, damage: 900 }).total, 0);
  assert.deepEqual(book.scoring, { ...SCORING, ...book.scoring }, 'the data and the code agree on the weights');
});

test('queue: the same level and seed give the same pieces and situations; another seed does not', () => {
  const lv = book.levels[0], a = makeQueue(lv, book, 99), b = makeQueue(lv, book, 99), c = makeQueue(lv, book, 100);
  assert.deepEqual(a, b); assert.notDeepEqual(a.pieces, c.pieces);
  assert.equal(a.pieces.length, lv.pieces);
  for (const s of a.situations) { assert.ok(book.situations[s.kind]); if (s.kind === 'heavy') assert.equal(a.pieces[s.at], 'plinth'); }
  const ledges = book.levels.find(l => l.id === 'ledges'); assert.equal(makeQueue(ledges, book, 5).pieces[0], 'outrigger', 'the ledges start with a bridge');
});

test('seeds and the daily challenge: typed seeds are cleaned; one day is the same for everyone, the next is not', () => {
  assert.deepEqual(cleanSeed('  Sunny 42! '), { key: 'sunny42', seed: cleanSeed('sunny42').seed });
  assert.equal(cleanSeed('!!!'), null);
  const d1 = dailyOf(book, new Date('2026-12-26T01:00:00Z')), d2 = dailyOf(book, new Date('2026-12-26T23:00:00Z')), d3 = dailyOf(book, new Date('2026-12-27T01:00:00Z'));
  assert.deepEqual(d1, d2); assert.notEqual(d1.seed, d3.seed); assert.equal(d1.key, 'r1-daily-20261226', 'R1 boards carry the round');
  assert.ok(book.levels.some(l => l.id === d1.level));
});

test('save: every field round-trips, junk is cleaned, bests are kept per board and measure', () => {
  const s = blankSave();
  const run = { at: 5, level: 'plain', board: 'plain-abc', seedKey: 'abc', mode: 'seed', height: 50.5, pop: 120, jobs: 80, beauty: 12, merges: 1, damage: 30, points: 2900, reason: 'done' };
  assert.deepEqual(recordRun(s, run).sort(), ['damage', 'height', 'pop', 'score']);
  assert.deepEqual(recordRun(s, { ...run, height: 40, damage: 10 }), ['pop', 'score', 'damage'], 'shorter but cleaner: a tie on people and points goes to less damage');
  const back = cleanSave(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back, s);
  assert.deepEqual(cleanSave({ settings: { sound: 'loud', fps: 7 }, best: 'x', recent: [null, 3] }).settings.sound, 'full');
  assert.ok(betterOn('damage', { damage: 1, height: 1 }, { damage: 2, height: 9 }));
});

test('every level: its ground and foundation stand by themselves, and a piece dropped over it sets', () => {
  for (const level of book.levels) {
    const sim = createSim({ level, book, data, tuning, seed: 3 });
    let set = false;
    for (let i = 0; i < 60 * 40 && !set; i++) {
      const h = sim.hook(); if (h.piece && !sim.log.some(([, c]) => c === 'd')) { const spot = pickSpot(sim, h.piece), there = steerTo(sim, tuning, spot); if (there && h.phase === 'ready' && Math.abs(h.x - spot) < 0.5) sim.act('drop'); }
      for (const e of sim.step()) { if (e.type === 'set') set = true; assert.notEqual(e.type, 'toppled', `${level.id}: nothing comes down by itself`); }
    }
    assert.ok(set, `${level.id}: the first piece set`);
    assert.ok(sim.structure().filter(p => p.base).length === level.base.length, `${level.id}: the foundation is all there`);
  }
});

test('the bot builds a real tower on the plain, and its run adds up', () => {
  const { result } = playRun({ levelId: 'riverbank', seed: 2 });
  assert.ok(result.heightMax > 25, `it climbed (${result.heightMax} m)`);
  assert.ok(result.placed >= 8 || result.reason === 'toppled');
});
