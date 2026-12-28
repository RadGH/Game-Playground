// House Kit — trades, industry and farm pieces (2026-11-30): colliders = what is drawn (lessons rules 22 / 25), every
// workyard fits its plot without its pieces standing in each other, the trade buildings and their signs.
//   node --test housekit/tests/trades.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRADE_PROPS, tradePropBoxes, industryList, planWorkyard, WALK_ON } from '../js/trades.js';
import { describeHouse, houseFromKnobs, describeProp, propKinds } from '../js/describe.js';
import { describeLayout, houseBoxes, boxesOverlap, insideBox } from '../js/layout.js';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { partTriangles } = await import('../js/build.js');
/** the drawn corners of a part (its real triangles' vertices) */
const partSolid = p => { const t = partTriangles([p])[0]; const pts = []; if (t) for (let i = 0; i < t.pos.length; i += 3) pts.push([t.pos[i], t.pos[i + 1], t.pos[i + 2]]); return { pts }; };

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const S = J('../data/styles.json'), ATLAS = J('../data/atlas.json');
// parts you walk on or that hang above head height are not colliders
const WALK = /^(forge floor|sty mud|saw pit|sawdust|forge roof|forge beam|forge glow|kiln smoke|vegetables|meat|meat hook|dyed cloth|cloth line|washing|hen run wire|vine|awning|weeds|flower bed soil|drip hose|path gravel|path stone|tower floor|tower cab|tower window|tower roof|tower rail|pier deck|pier pile|glasshouse roof pane|glasshouse rafter|glasshouse ridge|curtain|road patch|jetty deck|jetty pile|pennant|annex roof|shelter roof|tank roof|platform top|scaffold boards|scaffold ledger|scaffold tarpaulin|sleeper|rail)$/;
const KINDS = Object.keys(TRADE_PROPS);

test('every trade and farm piece is drawn and listed among the kit\'s props', () => {
  const all = new Set(propKinds(S));
  for (const k of KINDS) {
    assert.ok(all.has(k), k);
    const parts = describeProp({ kind: k, at: [3, 4], facing: 0.7, y: 1 }, S);
    assert.ok(parts.length >= 3, k);
    for (const p of parts) assert.ok(S.looks[p.m], `${k}: look ${p.m}`);
  }
});

test('colliders = drawn: every solid part of a piece stands inside its colliders, every collider stands on something drawn', () => {
  const bad = [];
  for (const kind of KINDS) for (const facing of [0, 0.9]) {
    const at = [5, -2], y = 0.5, parts = describeProp({ kind, at, facing, y }, S), boxes = tradePropBoxes({ kind, at, facing }, y);
    if (WALK_ON.includes(kind)) { assert.equal(boxes.length, 0, `${kind}: walk-on pieces have no collider`); continue; }
    assert.ok(boxes.length >= 1, kind);
    for (const p of parts) {
      if (WALK.test(p.tag)) continue;
      const pts = partSolid(p).pts.filter(q => q[1] < y + 2.0);
      for (const q of pts) if (!boxes.some(b => insideBox({ ...b, w: b.w + 0.1, d: b.d + 0.1 }, q[0], q[2]))) { bad.push(`${kind} @${facing}: ${p.tag} at (${(q[0] - at[0]).toFixed(2)}, ${(q[1] - y).toFixed(2)}, ${(q[2] - at[1]).toFixed(2)}) is outside every collider`); break; }
    }
    for (const b of boxes) {
      const hit = parts.some(p => !WALK.test(p.tag) && partSolid(p).pts.some(q => insideBox({ ...b, w: b.w + 0.02, d: b.d + 0.02 }, q[0], q[2])));
      if (!hit) bad.push(`${kind}: a collider at (${b.at}) stands on nothing drawn`);
      // and it is no taller than what is drawn in it (+5 cm)
      const top = Math.max(...parts.filter(p => !WALK.test(p.tag)).flatMap(p => partSolid(p).pts.filter(q => insideBox({ ...b, w: b.w + 0.04, d: b.d + 0.04 }, q[0], q[2])).map(q => q[1])));
      if (b.y1 > top + 0.05) bad.push(`${kind}: a collider is ${(b.y1 - top).toFixed(2)} m taller than what is drawn`);
    }
  }
  assert.deepEqual(bad.slice(0, 15), []);
});

test('every workyard: its building and pieces stay on the plot and never stand in each other', () => {
  const list = industryList(S);
  assert.ok(list.length >= 15 && list.some(w => w.group === 'farm') && list.some(w => w.group === 'trade'));
  for (const w of list) for (const facing of [0, 1.1]) {
    const P = planWorkyard({ kind: w.id, at: [10, -6], facing, seed: 3 }, S);
    const L = describeLayout({ seed: 3, workyards: [{ kind: w.id, at: [10, -6], facing }] }, S, {});
    const plot = P.box, solid = L.boxes;
    assert.equal(L.workyards.length, 1);
    for (const b of solid) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), lx = sx * b.w / 2, lz = sz * b.d / 2;
      const x = b.at[0] + lx * c + lz * s, z = b.at[1] - lx * s + lz * c;
      assert.ok(insideBox({ ...plot, w: plot.w + 0.05, d: plot.d + 0.05 }, x, z), `${w.id} @${facing}: ${b.kind} leaves the plot`);
    }
    // pieces never in the building, never in another piece (a pen's own rails may meet at its corners)
    const owner = b => b.kind;
    for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i], b = solid[j];
      if (owner(a) === owner(b) && !/^house/.test(a.kind)) continue;
      if (a.id && a.id === b.id) continue;          // one building's own parts (walls, posts, its hay bales and manger)
      assert.ok(!boxesOverlap(a, b, 0.02), `${w.id} @${facing}: ${a.kind} and ${b.kind} stand in each other`);
    }
    if (w.building) assert.ok(L.houses.length === 1 && L.houses[0].house.kind === w.building.kind, w.id);
  }
});

