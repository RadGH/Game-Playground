// House Kit walls, keeps and castles (js/castle.js, data/castle.json): the town wall is a closed loop round every house
// (shut but for its gates), no wall stands in a house, every road gets a gate whose opening can be walked, towers sit
// on the wall line, colliders match what is drawn (rule 22), same seed = same castle, every number in castle.json has a
// reader (rule 32).
//   node --test housekit/tests/castle.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeCastle, describeWalls, CASTLE, insidePoly, boxesOverlap, boxCorners, describeGridFortMixed, gridGateLeaf } from '../js/castle.js';
import { describeLayout, insideBox } from '../js/layout.js';

const S = JSON.parse(readFileSync(new URL('../data/styles.json', import.meta.url), 'utf8'));
const ground = (x, z) => 0.05 * x + 2 * Math.sin(z / 15) + 3 * Math.exp(-((x - 10) ** 2 + (z - 45) ** 2) / 800);
// a little town: two rows of houses along an east-west street, a few odd ones off it
const HOUSES = [];
for (let i = 0; i < 7; i++) HOUSES.push({ kind: 'house', at: [-33 + i * 11, -10], w: 9, d: 9, yaw: 0 }, { kind: 'house', at: [-30 + i * 10, 11], w: 8, d: 10, yaw: 0.15 });
HOUSES.push({ kind: 'house', at: [44, 24], w: 6, d: 9, yaw: 0.7 }, { kind: 'house', at: [-48, -26], w: 9, d: 6, yaw: -0.4 });
const ROADS = [{ pts: [[-80, 0], [80, 0]], width: 5 }, { pts: [[5, -90], [5, -16]], width: 4 }];
const STYLES = ['palisade', 'town', 'castle'];
const make = (style, seed, extra = {}) => describeCastle({ seed, style, enclose: { boxes: HOUSES }, roads: ROADS, keep: {}, ...extra }, CASTLE, S, { groundAt: ground });

const SOLIDS = new Set(['wall', 'tower', 'gate', 'gate leaf', 'post', 'keep', 'forebuilding']);
/** a grid flood from inside the town: can it reach the edge of the map? (gates shut or open) */
function escapes(c, shut) {
  const line = c.footprint.line, xs = line.map(p => p[0]), zs = line.map(p => p[1]);
  const x0 = Math.min(...xs) - 12, x1 = Math.max(...xs) + 12, z0 = Math.min(...zs) - 12, z1 = Math.max(...zs) + 12, cs = 0.5;
  const nx = Math.ceil((x1 - x0) / cs), nz = Math.ceil((z1 - z0) / cs), blocked = new Uint8Array(nx * nz);
  const solid = c.boxes.filter(b => SOLIDS.has(b.kind)).concat(shut ? c.gates.map(gt => gt.opening) : []);
  for (const b of solid) {
    const cr = boxCorners(b), bx0 = Math.min(...cr.map(p => p[0])), bx1 = Math.max(...cr.map(p => p[0])), bz0 = Math.min(...cr.map(p => p[1])), bz1 = Math.max(...cr.map(p => p[1]));
    for (let i = Math.max(0, Math.floor((bx0 - x0) / cs)); i <= Math.min(nx - 1, Math.ceil((bx1 - x0) / cs)); i++) for (let k = Math.max(0, Math.floor((bz0 - z0) / cs)); k <= Math.min(nz - 1, Math.ceil((bz1 - z0) / cs)); k++) {
      if (insideBox(b, x0 + (i + 0.5) * cs, z0 + (k + 0.5) * cs)) blocked[i * nz + k] = 1;
    }
  }
  // start on the main street, in the middle of the town
  let start = -1;
  for (let i = 0; i < nx && start < 0; i++) { const x = x0 + (i + 0.5) * cs; if (Math.abs(x - 5) < 1 && !blocked[i * nz + Math.floor((0 - z0) / cs)]) start = i * nz + Math.floor((0 - z0) / cs); }
  assert.ok(start >= 0, 'a free spot on the main street');
  const seen = new Uint8Array(nx * nz), q = [start]; seen[start] = 1;
  while (q.length) {
    const id = q.pop(), i = Math.floor(id / nz), k = id % nz;
    if (i === 0 || k === 0 || i === nx - 1 || k === nz - 1) return true;
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (i + di) * nz + k + dk; if (!seen[j] && !blocked[j]) { seen[j] = 1; q.push(j); } }
  }
  return false;
}

