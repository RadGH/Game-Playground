// House Kit — the extra bridge kinds (js/bridges.js): for every kind, on flat, sloped and humped spans — the walked deck
// line is continuous and ends on the banks (ya / yb), it IS the drawn walking surface (no gap, no step, no seam from a
// to b), rails / parapets / kerbs reach both ends, every collider is round something drawn, every look exists, and the
// old kinds (wood, stone) are untouched by the new door.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeBridge } from '../js/describe.js';
import { BRIDGE_KINDS, BRIDGE_KIND_IDS } from '../js/bridge-data.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const S = J('../data/styles.json'), ATLAS = J('../data/atlas.json');
const LOOKS = new Set(Object.keys(ATLAS.looks || ATLAS.tiles || ATLAS));
const NEW = Object.keys(BRIDGE_KINDS);

const SPANS = [
  { a: [0, 0], b: [16, 0], ya: 1, yb: 1, base: -2.5, water: -0.3 },
  { a: [3, -2], b: [17, 9], ya: 0.6, yb: 1.5, base: -3, water: -0.5 },
  { a: [-10, 4], b: [-1, 1], ya: 2.2, yb: 1.8, base: 0.4, water: 1.2 },
  { a: [0, 0], b: [34, 12], ya: 8, yb: 8.5, base: -4, water: -2 },
];
const along = (b, p) => { const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], L = Math.hypot(dx, dz); return ((p[0] - b.a[0]) * dx + (p[2] - b.a[1]) * dz) / L; };
const lenOf = b => Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]);

/** the drawn walking surface's top edge, as [u, y] pairs (prism outlines in the bridge's (u, y) frame) */
function walkTop(d) {
  const tags = { stepping: null, ford: ['ford bed'], drawbridge: ['landing', 'leaf'], viaduct: ['bridge'], humpback: ['bridge'], culvert: ['bridge'] }[d.kind] ?? ['bridge deck'];
  const edges = [];
  for (const p of d.parts) if (p.s === 'prism' && tags?.includes(p.tag) && p.r?.[0] === -Math.PI / 2) {
    // the top edge: the outline points before the first drop back toward the start
    const pts = p.pts, top = [pts[0]];
    for (let i = 1; i < pts.length && pts[i][0] > top[top.length - 1][0] - 1e-6; i++) top.push(pts[i]);
    edges.push(top);
  }
  return edges;
}
const yOn = (edges, u) => { for (const e of edges) for (let i = 0; i < e.length - 1; i++) if (u >= e[i][0] - 1e-3 && u <= e[i + 1][0] + 1e-3) { const t = (u - e[i][0]) / ((e[i + 1][0] - e[i][0]) || 1); return e[i][1] + (e[i + 1][1] - e[i][1]) * Math.max(0, Math.min(1, t)); } return null; };

for (const kind of NEW) test(`bridge kind ${kind}: deck continuous, on the banks, the drawn surface, rails to both ends, colliders drawn`, () => {
  for (const sp of SPANS) {
    if ((kind === 'stepping' || kind === 'ford') && sp.ya - sp.water > 4) continue;   // nobody fords a gorge
    const b = { ...sp, kind };
    const d = describeBridge(b, S), L = lenOf(b);
    assert.equal(d.kind, kind);
    assert.ok(d.parts.length > 2, 'draws something');
    // finite numbers, known looks
    for (const p of d.parts) {
      assert.ok(LOOKS.has(p.m), `${kind}: look ${p.m} (${p.tag}) in the atlas`);
      if (p.top) assert.ok(LOOKS.has(p.top[0]), `${kind}: top look ${p.top[0]}`);
      assert.ok(!JSON.stringify(p).match(/null|NaN/), `${kind}: ${p.tag} has only numbers`);
    }
    // the walked line: from a at ya to b at yb, no gap over a stride, no step
    const D = d.deck, maxGap = kind === 'stepping' ? BRIDGE_KINDS.stepping.every * 1.25 : 1.3;
    assert.ok(Math.abs(D[0][1] - sp.ya) < 0.02 && Math.abs(D[D.length - 1][1] - sp.yb) < 0.02, `${kind}: deck ends on the banks (${D[0][1]} / ${D[D.length - 1][1]} vs ${sp.ya} / ${sp.yb})`);
    assert.ok(Math.hypot(D[0][0] - sp.a[0], D[0][2] - sp.a[1]) < 0.02 && Math.hypot(D[D.length - 1][0] - sp.b[0], D[D.length - 1][2] - sp.b[1]) < 0.02, `${kind}: deck runs a to b`);
    for (let i = 1; i < D.length; i++) {
      const g = Math.hypot(D[i][0] - D[i - 1][0], D[i][2] - D[i - 1][2]);
      assert.ok(g <= maxGap, `${kind}: deck gap ${g.toFixed(2)} m`);
      assert.ok(Math.abs(D[i][1] - D[i - 1][1]) <= 0.45, `${kind}: deck step ${(D[i][1] - D[i - 1][1]).toFixed(2)} m`);
    }
    // the deck line IS the drawn surface: every deck point lies on the walking part's top edge (stepping: on a stone top)
    if (kind === 'stepping') {
      for (const p of D) assert.ok(d.parts.some(s => s.tag === 'stepping stone' && Math.abs(s.p[1] + s.h / 2 - p[1]) < 0.01 && Math.hypot(s.p[0] - p[0], s.p[2] - p[2]) < s.rt), `stepping: a stone top under ${p}`);
    } else {
      const E = walkTop(d);
      assert.ok(E.length, `${kind}: has a walking surface`);
      for (const p of D) { const u = along(b, p), y = yOn(E, u); assert.ok(y != null && Math.abs(y - p[1]) < 0.02, `${kind}: deck point u=${u.toFixed(2)} y=${p[1]} on the drawn top (${y})`); }
      // no open seam: the walking surface covers 0 … L
      const cover = E.flatMap(e => [e[0][0], e[e.length - 1][0]]);
      assert.ok(Math.min(...cover) <= 0.06 && Math.max(...cover) >= L - 0.06, `${kind}: walking surface covers the whole span`);
      for (let u = 0.05; u < L; u += 0.25) assert.ok(yOn(E, u) != null, `${kind}: no seam at u=${u.toFixed(2)}`);
    }
    // rails / parapets / kerbs reach both ends (the approaches meet them at the banks)
    const rails = d.boxes.filter(x => x.kind === 'bridge rail');
    if (['covered', 'trestle', 'viaduct', 'humpback', 'culvert'].includes(kind)) {
      assert.ok(rails.length, `${kind}: has rail colliders`);
      const us = rails.map(r => along(b, [r.at[0], 0, r.at[1]]));
      assert.ok(Math.min(...us.map((u, i) => u - rails[i].d / 2)) < 0.2 && Math.max(...us.map((u, i) => u + rails[i].d / 2)) > L - 0.2, `${kind}: rails run end to end`);
    }
    if (kind === 'footbridge') assert.ok(rails.length > 0, 'footbridge: rope hand-line colliders');
    // colliders = drawn: inside the bridge's reach, not taller than what is drawn
    const top = Math.max(...d.parts.map(p => p.s === 'prism' && p.r?.[0] === -Math.PI / 2 ? Math.max(...p.pts.map(q => q[1])) : (p.p?.[1] ?? 0) + (p.h ?? p.rad ?? 0)));
    for (const x of d.boxes) {
      const u = along(b, [x.at[0], 0, x.at[1]]);
      assert.ok(u > -1.5 && u < L + 1.5, `${kind}: collider ${x.kind} along the bridge`);
      assert.ok(x.y1 > x.y0 && x.y1 <= top + 0.3, `${kind}: collider ${x.kind} (${x.y0}…${x.y1}) under the drawn top ${top}`);
    }
    // same input, same bridge
    assert.equal(JSON.stringify(describeBridge(b, S)), JSON.stringify(d));
  }
});

