// The cosmetic slope smoothing (render/bake.js cornerPlan): which corners are cut, which are filled, and which way
// each triangle faces. Live report #30 (2026-11-11): square outline stubs past the cuts, and fill triangles that did
// not line up with the slope next to them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gridFromRows } from '../js/sim/grid.js';
import { generateStation, buildPremade } from '../js/sim/shipgen.js';
import { PREMADES } from '../js/data/hulls.js';
import { cornerPlan } from '../js/render/bake.js';
import { makeRock } from '../js/sim/galaxy.js';

const grid = rows => gridFromRows(rows.map(r => r.replace(/\./g, ' '))).grid;
const key = t => `${t.x},${t.y},${t.dx},${t.dy}`;
const keys = list => list.map(key).sort();
const filled = (g, x, y) => x >= 0 && y >= 0 && x < g.w && y < g.h && g.cells[y * g.w + x] > 0;

/** Every triangle faces the right way, and slopes that meet line up (no notches). */
function checkPlan(g, plan, label) {
  for (const f of plan.fills) {
    assert.ok(!filled(g, f.x, f.y), `${label}: fill in a filled cell ${key(f)}`);
    assert.ok(filled(g, f.x + f.dx, f.y) && filled(g, f.x, f.y + f.dy), `${label}: fill ${key(f)} does not sit between two filled cells`);
  }
  for (const c of plan.cuts) {
    assert.ok(filled(g, c.x, c.y), `${label}: cut in an empty cell ${key(c)}`);
    assert.ok(!filled(g, c.x + c.dx, c.y) && !filled(g, c.x, c.y + c.dy) && !filled(g, c.x + c.dx, c.y + c.dy), `${label}: cut ${key(c)} is not an outside corner`);
    assert.ok(c.c <= 1, `${label}: a cut bigger than its cell ${key(c)}`);
  }
  // geometry in cell units: right-angle corner + the two ends of the slope
  const tris = [...plan.fills, ...plan.cuts].map(t => {
    const cx = t.x + (t.dx > 0 ? 1 : 0), cy = t.y + (t.dy > 0 ? 1 : 0);
    return { t, corner: [cx, cy], ends: [[cx - t.dx * t.c, cy], [cx, cy - t.dy * t.c]], line: t.dx * cx + t.dy * cy - t.c, par: t.dx * t.dy };
  });
  // two slopes on the same unit edge must not overlap: their legs along it add up to at most one cell
  // (wedges 0.85 + cuts 0.75 on asteroids overlapped, and every rim step showed a tooth jutting out)
  const edges = new Map();
  for (const T of tris) {
    const [cx, cy] = T.corner;
    for (const k of [`h${cy},${Math.min(cx, cx - T.t.dx)}`, `v${cx},${Math.min(cy, cy - T.t.dy)}`]) edges.set(k, (edges.get(k) || 0) + T.t.c);
  }
  for (const [k, sum] of edges) assert.ok(sum <= 1 + 1e-9, `${label}: slopes overlap on edge ${k} (${sum} cells)`);
  const at = new Map();
  for (const T of tris) for (const e of T.ends) { const k = e.join(); if (!at.has(k)) at.set(k, []); at.get(k).push(T); }
  for (const T of tris) {
    // a slope never ends on another triangle's square corner (that is the notch the old full-cell cut made)
    const k = T.corner.join();
    for (const o of at.get(k) || []) assert.fail(`${label}: slope of ${key(o.t)} ends on the square corner of ${key(T.t)}`);
  }
  for (const list of at.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const A = list[i], B = list[j];
    if (A.par !== B.par) continue; // perpendicular slopes meeting = a real corner (a diamond tip)
    // same slope direction: both lines written as X ± Y = k must have the same k
    const ca = A.line * A.t.dx, cb = B.line * B.t.dx;
    assert.ok(Math.abs(ca - cb) < 1e-9, `${label}: slopes ${key(A.t)} and ${key(B.t)} meet but do not line up`);
  }
}