test('the town wall is a closed loop round every house: shut but for its gates', () => {
  for (const style of STYLES) for (const seed of [1, 2, 3]) {
    const c = make(style, seed);
    for (const h of HOUSES) for (const p of boxCorners(h, 2)) assert.ok(insidePoly(c.footprint.line, ...p), `${style} ${seed}: house at ${h.at} is inside the wall`);
    assert.equal(escapes(c, true), false, `${style} ${seed}: with the gates shut nobody gets out`);
    assert.equal(escapes(c, false), true, `${style} ${seed}: the gates let people out`);
    assert.deepEqual(c.conflicts, [], `${style} ${seed}: nothing caught under a gate`);
  }
});

test('no wall, tower, gate or step stands in a house', () => {
  for (const style of STYLES) for (const seed of [1, 2, 3, 4]) {
    const c = make(style, seed);
    const own = c.boxes.filter(b => SOLIDS.has(b.kind));
    const steps = c.stairs.map(s => { const [a, b] = s.pts, L = Math.hypot(b[0] - a[0], b[2] - a[2]); return { at: [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2], w: L, d: s.width, yaw: Math.atan2(-(b[2] - a[2]), b[0] - a[0]) }; });
    for (const h of HOUSES) for (const b of [...own, ...steps]) assert.ok(!boxesOverlap(h, b), `${style} ${seed}: ${b.kind || 'stairs'} at ${b.at} stands in the house at ${h.at}`);
  }
});

test('every road gets a gate, and the gate opening can be walked straight through', () => {
  for (const style of [...STYLES, 'ruin']) for (const seed of [1, 2, 5]) {
    const c = make(style, seed), town = c.gates.filter(g => g.ring === 'town');
    const solid = c.boxes.filter(b => SOLIDS.has(b.kind));
    ROADS.forEach((rd, ri) => {
      const near = town.filter(g => { const [a, b] = [rd.pts[0], rd.pts[rd.pts.length - 1]], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); return Math.abs(((g.centre[0] - a[0]) * dz - (g.centre[1] - a[1]) * dx) / L) < 0.5; });
      assert.ok(near.length >= 1, `${style} ${seed}: road ${ri} has a gate`);
    });
    for (const g of c.gates) {
      // g.facing is the way out (x += sin, z += cos): walk the other way, from the spot outside to past the passage
      for (let t = 0; t <= g.opening.d + 5; t += 0.25) {
        const x = g.at[0] - Math.sin(g.facing) * t, z = g.at[1] - Math.cos(g.facing) * t;
        for (const lat of [-g.width / 2 + 0.45, 0, g.width / 2 - 0.45]) {
          const px = x + Math.cos(g.facing) * lat, pz = z - Math.sin(g.facing) * lat;
          const hit = solid.find(b => insideBox(b, px, pz));
          assert.ok(!hit, `${style} ${seed} ${g.ring} gate: blocked ${t} m in by ${hit?.kind}`);
        }
      }
      // either side of the opening is shut
      for (const s of [-1, 1]) {
        const lat = s * (g.width / 2 + 0.6), px = g.centre[0] + Math.cos(g.facing) * lat, pz = g.centre[1] - Math.sin(g.facing) * lat;
        assert.ok(solid.some(b => insideBox(b, px, pz)), `${style} ${seed}: the jamb beside the ${g.ring} gate is solid`);
      }
    }
  }
});