test('the trade buildings: their sign, what stands in the bay, colliders = the footprint', () => {
  for (const kind of ['butcher', 'tannery', 'carpenter', 'cooper', 'pottery', 'weaver', 'bakery', 'brewery', 'byre']) {
    const h = houseFromKnobs({ kind, seed: 4 }, S), d = describeHouse(h, S, {});
    const L = S.landmarks[kind];
    if (L.trade) {
      const sign = d.parts.find(p => p.tag === 'sign');
      const T = S.trades[L.trade], M = S.signCells.more, more = M.items.includes(T.sign);
      assert.equal(sign.m, more ? M.look : 'sign', kind);
      const items = more ? M.items : S.signCells.items, i = items.indexOf(T.sign);
      assert.deepEqual(sign.fit, [i % 4, Math.floor(i / 4), 4, 2], kind);
    }
    for (const [k] of L.bayKit || []) assert.ok(d.parts.some(p => TRADE_PROPS[k] && p.tag && d.parts.length), `${kind}: ${k}`);
    // everything in the bay stands inside the house's own footprint (its rail closes it: one collider)
    const boxes = houseBoxes(h, S);
    assert.equal(boxes.length, 1, `${kind}: one collider`);
    for (const p of d.parts) {
      if (p.s === 'kit' || !L.bayKit && !L.stalls) continue;
      if (!/^(meat rack|chopping block|hide frame|hide|lumber|lumber bearer|sawhorse|barrel|barrel hoop|hoop|potters bench|potters wheel|pot|stall partition|stall post)$/.test(p.tag)) continue;
      for (const q of partSolid(p).pts) assert.ok(Math.abs(q[0]) <= h.w / 2 + 0.02 && Math.abs(q[2]) <= h.d / 2 + 0.02, `${kind}: ${p.tag} inside the walls`);
    }
  }
  assert.ok(describeHouse(houseFromKnobs({ kind: 'stable', seed: 2 }, S), S, {}).parts.some(p => p.tag === 'stall partition'), 'stable stalls');
});

test('the trades sign sheet is on the atlas', () => {
  const M = S.signCells.more, t = ATLAS.tiles[S.looks[M.look].tex];
  assert.ok(t && t.tile === 'cells', 'signs2 is a cells square');
  assert.deepEqual(t.cells, M.grid);
  assert.deepEqual(J('../tools/textures.json').textures.signs2.items, M.items);
  for (const [id, T] of Object.entries(S.trades)) if (!id.startsWith('_')) assert.ok(S.signCells.items.includes(T.sign) || M.items.includes(T.sign), `${id}: its emblem ${T.sign} is painted`);
});

// C5 (2026-12-28, Far Wilds): the combat hall's training pieces and the travelling merchant's wagon — listed, drawn on the
// atlas, colliders = drawn (the test above takes every TRADE_PROPS kind), their sizes, the wagon's canvas colour knob.
test('fort pieces: training dummy, weapon rack, archery target, merchant wagon', () => {
  const all = new Set(propKinds(S));
  const ext = (kind, p = {}) => {
    const pts = describeProp({ kind, at: [0, 0], facing: 0, y: 0, ...p }, S).flatMap(q => partSolid(q).pts);
    const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), zs = pts.map(q => q[2]);
    return { w: Math.max(...xs) - Math.min(...xs), d: Math.max(...zs) - Math.min(...zs), h: Math.max(...ys) };
  };
  for (const k of ['training-dummy', 'weapon-rack', 'archery-target', 'merchant-wagon']) { assert.ok(TRADE_PROPS[k] && all.has(k), k); assert.ok(tradePropBoxes({ kind: k, at: [0, 0], facing: 0 }).length >= 1, k); }
  const dummy = ext('training-dummy'), rack = ext('weapon-rack'), target = ext('archery-target'), wagon = ext('merchant-wagon');
  assert.ok(dummy.h > 1.7 && dummy.h < 2.1 && dummy.w > 1.1, `dummy ${JSON.stringify(dummy)}`);
  assert.ok(rack.w > 1.8 && rack.h > 1.5, `rack ${JSON.stringify(rack)}`);
  assert.ok(target.h > 1.6 && target.w > 1.1, `target ${JSON.stringify(target)}`);
  assert.ok(Math.abs(wagon.w - 5) < 0.4 && wagon.d > 2.0 && wagon.d < 2.6 && wagon.h > 2.4 && wagon.h < 2.9, `wagon ${JSON.stringify(wagon)}`);
  // the counter folds down on the −z side (the side a buyer walks up to), and the canvas takes the colour knob
  const parts = describeProp({ kind: 'merchant-wagon', at: [0, 0], facing: 0, y: 0 }, S);
  assert.ok(parts.find(p => p.tag === 'wagon counter').p[2] < -1);
  const tint = c => describeProp({ kind: 'merchant-wagon', at: [0, 0], facing: 0, y: 0, ...(c ? { colour: c } : {}) }, S).find(p => p.tag === 'wagon hood').t;
  assert.equal(tint('#3f6f9a'), '#3f6f9a'); assert.notEqual(tint(), '#3f6f9a');
  // the same seed draws the same wagon (its goods are seeded by where it stands)
  assert.equal(JSON.stringify(describeProp({ kind: 'merchant-wagon', at: [4, 2], facing: 1 }, S)), JSON.stringify(describeProp({ kind: 'merchant-wagon', at: [4, 2], facing: 1 }, S)));
});