test('single cell: four half-cell cuts, no fills', () => {
  const g = grid(['#']); const p = cornerPlan(g);
  assert.deepEqual(keys(p.cuts), keys([{ x: 0, y: 0, dx: -1, dy: -1 }, { x: 0, y: 0, dx: 1, dy: -1 }, { x: 0, y: 0, dx: -1, dy: 1 }, { x: 0, y: 0, dx: 1, dy: 1 }]));
  assert.equal(p.fills.length, 0);
  assert.ok(p.cuts.every(c => c.c === 0.5));
  checkPlan(g, p, 'single');
});

test('L shape: one inside fill facing the two arms, five outside cuts', () => {
  const g = grid(['##', '#.']); const p = cornerPlan(g);
  assert.deepEqual(keys(p.fills), ['1,1,-1,-1']);
  assert.deepEqual(keys(p.cuts), ['0,0,-1,-1', '0,1,-1,1', '0,1,1,1', '1,0,1,-1', '1,0,1,1']);
  checkPlan(g, p, 'L');
});

test('diagonal pair: two fills bridge the gap, the touching corners are not cut', () => {
  const g = grid(['#.', '.#']); const p = cornerPlan(g);
  assert.deepEqual(keys(p.fills), ['0,1,1,-1', '1,0,-1,1']);
  assert.equal(p.cuts.length, 6);
  assert.ok(!p.cuts.some(c => (c.x === 0 && c.y === 0 && c.dx === 1 && c.dy === 1) || (c.x === 1 && c.y === 1 && c.dx === -1 && c.dy === -1)));
  checkPlan(g, p, 'diagonal');
});

test('staircase and plus shapes line up', () => {
  for (const rows of [['#..', '##.', '###'], ['.#.', '###', '.#.'], ['###', '##.', '#..'], ['#.#', '###'], ['##..', '.##.', '..##']]) {
    const g = grid(rows); checkPlan(g, cornerPlan(g), rows.join('/'));
  }
});

test('big block: full-cell cut only where no wedge meets it', () => {
  // 2x2 frame (J) alone: every outer corner cut a whole cell
  let g = grid(['JJ', 'JJ']); let p = cornerPlan(g);
  assert.equal(p.cuts.length, 4); assert.ok(p.cuts.every(c => c.c === 1));
  checkPlan(g, p, '2x2');
  // with blocks beside it, the shared corner falls back to a half-cell cut that lines up with the wedges
  g = grid(['JJ#', 'JJ.', '#..']); p = cornerPlan(g);
  const br = p.cuts.find(c => c.x === 1 && c.y === 1 && c.dx === 1 && c.dy === 1);
  assert.equal(br.c, 0.5);
  checkPlan(g, p, '2x2+arms');
});

test('stations and premade ships: every corner decision faces the right way and lines up', () => {
  for (const seed of [1, 2, 3, 7, 11]) for (const kind of ['trade', 'pirate', 'hive']) {
    const st = generateStation({ seed, size: 80, faction: kind === 'hive' ? 'vesh' : kind === 'pirate' ? 'redfang' : 'guild', kind });
    checkPlan(st.grid, cornerPlan(st.grid), `station ${kind} ${seed}`);
  }
  for (const pm of PREMADES) { const s = buildPremade(pm.id); if (s?.grid) checkPlan(s.grid, cornerPlan(s.grid), pm.id); }
});

test('asteroid rims: every step is a clean slope, no teeth jutting out (owner report, iPhone 2026-11-12)', () => {
  for (const [seed, rad] of [[5, 6], [7, 3], [11, 9], [23, 14], [42, 20]]) {
    const rock = makeRock(seed, rad, 1);
    const p = cornerPlan(rock.grid);
    assert.ok(p.fills.length > 0 && p.cuts.length > 0, `rock ${seed} has a rim to smooth`);
    checkPlan(rock.grid, p, `rock ${seed}`);
  }
});