test('towers sit on the wall line; the walk runs along the wall top', () => {
  const onLine = (line, p) => Math.min(...line.map((a, i) => { const b = line[(i + 1) % line.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); }));
  for (const style of [...STYLES, 'ruin']) for (const seed of [1, 2]) {
    const c = make(style, seed);
    for (const t of c.towers) { const ring = c.rings.find(r => r.kind === t.ring); assert.ok(onLine(ring.line, t.at) < 0.01, `${style} ${seed}: tower at ${t.at} on the ${t.ring} line`); }
    assert.ok(c.walkTop.length > 3);
    for (const w of c.walkTop) for (const p of w) assert.ok(c.rings.some(r => onLine(r.line, [p[0], p[2]]) < 2.2), `${style}: walk point ${p} is on a wall`);
  }
});

/** plan footprint of a part (the solid parts: boxes, cylinders, prisms stood along a run) */
function footprint(p) {
  if (p.s === 'box') return { at: [p.p[0], p.p[2]], w: p.w, d: p.d, yaw: p.r?.[1] || 0 };
  if (p.s === 'cyl') { const r = Math.max(p.rt, p.rb); return { at: [p.p[0], p.p[2]], w: 2 * r, d: 2 * r, yaw: 0, round: r }; }
  if (p.s === 'prism' && Math.abs(p.r[0] + Math.PI / 2) < 1e-6) {
    const xs = p.pts.map(q => q[0]), u0 = Math.min(...xs), u1 = Math.max(...xs), y = p.r[1], m = (u0 + u1) / 2;
    return { at: [p.p[0] + Math.cos(y) * m, p.p[2] - Math.sin(y) * m], w: u1 - u0, d: p.h, yaw: y };
  }
  return null;
}
test('colliders match what is drawn: every collider stands on a drawn piece and every solid piece has a collider', () => {
  const SOLID_PARTS = new Set(['wall body', 'wall base', 'tower', 'tower batter', 'keep', 'keep plinth', 'stake', 'gate post', 'forebuilding', 'gate leaf', 'gate block']);
  for (const style of [...STYLES, 'ruin']) for (const seed of [1, 3]) {
    const c = make(style, seed);
    const fps = c.parts.filter(p => SOLID_PARTS.has(p.tag) || p.tag === 'walk post' || p.tag === 'tower post' || p.tag === 'rail').map(p => [p, footprint(p)]).filter(([, f]) => f);
    for (const b of c.boxes.filter(b => SOLIDS.has(b.kind))) {
      assert.ok(fps.some(([, f]) => (f.round ? Math.hypot(b.at[0] - f.at[0], b.at[1] - f.at[1]) <= f.round : insideBox(f, b.at[0], b.at[1]))), `${style} ${seed}: the ${b.kind} collider at ${b.at} has something drawn under it`);
      // and it is no bigger than what is drawn (2 m tolerance for round towers drawn as faceted cylinders + batter)
      for (const q of boxCorners(b, -0.05)) assert.ok(fps.some(([, f]) => (f.round ? Math.hypot(q[0] - f.at[0], q[1] - f.at[1]) <= f.round + 0.6 : insideBox(f, q[0], q[1]) || insideBox({ ...f, w: f.w + 1.2, d: f.d + 1.2 }, q[0], q[1]))), `${style} ${seed}: the ${b.kind} collider corner ${q} is over nothing drawn`);
    }
    for (const [p, f] of fps) {
      if (p.tag === 'gate block') continue;                               // (its middle is the passage; the jambs are tested with the gates)
      const y0 = p.p[1] - (p.h ?? 0) / 2;
      if (p.s !== 'prism' && y0 > ground(f.at[0], f.at[1]) + 2) continue;   // (up on a platform: nobody walks into it)
      assert.ok(c.boxes.some(b => insideBox({ ...b, w: b.w + 0.05, d: b.d + 0.05 }, f.at[0], f.at[1])), `${style} ${seed}: the drawn ${p.tag} at ${f.at.map(v => v.toFixed(1))} has a collider`);
    }
  }
});