test('drawbridge raised: the leaf stands up and blocks the way; the walked line stops at the landing', () => {
  const b = { a: [0, 0], b: [10, 0], y: 1, base: -2, kind: 'drawbridge', raised: true };
  const d = describeBridge(b, S);
  assert.equal(d.raised, true);
  const leaf = d.boxes.find(x => x.kind === 'leaf');
  assert.ok(leaf && leaf.y1 - leaf.y0 > 5 && leaf.w >= 3.5, 'a tall, wide leaf collider');
  assert.ok(d.deck.every(p => p[0] <= d.landing + 0.01), 'deck ends at the landing');
  const down = describeBridge({ ...b, raised: false }, S);
  assert.ok(!down.boxes.some(x => x.kind === 'leaf'), 'lowered: nothing in the way');
});

test('humpback: the arch rises with the hump and stays under the deck; viaduct: a cutwater on every pier', () => {
  const h = describeBridge({ a: [0, 0], b: [12, 0], y: 1, base: -2, kind: 'humpback' }, S);
  assert.equal(h.arches.length, 1);
  assert.ok(h.arches[0].spring + h.arches[0].rise > 1 + 0.5, 'arch crown above the bank level (the hump lifts it)');
  assert.ok(h.arches[0].spring + h.arches[0].rise + BRIDGE_KINDS.humpback.crown <= 1 + BRIDGE_KINDS.humpback.arch + 0.01, 'crown stone kept under the deck');
  const v = describeBridge({ a: [0, 0], b: [40, 0], y: 9, base: -2, kind: 'viaduct' }, S);
  assert.ok(v.arches.length >= 3, 'several arches');
  assert.equal(v.parts.filter(p => p.tag === 'cutwater').length, (v.arches.length - 1) * 2, 'two cutwaters per pier');
  assert.equal(v.boxes.filter(x => x.kind === 'pier').length, v.arches.length - 1, 'a collider per pier');
});

test('kind list: every new kind has a label + about, and the old kinds still draw as before', () => {
  assert.deepEqual(BRIDGE_KIND_IDS.slice(0, 2), ['wood', 'stone']);
  for (const k of NEW) assert.ok(BRIDGE_KINDS[k].label && BRIDGE_KINDS[k].about, k);
  for (const kind of ['wood', 'stone']) {
    const d = describeBridge({ a: [0, 0], b: [14, 0], y: 0.6, base: -2.5, kind }, S);
    assert.equal(d.kind, undefined, `${kind} keeps its own return shape`);
    assert.ok(d.parts.length && d.deck.length);
  }
  // a game override in styles.json bridges.<kind> wins over the data module
  const S2 = { ...S, bridges: { ...S.bridges, covered: { width: 6 } } };
  assert.equal(describeBridge({ a: [0, 0], b: [10, 0], y: 1, kind: 'covered' }, S2).width, 6);
});
