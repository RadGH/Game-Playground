// House Kit — farm pieces, placeables and animal buildings (js/farm-pieces.js, 2026-12-02): every piece is in the kit's
// props, sized against a person, the fill steps fill, gates open, the coop / barn lines grow with each upgrade, the wire
// fence draws and collides. (colliders = drawn for every piece lives in trades.test.mjs.)
//   node --test housekit/tests/farm.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FARM_PIECES, WALK_ON } from '../js/farm-pieces.js';
import { TRADE_PROPS, tradePropBoxes, industryList, planWorkyard } from '../js/trades.js';
import { describeProp, describeFence, propKinds } from '../js/describe.js';
import { describeLayout } from '../js/layout.js';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { partTriangles } = await import('../js/build.js');
const S = JSON.parse(readFileSync(new URL('../data/styles.json', import.meta.url), 'utf8'));
const top = parts => { let t = 0; for (const tr of partTriangles(parts)) for (let i = 1; i < tr.pos.length; i += 3) t = Math.max(t, tr.pos[i]); return t; };
const tris = parts => partTriangles(parts).reduce((n, t) => n + t.pos.length / 9, 0);

test('every farm piece is a kit prop with parts on the atlas looks, under 3,000 triangles', () => {
  const all = new Set(propKinds(S));
  for (const k of Object.keys(FARM_PIECES)) {
    assert.ok(all.has(k) && TRADE_PROPS[k], k);
    const parts = describeProp({ kind: k, at: [0, 0], y: 0 }, S);
    assert.ok(parts.length >= 3, k);
    for (const p of parts) assert.ok(S.looks[p.m], `${k}: look ${p.m}`);
    assert.ok(tris(parts) < 3000, `${k}: ${tris(parts)} triangles`);
  }
});

test('sized against a 1.8 m person', () => {
  const size = { sprinkler: [0.3, 0.6], 'sprinkler-big': [1, 1.4], 'lightning-rod': [6, 7.2], trellis: [1.8, 2.1], cloche: [0.4, 0.7], 'coop-big': [2.4, 3.2], 'coop-deluxe': [2.6, 3.8], 'dog-house': [1, 1.4], 'bee-hive': [1, 1.4], 'milk-churn': [0.5, 0.65], 'produce-crate': [0.28, 0.45], 'packing-shed': [2.6, 3.4], 'woodpile-shed': [2.2, 2.7], chest: [0.7, 0.95] };
  for (const [k, [lo, hi]] of Object.entries(size)) { const t = top(describeProp({ kind: k, at: [0, 0], y: 0 }, S)); assert.ok(t >= lo && t <= hi, `${k}: ${t.toFixed(2)} m`); }
});

test('the woodpile lean-to and the stone pile fill in 10 steps; a crate shows its goods; the mushroom log grows', () => {
  for (const k of ['woodpile-shed', 'stone-pile']) {
    let last = -1;
    for (let f = 0; f <= 10; f++) { const n = describeProp({ kind: k, at: [0, 0], y: 0, fill: f }, S).length; assert.ok(n >= last, `${k}: step ${f}`); if (f % 2 === 0 && f) assert.ok(n > last || k === 'stone-pile', `${k}: step ${f} adds`); last = n; }
    assert.ok(describeProp({ kind: k, at: [0, 0], y: 0, fill: 10 }, S).length > describeProp({ kind: k, at: [0, 0], y: 0, fill: 0 }, S).length + 10, k);
  }
  const goods = g => describeProp({ kind: 'produce-crate', at: [0, 0], y: 0, goods: g }, S).filter(p => p.tag === 'goods');
  assert.equal(goods('empty').length, 0);
  for (const g of ['roots', 'greens', 'fruit', 'eggs', 'fish', 'flowers']) assert.ok(goods(g).length >= 4, g);
  assert.ok(describeProp({ kind: 'produce-crate', at: [0, 0], y: 0, n: 3 }, S).length > 2 * describeProp({ kind: 'produce-crate', at: [0, 0], y: 0, n: 1 }, S).length);
  const caps = look => describeProp({ kind: 'mushroom-log', at: [0, 0], y: 0, look }, S).filter(p => p.tag === 'mushroom cap').length;
  assert.ok(caps('bare') === 0 && caps('growing') > 0 && caps('ripe') > caps('growing'));
});

test('gates: shut blocks the gap, open leaves it clear (rail, picket, wire); walk-on pieces have no collider', () => {
  const inside = (b, x, z) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.at[0], dz = z - b.at[1]; return Math.abs(dx * c - dz * s) < b.w / 2 && Math.abs(dx * s + dz * c) < b.d / 2; };
  for (const k of ['gate-rail', 'gate-picket', 'gate-wire']) {
    const shut = tradePropBoxes({ kind: k, at: [0, 0], facing: 0 }), open = tradePropBoxes({ kind: k, at: [0, 0], facing: 0, look: 'open' });
    for (const x of [-0.6, 0, 0.6]) { assert.ok(shut.some(b => inside(b, x, 0)), `${k} shut at ${x}`); assert.ok(!open.some(b => inside(b, x, -0.05)), `${k} open at ${x}`); }
  }
  for (const k of WALK_ON) assert.equal(tradePropBoxes({ kind: k, at: [0, 0] }).length, 0, k);
});

test('the coop and barn lines: each upgrade is bigger and holds more; every farm plot fits the plots a farm game gives', () => {
  const W = Object.fromEntries(industryList(S).map(w => [w.id, w]));
  for (const line of [['farm-coop', 'farm-coop-big', 'farm-coop-deluxe'], ['farm-barn', 'farm-barn-big', 'farm-barn-deluxe']]) {
    for (let i = 1; i < line.length; i++) assert.ok(W[line[i]].size[0] * W[line[i]].size[1] > W[line[i - 1]].size[0] * W[line[i - 1]].size[1], line[i]);
    const looks = line.map(id => JSON.stringify(planWorkyard({ kind: id, at: [0, 0], facing: 0 }, S).houses.map(h => h.kind)) + planWorkyard({ kind: id, at: [0, 0] }, S).props.map(p => p.kind).join());
    assert.equal(new Set(looks).size, 3, `${line[0]}: three different looks`);
  }
  // Larkfield's plots (farm-local rects): coop 20 × 16, barn 28 × 22, silo 10 × 10, stable 24 × 18
  const plot = { coop: [20, 16], barn: [28, 22], silo: [10, 10], stable: [24, 18] };
  for (const [id, w] of Object.entries(W)) { const p = plot[id.replace('farm-', '').split('-')[0]]; if (p) assert.ok(w.size[0] <= p[0] && w.size[1] <= p[1], `${id} ${w.size} fits ${p}`); }
  const deluxe = describeLayout({ seed: 2, workyards: [{ kind: 'farm-barn-deluxe', at: [0, 0], facing: 0 }] }, S, {});
  assert.equal(deluxe.houses[0].house.kind, 'barn-deluxe');
});

test('the wire fence: posts and strands, its collider as wide as the kit says', () => {
  const parts = describeFence({ a: [0, 0], b: [10, 0], kind: 'wire' }, S, {});
  assert.ok(parts.filter(p => p.tag === 'wire post').length >= 4 && parts.filter(p => p.tag === 'fence wire').length >= 4 * S.fences.wire.strands);
  const L = describeLayout({ fences: [{ a: [0, 0], b: [10, 0], kind: 'wire' }] }, S, { groundAt: () => 0 });
  assert.ok(L.boxes.length >= 1 && L.boxes.every(b => Math.min(b.w, b.d) <= S.fences.wire.w + 0.01));
});