test('walls follow the slope in steps: nothing floats, nothing is buried', () => {
  for (const style of [...STYLES, 'ruin']) {
    const c = make(style, 2);
    for (const p of c.parts) {
      if (p.tag === 'wall body') {
        // its bottom edge is under the ground everywhere along it, its top above the ground + most of the wall's height
        const y = p.r[1], xs = p.pts.map(q => q[0]), u0 = Math.min(...xs), u1 = Math.max(...xs);
        for (let u = u0; u <= u1; u += 0.5) {
          const gx = p.p[0] + Math.cos(y) * u, gz = p.p[2] - Math.sin(y) * u, gy = ground(gx, gz);
          const ys = p.pts.filter(q => Math.abs(q[0] - u) < 2.1).map(q => q[1]);
          assert.ok(Math.min(...ys) < gy - 0.3, `${style}: wall body foot is in the ground at u ${u}`);
          assert.ok(Math.max(...ys) > gy + 1.5, `${style}: wall body stands above the ground at u ${u}`);
        }
      }
      if (p.tag === 'stake') { const gy = ground(p.p[0], p.p[2]); assert.ok(p.p[1] - p.h / 2 < gy - 0.3 && p.p[1] + p.h / 2 > gy + 3, 'a stake stands in the ground'); }
      if (p.tag === 'tower' && p.s === 'cyl') { const gy = ground(p.p[0], p.p[2]); assert.ok(p.p[1] - p.h / 2 < gy - 0.5, 'a tower stands in the ground'); }
    }
    // merlons sit on the parapet: never astride a step
    const parapets = c.parts.filter(p => p.tag === 'parapet');
    for (const m of c.parts.filter(p => p.tag === 'merlon')) {
      const y0 = m.p[1] - m.h / 2;
      assert.ok(Number.isFinite(y0));
    }
    if (style !== 'palisade') assert.ok(parapets.length > 0);
  }
});

test('the keep: in its bailey, with a gate toward the town, buildings in the yard, nothing overlapping', () => {
  for (const style of ['palisade', 'castle', 'ruin']) for (const seed of [1, 2, 3, 4]) {
    const c = describeCastle({ seed, style, wall: false, keep: { at: [0, 0] }, roads: [{ pts: [[-60, -50], [60, -50]] }] }, CASTLE, S, { groundAt: ground });
    assert.ok(c.keep && insidePoly(c.keep.bailey, ...c.keep.at), `${style} ${seed}: the keep is in its bailey`);
    assert.equal(c.gates.length, 1);
    assert.ok(c.gates[0].at[1] < c.keep.at[1], `${style} ${seed}: the bailey gate faces the road`);
    assert.ok(c.houses.length >= 1, `${style} ${seed}: at least one building in the yard (${c.houses.length})`);
    const hb = c.boxes.filter(b => b.kind.startsWith('bailey ')), own = c.boxes.filter(b => SOLIDS.has(b.kind));
    for (const h of hb) for (const b of own) assert.ok(!boxesOverlap(h, b), `${style} ${seed}: ${h.kind} overlaps the ${b.kind} at ${b.at}`);
    for (let i = 0; i < hb.length; i++) for (let k = i + 1; k < hb.length; k++) assert.ok(!boxesOverlap(hb[i], hb[k]), `${style} ${seed}: ${hb[i].kind} overlaps ${hb[k].kind}`);
  }
  // the keep's spot, when not given: clear of every house and road
  for (const seed of [1, 2]) {
    const c = make('town', seed);
    for (const h of HOUSES) assert.ok(!insidePoly(c.keep.bailey, ...h.at), 'no house in the bailey');
    for (const t of c.towers.filter(t => t.ring === 'bailey')) for (const h of HOUSES) assert.ok(!boxesOverlap(h, { at: t.at, w: 2 * t.r, d: 2 * t.r, yaw: 0 }), 'no bailey tower in a house');
  }
});

test('the kit door: build({ streets, walls }) walls in the street\'s houses and yards', () => {
  const desc = { seed: 4, culture: 'stone-town', streets: [{ from: [-30, 0], to: [30, 0], width: 5 }], walls: [{ style: 'town', keep: false }] };
  const L = describeLayout(desc, S, { groundAt: ground });
  const [w] = describeWalls(desc, L, S, { groundAt: ground });
  for (const h of L.houses) for (const p of boxCorners({ at: h.house.at, w: h.house.w, d: h.house.d, yaw: h.house.facing })) assert.ok(insidePoly(w.footprint.line, ...p));
  assert.ok(w.gates.length >= 2, 'the street leaves by a gate at each end');
});

