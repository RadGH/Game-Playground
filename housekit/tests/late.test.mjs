// House Kit — Crownmarch R9 (2026-12-18): the late-age landmarks (js/late.js), the weapon tops on grid towers
// (js/tower-tops.js), the steel and energy wall tiers (js/castle.js, data/castle.json), the late era looks.
//   node --test housekit/tests/late.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { houseRecord, houseBoxes, describeLayout, insideBox } from '../js/layout.js';
import { describeHouse } from '../js/describe.js';
import { LATE_IDS, ERA_LOOKS, partTris, lateBoxes } from '../js/late.js';
import { TOWER_TOPS, towerTop, placeTop } from '../js/tower-tops.js';
import { siteState, siteBoxes, siteParts } from '../js/frontier.js';
import { describeGridFort, describeGridFortMixed, gridGateLeaf, describeCastle, castleStyles, CASTLE } from '../js/castle.js';
import { partSolid } from '../js/envelope.js';

const S = JSON.parse(readFileSync(new URL('../data/styles.json', import.meta.url), 'utf8'));
const hill = (x, z) => 0.04 * x - 0.03 * z;
const lateKinds = Object.keys(S.landmarks).filter(k => S.landmarks[k]?.late);
const corners = b => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [b.at[0] + u * b.w / 2 * c + v * b.d / 2 * s, b.at[1] - u * b.w / 2 * s + v * b.d / 2 * c]); };
/** a world point → the house's own frame (x along its front, z away from it) */
/** points round a torus part's ring (+ its tube), turned as js/build.js turns it (euler YXZ) */
function ringPts(p) {
  const [rx, ry, rz] = p.r || [0, 0, 0], out = [];
  for (let i = 0; i < 32; i++) {
    const a = i / 32 * Math.PI * 2; let [x, y, z] = [Math.sin(a) * (p.R + p.rad), 0, Math.cos(a) * (p.R + p.rad)];
    [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
    [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
    [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
    out.push([x + p.p[0], y + p.p[1], z + p.p[2]]);
  }
  return out;
}
const local = (h, x, z) => { const dx = x - h.at[0], dz = z - h.at[1], c = Math.cos(h.facing), s = Math.sin(h.facing); return [dx * c - dz * s, dx * s + dz * c]; };

test('every late-age landmark: listed, builds, same input = same parts, within budget, on its lot, smoke where it should', () => {
  assert.deepEqual(lateKinds.sort(), [...LATE_IDS].sort());
  for (const kind of LATE_IDS) for (const seed of [1, 7, 4127]) {
    const { house, ctx } = houseRecord({ kind, at: [10, -6], facing: 0.6, seed }, S, { groundAt: hill });
    const d = describeHouse(house, S, ctx);
    assert.deepEqual(JSON.stringify(d), JSON.stringify(describeHouse(houseRecord({ kind, at: [10, -6], facing: 0.6, seed }, S, { groundAt: hill }).house, S, ctx)), `${kind}: same input, same parts`);
    const tris = partTris(d.parts);
    assert.ok(tris > 300 && tris <= 6000, `${kind}: ${tris} triangles (budget 6,000)`);
    assert.ok(d.parts.every(p => p.s !== 'kit'), `${kind}: code-built, no Kenney pieces`);
    // every part stands inside the lot (house frame: |x| <= w/2, |z| <= d/2; a little slack for a rounded edge)
    for (const p of d.parts) {
      // (a tilted ring: its own circle, not its bounding box turned)
      const sol = p.s === 'torus' ? { pts: ringPts(p) } : partSolid(p);
      if (!sol) continue;
      for (const [x, , z] of sol.pts) assert.ok(Math.abs(x) <= house.w / 2 + 0.25 && Math.abs(z) <= house.d / 2 + 0.25, `${kind}: ${p.tag} at ${x.toFixed(2)}, ${z.toFixed(2)} is outside its ${house.w} m lot`);
    }
    // nothing hangs under the plinth's foot; the slab reaches the ground on a slope
    assert.ok(d.parts.every(p => !p.p || p.p[1] >= house.baseY - 0.01), `${kind}: nothing below the plinth`);
    if (['factory', 'atomplant', 'bombworks', 'sparkworks'].includes(kind)) assert.ok(d.smoke.length >= 1, `${kind}: smoke from its stacks`);
  }
});

test('late-age colliders = what is drawn: inside the lot, standing on the plinth, solid where the building is', () => {
  for (const kind of LATE_IDS) {
    const { house } = houseRecord({ kind, at: [3, 4], facing: 1.1, seed: 3 }, S, { groundAt: hill });
    const boxes = houseBoxes(house, S);
    assert.deepEqual(boxes, lateBoxes(house, S));
    assert.ok(boxes.length >= 2, kind);
    for (const b of boxes) {
      for (const [x, z] of corners(b)) { const [lx, lz] = local(house, x, z); assert.ok(Math.abs(lx) <= house.w / 2 + 0.05 && Math.abs(lz) <= house.d / 2 + 0.05, `${kind}: collider ${b.kind} reaches outside the lot`); }
      assert.ok(b.y1 > b.y0 && b.y0 >= house.baseY - 0.01, `${kind}: ${b.kind} stands from the plinth up`);
    }
    // the tallest drawn part is covered by a collider's height (no walking through the top of a stack or a pylon)
    const d = describeHouse(house, S, {}), drawnTop = Math.max(...d.parts.filter(p => p.p && !/light|glow|orb|ball|spark|shard|rod|aerial|cable|smoke|windsock|beacon|cap|nose|ring$/.test(p.tag)).map(p => p.p[1]));
    assert.ok(Math.max(...boxes.map(b => b.y1)) >= drawnTop - 0.6, `${kind}: colliders reach the drawn top (${drawnTop.toFixed(1)} m)`);
    // something solid in the middle of the building (a lot is not walk-through)
    assert.ok(boxes.some(b => b.kind !== 'slab' && insideBox(b, ...corners(b)[0].map((v, i) => (v + b.at[i]) / 2))), `${kind}: a solid body`);
  }
});

test('every late-age landmark works as a building site: stages 0-5, the site parts, each stage\'s colliders', () => {
  for (const kind of LATE_IDS) {
    const L = describeLayout({ seed: 2, houses: [{ kind, at: [0, 0], facing: 0, site: true, id: 'b1' }] }, S, {});
    assert.equal(L.houses.length, 1); assert.equal(L.sites.length, 1, `${kind}: kept apart as a site`);
    const h = L.houses[0].house;
    assert.ok(L.houses[0].parts.some(p => p.site === 'scaffold') && L.houses[0].parts.some(p => p.site === 'stake'), `${kind}: stakes and scaffold drawn with it`);
    assert.equal(siteParts(h, S).filter(p => p.site === 'scaffold').length > 0, true);
    assert.deepEqual(siteBoxes(h, 0, S, houseBoxes), []);
    assert.ok(siteBoxes(h, 2, S, houseBoxes).some(b => b.kind === 'site slab'), `${kind}: the foundation stage's slab`);
    assert.ok(siteBoxes(h, 3, S, houseBoxes).some(b => b.kind === 'scaffold'), `${kind}: the frame stage's scaffold`);
    assert.deepEqual(siteBoxes(h, 5, S, houseBoxes), lateBoxes(h, S), `${kind}: finished = its own colliders`);
    assert.equal(siteState(h, 4, S).clip, h.storeys * S.cell + 0.02);
  }
});

test('weapon tops: fifteen, each its own shape, within the tower budget on every body, inside its cell', () => {
  assert.equal(TOWER_TOPS.length, 15);
  const sigs = new Set();
  for (const top of TOWER_TOPS) {
    const T = towerTop(top), parts = [...T.base, ...T.head];
    assert.ok(parts.length >= 5, top);
    sigs.add(JSON.stringify(parts.map(p => [p.s, p.tag]).sort()));
    assert.ok(T.h > 1 && T.r <= 1.9, `${top}: ${T.h} m tall, reach ${T.r}`);
    if (/^coil/.test(top)) assert.equal(T.head.length, 0, `${top}: a coil does not turn`); else assert.ok(T.head.length > 0, `${top}: a head that turns`);
    for (const style of ['steel', 'energy', 'castle', 'town', 'palisade']) {
      const r = describeGridFort({ cell: 4, style, towers: [[0, 0, style, top, 0.7]] }, CASTLE, S, { groundAt: hill });
      const tris = partTris(r.parts);
      assert.ok(tris <= 1500, `${top} on a ${style} tower: ${tris} triangles (budget 1,500)`);
      assert.equal(r.towers[0].top, top);
      assert.ok(!r.parts.some(p => p.tag === 'tower roof'), `${top} on ${style}: no roof over the gun`);
      for (const b of r.boxes) for (const [x, z] of corners(b)) assert.ok(x >= -0.01 && x <= 4.01 && z >= -0.01 && z <= 4.01, `${top} on ${style}: ${b.kind} collider inside the cell`);
      assert.ok(r.boxes.some(b => b.kind === 'tower top' && b.y1 >= r.towers[0].head.at[1] + T.h - 0.01), `${top} on ${style}: the top is solid`);
    }
  }
  assert.equal(sigs.size, 15, 'every top is a different set of shapes');
  // growing families: each step taller or wider than the one before
  const size = t => towerTop(t).h + towerTop(t).r;
  for (const fam of [['implosion', 'concussion', 'concussion2'], ['coil1', 'coil2', 'coil3'], ['flak1', 'flak2', 'flak3']]) for (let i = 1; i < 3; i++) assert.ok(size(fam[i]) > size(fam[i - 1]) || partTris([...towerTop(fam[i]).base, ...towerTop(fam[i]).head]) > partTris([...towerTop(fam[i - 1]).base, ...towerTop(fam[i - 1]).head]), `${fam[i]} grows from ${fam[i - 1]}`);
});

test('a top\'s head can be left for the game to turn; placeTop turns parts exactly', () => {
  const all = describeGridFort({ cell: 4, style: 'steel', towers: [[2, 3, 'steel', 'cannon', 0]] }, CASTLE, S, {});
  const apart = describeGridFort({ cell: 4, style: 'steel', heads: 'apart', towers: [[2, 3, 'steel', 'cannon', 0]] }, CASTLE, S, {});
  assert.equal(all.parts.length - apart.parts.length, towerTop('cannon').head.length);
  const hd = apart.towers[0].head;
  assert.deepEqual([hd.at[0], hd.at[2]], [10, 14]); assert.equal(hd.yaw, 0);
  const [p] = placeTop([{ s: 'box', p: [0, 1, 2], r: [0.1, 0.2, 0] }], [5, 5], 3, Math.PI / 2);
  assert.ok(Math.abs(p.p[0] - 7) < 1e-6 && Math.abs(p.p[2] - 5) < 1e-6 && p.p[1] === 4, 'a point 2 m along +z, turned a right angle, lies 2 m along +x');
  assert.ok(Math.abs(p.r[1] - (0.2 + Math.PI / 2)) < 1e-3);
});

test('wall tiers 1-5 side by side: each laid on its own, the stronger tier\'s pier on every shared edge, gates and leaves', () => {
  const tiers = ['palisade', 'town', 'castle', 'steel', 'energy'];
  const walls = [];
  tiers.forEach((st, k) => { for (let i = 0; i < 3; i++) walls.push([k * 3 + i, 0, st]); });
  const r = describeGridFortMixed({ cell: 4, walls, gates: [{ i: 7, j: 2, axis: 'x', style: 'steel' }, { i: 9, j: 2, axis: 'x', style: 'energy' }], towers: [[16, 0, 'energy', 'laser']] }, CASTLE, S, { groundAt: hill });
  for (const x of [12, 24, 36, 48]) assert.ok(r.posts.some(p => Math.abs(p[0] - x) < 0.01), `a pier on the edge at x = ${x}`);
  // the pier at a steel / energy edge is the energy wall's (rank: castle < steel < energy)
  const pier = r.parts.filter(p => p.tag === 'tier pier' && Math.abs(p.p[0] - 48) < 0.01);
  assert.ok(pier.length && pier[0].m === CASTLE.styles.energy.wall.look, 'the energy pier stands on the steel / energy edge');
  assert.ok(r.parts.some(p => p.tag === 'tier pier' && Math.abs(p.p[0] - 36) < 0.01 && p.m === CASTLE.styles.steel.wall.look), 'the steel pier on the castle / steel edge');
  assert.ok(r.runs.some(x => Math.abs(x.a[0] - 36) < 0.01 && Math.abs(x.b[0] - 48) < 0.01), 'the steel run from edge to edge');
  assert.ok(r.parts.some(p => p.tag === 'wall plate') && r.parts.some(p => p.tag === 'wall glacis') && r.parts.some(p => p.tag === 'light strip' && p.m === 'glow'), 'plates, a sloped base, glowing strips');
  assert.deepEqual(r.gates.map(g => g.style), ['steel', 'energy']);
  for (const gt of r.gates) {
    assert.equal(gt.leaves.length, 2);
    // the way through is open: no collider at the gate's middle
    assert.ok(!r.boxes.some(b => insideBox(b, gt.at[0], gt.at[1])), `${gt.style} gate: the way through is open`);
    const leaf = gridGateLeaf(gt.style, gt.leaves[0].w, gt.leaves[0].h);
    assert.ok(leaf.length >= 6 && leaf.every(p => p.p[0] >= -0.01 && p.p[0] <= gt.leaves[0].w + 0.01 && p.p[1] >= 0 && p.p[1] <= gt.leaves[0].h + 0.01), `${gt.style} leaf within its frame`);
  }
  assert.ok(gridGateLeaf('energy', 1.4, 4.6).some(p => p.m === 'glow' && p.tag === 'gate bar'), 'the energy gate: glowing bars');
  assert.ok(gridGateLeaf('steel', 1.4, 4.6).some(p => p.tag === 'leaf band'), 'the steel gate: a striped kick band');
  // budgets: a wall cell <= 400 triangles, a modern tower (body) small
  for (const style of ['steel', 'energy']) {
    const run = describeGridFort({ cell: 4, style, walls: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]] }, CASTLE, S, { groundAt: hill });
    assert.ok(partTris(run.parts) / 6 <= 400, `${style}: ${partTris(run.parts) / 6} triangles a wall cell`);
    assert.ok(run.boxes.filter(b => b.kind === 'wall').length >= 6, `${style}: a collider per stepped piece`);
    // the wall stands in the ground on a slope: every piece's foot is under the ground at its ends
    for (const b of run.boxes) assert.ok(b.y0 < hill(b.at[0], b.at[1]) - 0.5, `${style}: the wall's foot is in the ground`);
  }
  // one style alone is exactly describeGridFort; the full town walls refuse a grid-only style
  const one = { cell: 4, style: 'steel', walls: [[0, 0], [1, 0], [1, 1]], towers: [[3, 0]] };
  assert.deepEqual(describeGridFortMixed(one, CASTLE, S, {}).parts, describeGridFort(one, CASTLE, S, {}).parts);
  assert.throws(() => describeCastle({ style: 'steel', enclose: { points: [[0, 0], [20, 0], [20, 20]] } }, CASTLE, S, {}), /grid only/);
  assert.ok(!castleStyles().some(s => s.id === 'steel') && castleStyles(CASTLE, { grid: true }).some(s => s.id === 'energy'));
});

test('the late era looks build (brick Steam Age, prefab Lightning Age, the Villa and the Mansion)', () => {
  assert.ok(S.stones.brick && S.frontier.buildings.flats && S.frontier.buildings['civic-hall'] && S.looks.glow);
  for (const [name, spec] of ERA_LOOKS) {
    const { house, ctx } = houseRecord({ ...spec, at: [0, 0], facing: 0, seed: 5 }, S, {});
    const d = describeHouse(house, S, ctx);
    assert.ok(d.parts.length > 20, name);
    if (spec.stone === 'brick') assert.ok(d.parts.some(p => p.m === 'ashlar-grey' || p.cells && Object.values(p.cells).some(c => c[0] === 'ashlar-grey')), `${name}: brick walls`);
    if (spec.frontier || spec.style === 'prefab') assert.ok(d.parts.some(p => p.m === 'strip'), `${name}: light strips`);
  }
});

test('the glow: a part with look "glow" lights in its own tint (build.js flag 128, shader v6)', () => {
  const src = readFileSync(new URL('../js/build.js', import.meta.url), 'utf8');
  assert.match(src, /lookId === 'glow' \? 128 : 0/);
  assert.match(src, /diffuseColor\.rgb \* vHkGlow/);
  assert.match(src, /housekit-atlas-v6/);
  for (const kind of ['lighttower', 'riftengine', 'starfurnace']) assert.ok(describeHouse(houseRecord({ kind }, S, {}).house, S, {}).parts.some(p => p.m === 'glow'), `${kind}: something glows`);
});
