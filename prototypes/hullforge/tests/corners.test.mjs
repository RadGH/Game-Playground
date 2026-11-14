// The automatic corners (sim/corners.js) as plain data: which gaps get which piece, in every orientation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGrid, put, has } from '../js/sim/grid.js';
import { cornerPlan, profileHeight, keepClearCells } from '../js/sim/corners.js';
import { makeItem } from '../js/sim/items.js';

// build from a side-view picture: rows top→bottom are y high→low, columns are x; extruded `depth` along z
function fromPicture(rows, { depth = 1, t = 'hull', plane = 'xy' } = {}) {
  const g = createGrid(); const H = rows.length;
  rows.forEach((row, i) => [...row].forEach((c, x) => {
    if (c !== '#') return; const y = H - 1 - i;
    for (let z = 0; z < depth; z++) {
      if (plane === 'xy') put(g, { x, y, z, t });
      else if (plane === 'xz') put(g, { x, y: z, z: y, t });     // the same picture lying flat (top view)
      else put(g, { x: z, y, z: x, t });                         // facing the other way (z runs along the picture)
    }
  }));
  return g;
}
const kinds = plan => plan.reduce((m, p) => ((m[p.kind] = (m[p.kind] || 0) + 1), m), {});

test('a 45° staircase gets one 1x1 wedge per step and no 1x2 pieces', () => {
  const g = fromPicture(['#...', '##..', '###.', '####']);
  const k = kinds(cornerPlan(g));
  assert.equal(k.w11, 3); assert.equal(k.w12a, undefined); assert.equal(k.w12b, undefined);
});

test('a 1-up-2-over staircase gets 1x2 pairs, and the slopes meet without a step', () => {
  const g = fromPicture(['##....', '####..', '######']);
  const plan = cornerPlan(g); const k = kinds(plan);
  assert.equal(k.w12a, 2); assert.equal(k.w12b, 2); assert.equal(k.w11, undefined, 'no 45° wedge inside a 1x2 piece');
  // walk the top surface: height at the end of a = height at the start of b
  assert.equal(profileHeight('w12a', 1), profileHeight('w12b', 0));
  // ... and the end of b meets the next step's wall top (h 0 there = the top of the next tread)
  assert.equal(profileHeight('w12b', 1), 0);
});

test('a steep 2-up-1-over staircase gets the 1x2 piece turned on its side', () => {
  const g = fromPicture(['#..', '#..', '##.', '##.', '###']);
  const k = kinds(cornerPlan(g));
  assert.ok(k.w12a >= 1 && k.w12b >= 1, JSON.stringify(k));
});

test('every orientation: the same staircase lying flat or turned gives the same pieces', () => {
  const pic = ['##....', '####..', '######'];
  const a = kinds(cornerPlan(fromPicture(pic)));
  const b = kinds(cornerPlan(fromPicture(pic, { plane: 'xz' })));
  const c = kinds(cornerPlan(fromPicture(pic, { plane: 'zy' })));
  assert.deepEqual(a, b); assert.deepEqual(a, c);
  const pic2 = ['#...', '##..', '###.'];
  assert.deepEqual(kinds(cornerPlan(fromPicture(pic2))), kinds(cornerPlan(fromPicture(pic2, { plane: 'xz' }))));
});

test('pieces only ever go in empty cells', () => {
  const g = fromPicture(['#.#..#', '##.#.#', '######', '##.###'], { depth: 3 });
  for (const p of cornerPlan(g)) assert.ok(!has(g, p.x, p.y, p.z), `piece in a filled cell ${p.x},${p.y},${p.z}`);
});

test('a one-wide notch and a long flat deck beside a tall wall stay square', () => {
  assert.equal(cornerPlan(fromPicture(['#.#', '###'])).filter(p => p.y === 1 && p.x === 1).length, 0, 'notch');
  const deck = fromPicture(['#.....', '#.....', '#.....', '######']);
  assert.equal(cornerPlan(deck).length, 0, 'deck beside a 3-high wall');
});

test('a 1-high step on a long deck gets a 45° wedge; a 2-high one the steep 1x2', () => {
  const k1 = kinds(cornerPlan(fromPicture(['#.....', '######'])));
  assert.equal(k1.w11, 1);
  const k2 = kinds(cornerPlan(fromPicture(['#.....', '#.....', '######'])));
  assert.equal(k2.w12a, 1); assert.equal(k2.w12b, 1);
});

test('extruded staircases: one piece per cell along the run', () => {
  const k = kinds(cornerPlan(fromPicture(['#..', '##.', '###'], { depth: 5 })));
  assert.equal(k.w11, 10);
});

test('parts never make corners, and turret / thruster cells stay clear', () => {
  const g = createGrid();
  for (let x = 0; x < 4; x++) put(g, { x, y: 0, z: 0, t: 'hull' });
  // a turret on top of block 0, gun pointing up (+y = DIRS index 2)
  put(g, { x: 0, y: 1, z: 0, t: 'autocannon', r: 2, item: makeItem('autocannon') });
  assert.equal(cornerPlan(g).length, 0, 'a turret is not a wall');
  // a hull wall at x=0 two high with a thruster beside, nozzle pointing +x into the gap
  const h = createGrid();
  for (let x = 0; x < 5; x++) put(h, { x, y: 0, z: 0, t: 'hull' });
  put(h, { x: 0, y: 1, z: 0, t: 'hull' });
  assert.equal(cornerPlan(h).length, 1, 'baseline: the step gets a wedge');
  put(h, { x: 0, y: 1, z: 1, t: 'thruster', r: 0, item: makeItem('thruster') });   // nozzle at (1,1,1)
  for (let x = 0; x < 5; x++) put(h, { x, y: 0, z: 1, t: 'hull' });
  const keep = keepClearCells(h);
  for (const p of cornerPlan(h)) assert.ok(!(p.x === 1 && p.y === 1 && p.z === 1), 'nothing in the nozzle cell');
  assert.equal(keep.size, 1);
});

test('a 45° wedge takes the colour of one of its legs, never a window', () => {
  const g = createGrid();
  put(g, { x: 0, y: 0, z: 0, t: 'hull', p: 3 }); put(g, { x: 1, y: 0, z: 0, t: 'armor', p: 7 }); put(g, { x: 0, y: 1, z: 0, t: 'window', p: 3 });
  const plan = cornerPlan(g);
  assert.equal(plan.length, 1); assert.equal(plan[0].src.t, 'armor'); assert.equal(plan[0].src.p, 7);
  const h = createGrid();
  put(h, { x: 0, y: 0, z: 0, t: 'hull' }); put(h, { x: 1, y: 0, z: 0, t: 'window' }); put(h, { x: 0, y: 1, z: 0, t: 'armor' });
  assert.equal(cornerPlan(h)[0].src.t, 'armor');
});