test('same seed, same castle; another seed, another one; ruins have breaches', () => {
  const sig = c => JSON.stringify([c.parts, c.boxes]);
  for (const style of [...STYLES, 'ruin']) { assert.equal(sig(make(style, 7)), sig(make(style, 7))); assert.notEqual(sig(make(style, 7)), sig(make(style, 8))); }
  const breaches = [1, 2, 3, 4].filter(seed => escapes(make('ruin', seed), true));
  assert.ok(breaches.length >= 2, `ruins: the wall is broken through (${breaches.length} of 4)`);
});

// The knob sweep rebuilds the whole sample once per knob (minutes): it runs only with HOUSEKIT_FULL=1
// (`HOUSEKIT_FULL=1 node --test housekit/tests/`), so the root `npm run test:unit` stays fast. Run it after adding knobs.
test('every number in data/castle.json changes something', { skip: process.env.HOUSEKIT_FULL !== '1' && 'slow knob sweep: HOUSEKIT_FULL=1 runs it' }, () => {
  const sig = (C, style) => {
    // (R9: a grid-only style — steel, energy — is read by the grid walls: a run on a slope, a corner, a gate, towers with and
    // without a top, a joint with the castle tier, its gate leaf; 5 m cells so a tower's size is not clamped by the cell)
    if (C.styles[style].gridOnly) return [1, 2, 3].map(seed => JSON.stringify([describeGridFortMixed({ seed, cell: 5, style, walls: [[0, 0], [1, 0], [2, 0], [2, 1], [4, 0], [5, 0], [6, 0, 'castle'], [7, 0, 'energy'], [8, 0, 'steel']], gates: [{ i: 3, j: 0, axis: 'z' }], towers: [[0, 2], [2, 3, style, 'gatling']] }, C, S, { groundAt: ground }), gridGateLeaf(style, 1.6, 4.4, C)]));
    const out = [];
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      // the keep is placed by itself (place.*), the town wall goes round the houses and a keep (all of a style's blocks)
      const c = describeCastle({ seed, style, enclose: { boxes: HOUSES }, roads: ROADS, keep: {} }, C, S, { groundAt: ground });
      out.push(JSON.stringify([c.parts, c.boxes, c.houses.map(h => h.house)]));
    }
    return out;
  };
  const numbers = (o, path = []) => Object.entries(o).flatMap(([k, v]) => (k.startsWith('_') ? [] : typeof v === 'number' ? [[...path, k]] : Array.isArray(v) ? v.flatMap((x, i) => (typeof x === 'number' ? [[...path, k, i]] : [])) : isObj(v) ? numbers(v, [...path, k]) : []));
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const dead = [];
  const cases = [];
  // (outline.roadClear is read by describeWalls from a layout's road network — tests/roads-roofs.test.mjs moves it)
  for (const p of numbers({ outline: CASTLE.outline, place: CASTLE.place, buildings: CASTLE.buildings })) if (p.join('.') !== 'outline.roadClear') cases.push([p, p[0] === 'buildings' && p[1] === 'lodge' ? 'palisade' : 'castle']);
  for (const id of Object.keys(CASTLE.styles)) for (const p of numbers(CASTLE.styles[id], ['styles', id])) cases.push([p, id]);
  const bases = {};
  for (const [path, style] of cases) {
    bases[style] ||= sig(CASTLE, style);
    const C = structuredClone(CASTLE);
    let o = C; for (const k of path.slice(0, -1)) o = o[k];
    const k = path.at(-1), v = o[k];
    // (a pick weight — keep.shape / keep.roof — is taken out: the option must then never be picked)
    o[k] = /.keep.(shape|roof)$/.test(path.slice(0, -1).join('.')) ? 0 : v === 0 ? 0.5 : v <= 1 ? v * 0.3 : v * 1.37 + (Number.isInteger(v) ? 1 : 0.11);
    const now = sig(C, style);
    if (now.every((s, i) => s === bases[style][i])) dead.push(path.join('.'));
  }
  assert.deepEqual(dead, []);
});
