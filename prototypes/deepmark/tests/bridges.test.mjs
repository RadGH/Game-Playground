// Deepmark — every road meets its bridge (owner #285, iPhone, Millbridge: "bridge does not connect to road" — the high
// street stopped 1.5 m short of the stone bridge, grass between road and deck, and the deck's end stood 0.25 m over the
// road). For Millbridge and every outdoor zone, several seeds:
//   * no stretch of road runs through the stream except on a bridge deck (centre line and both edges, every 0.5 m)
//   * each end of every bridge has a road whose end sits on it (≤ 0.3 m), comes in along the deck (≤ 10°), is about as
//     wide as the deck, and whose top meets the deck's end height (≤ 0.15 m, lessons 22 / G2)
//   node --test prototypes/deepmark/tests/bridges.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { planTown, lineDist } from '../js/rules/town.js';
import { planFields } from '../js/rules/fields.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const TOWN = J('../data/town.json'), FIELDS = J('../data/fields.json'), STYLES = J('../../../housekit/data/styles.json');
const { D } = await bootDeepmark({ seed: 7 });
const SEEDS = [1, 7, 123, 4242, 74996];               // 74996: the owner's Millbridge in #285
const ZONES = Object.keys(FIELDS).filter(k => !k.startsWith('_'));
const LIFT = { street: STYLES.roads.lift, drive: 0.045 };

/** Every road of a place as { id, pts, width, lift } (the House Kit's network + the drives laid as gravel / earth). */
function roadsOf(layout, drives) {
  return [
    ...(layout.roads?.streets || []).map(s => ({ id: s.id, pts: s.pts, width: s.width, lift: LIFT.street })),
    ...drives.map((d, i) => ({ id: d.id || 'drive' + i, pts: d.pts, width: d.width ?? 3.4, lift: LIFT.drive })),
  ];
}

/** What is wrong where roads meet water and bridges: [] = every crossing has a bridge and every bridge end a road. */
export function bridgeIssues({ roads, bridges, groundAt, inWater }) {
  const out = [];
  const onDeck = (x, z) => bridges.some(b => {
    const a = b.deck[0], c = b.deck.at(-1), dx = c[0] - a[0], dz = c[2] - a[2], L = Math.hypot(dx, dz);
    const u = ((x - a[0]) * dx + (z - a[2]) * dz) / L, lat = Math.abs((x - a[0]) * dz - (z - a[2]) * dx) / L;
    return u >= -0.2 && u <= L + 0.2 && lat <= b.width / 2 + 0.2;
  });
  // (1) no road through the water off a deck
  for (const r of roads) for (let k = 1; k < r.pts.length; k++) {
    const p = r.pts[k - 1], q = r.pts[k], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 1e-6) continue;
    const ux = (q[0] - p[0]) / L, uz = (q[1] - p[1]) / L;
    for (let s = 0; s <= L; s += 0.5) for (const lat of [0, r.width / 2 - 0.3, -(r.width / 2 - 0.3)]) {
      const x = p[0] + ux * s + uz * lat, z = p[1] + uz * s - ux * lat;
      if (inWater(x, z) && !onDeck(x, z)) { out.push({ what: 'road in the water off a bridge', road: r.id, at: [+x.toFixed(2), +z.toFixed(2)] }); break; }
    }
  }
  // (2) every bridge end: a road ends on it, along the deck, as wide, at the deck's height
  for (const [bi, b] of bridges.entries()) for (const [E, O] of [[b.deck[0], b.deck.at(-1)], [b.deck.at(-1), b.deck[0]]]) {
    const L = Math.hypot(O[0] - E[0], O[2] - E[2]), ax = (O[0] - E[0]) / L, az = (O[2] - E[2]) / L;
    let best = null;
    for (const r of roads) for (const e of [0, 1]) {
      const P = e ? r.pts.at(-1) : r.pts[0], Q = e ? r.pts.at(-2) : r.pts[1];
      const d = Math.hypot(P[0] - E[0], P[1] - E[2]);
      if (d > 3) continue;
      const hl = Math.hypot(P[0] - Q[0], P[1] - Q[1]) || 1, cos = ((P[0] - Q[0]) * ax + (P[1] - Q[1]) * az) / hl;
      if (!best || d < best.d) best = { r, d, cos, top: groundAt(P[0], P[1]) + r.lift };
    }
    const at = [E[0], E[2]];
    if (!best || best.d > 0.3) { out.push({ what: 'bridge end with no road on it', bridge: bi, at, gap: best ? +best.d.toFixed(2) : null }); continue; }
    if (best.cos < Math.cos(10 * Math.PI / 180)) out.push({ what: 'road meets the bridge askew', bridge: bi, road: best.r.id, at, deg: +(Math.acos(Math.min(1, best.cos)) * 180 / Math.PI).toFixed(1) });
    if (best.r.width < b.width - 1) out.push({ what: 'road narrower than the deck', bridge: bi, road: best.r.id, at, road_w: best.r.width, deck_w: b.width });
    if (Math.abs(best.top - E[1]) > 0.15) out.push({ what: 'deck end not level with the road', bridge: bi, road: best.r.id, at, step: +(E[1] - best.top).toFixed(2) });
  }
  return out;
}

const waterOf = stream => (x, z) => lineDist(stream.pts, x, z) < stream.width / 2;

test('Millbridge (and Stonecross, round D9): the bridge meets the high street and the east road, level, along the deck; no road wades the stream (5 seeds)', () => {
  for (const id of ['millbridge', 'stonecross']) for (const seed of SEEDS) {
    const P = planTown(TOWN, seed, STYLES, { id });
    assert.ok(P.layout.bridges.length >= 1, 'a bridge over the stream');
    const issues = bridgeIssues({ roads: roadsOf(P.layout, P.desc.drives), bridges: P.layout.bridges, groundAt: P.groundAt, inWater: waterOf(P.stream) });
    assert.deepEqual(issues, [], `${id} seed ${seed}: ${JSON.stringify(issues.slice(0, 4))}`);
  }
});

test('every outdoor zone: each brook crossing has its bridge and both ends sit on the road (5 seeds each)', () => {
  let bridges = 0;
  for (const id of ZONES) for (const seed of SEEDS) {
    const open = Object.fromEntries(ZONES.map(z => [z, true]));
    const F = planFields(FIELDS, D, id, seed, STYLES, { open });
    if (!F.stream) { assert.equal(F.layout.bridges.length, 0, `${id}: no brook, no bridge`); continue; }
    assert.equal(F.layout.bridges.length, 1, `${id}: the brook's bridge`);
    bridges++;
    const issues = bridgeIssues({ roads: roadsOf(F.layout, F.drives), bridges: F.layout.bridges, groundAt: F.groundAt, inWater: waterOf(F.stream) });
    assert.deepEqual(issues, [], `${id} seed ${seed}: ${JSON.stringify(issues.slice(0, 4))}`);
  }
  assert.ok(bridges >= 15, `bridges checked: ${bridges}`);
});

test('the check catches the old, broken Millbridge (#285): a street 1.5 m short of the deck, the deck 0.25 m over the road, a road through the water', () => {
  const deck = { deck: [[13.5, 0.3, 0], [22, 1.2, 0], [30.5, 0.3, 0]], width: 5.5 };
  const stream = { pts: [[22, -40], [22, 40]], width: 8 };
  const roads = [
    { id: 'high-street', pts: [[-58, 0], [12, 0]], width: 6, lift: 0.05 },          // the old end: 1.5 m short
    { id: 'mill-lane', pts: [[30.5, 0], [40, 0]], width: 4.5, lift: 0.045 },
    { id: 'ford', pts: [[10, 20], [34, 20]], width: 4, lift: 0.045 },                // wades the stream
  ];
  const issues = bridgeIssues({ roads, bridges: [deck], groundAt: () => 0, inWater: waterOf(stream) });
  const what = issues.map(i => i.what);
  assert.ok(what.includes('bridge end with no road on it'), JSON.stringify(issues));
  assert.ok(what.includes('deck end not level with the road'), JSON.stringify(issues));
  assert.ok(what.includes('road in the water off a bridge'), JSON.stringify(issues));
});

// ---- round D10: walk every bridge (House Kit: "long-trestle / flat-timber decks are not walked"). The walker read the
// abutments and pile rows under those decks as walls across them. Now each box under a deck carries `under` (House Kit
// js/bridges.js) and the walk skips it on the deck. For every place, every seed and EVERY House Kit bridge kind laid in
// over each zone's brook: a hero steps across the deck both ways every 0.5 m along the centre and both edges with the
// game's own settle, never stops, and stands at the drawn deck's height.
import { createTownWalk } from '../js/rules/townwalk.js';
import { BRIDGE_KIND_IDS } from '../../../housekit/js/bridge-data.js';

/** Step a walk across each deck: → [{ what, bridge, lane, dir, at }] ([] = every deck crossed both ways, at its height). */
export function deckWalkIssues(walk, bridges, { step = 0.5 } = {}) {
  const out = [];
  for (const [bi, b] of bridges.entries()) {
    const a = b.deck[0], c = b.deck.at(-1), L = Math.hypot(c[0] - a[0], c[2] - a[2]), ux = (c[0] - a[0]) / L, uz = (c[2] - a[2]) / L;
    const e = b.width / 2 - 1.1, lanes = e > 0.3 ? [0, e, -e] : [0];
    for (const lat of lanes) for (const dir of [1, -1]) {
      const P = s => ({ x: a[0] + ux * s + uz * lat, z: a[2] + uz * s - ux * lat });
      const s0 = dir > 0 ? -1.5 : L + 1.5, s1 = dir > 0 ? L + 1.5 : -1.5;
      let at = walk.standAt(P(s0).x, P(s0).z), stuck = null;
      for (let s = s0 + dir * step; dir > 0 ? s <= s1 : s >= s1; s += dir * step) {
        const want = P(s), got = walk.settle(at, want);
        if (Math.hypot(got.x - want.x, got.z - want.z) > 0.05) { stuck = want; break; }
        at = got;
        const dk = walk.deckAt(at.x, at.z);
        if (s > 0.6 && s < L - 0.6 && dk == null) { out.push({ what: 'off the deck mid-bridge', bridge: bi, lane: +lat.toFixed(2), dir, at: [+at.x.toFixed(2), +at.z.toFixed(2)] }); break; }
        if (dk != null && Math.abs(walk.y(at.x, at.z) - dk) > 1e-6) out.push({ what: 'walked height is not the deck', bridge: bi, at: [at.x, at.z] });
      }
      if (stuck) out.push({ what: 'stopped on the bridge', bridge: bi, lane: +lat.toFixed(2), dir, at: [+stuck.x.toFixed(2), +stuck.z.toFixed(2)] });
    }
  }
  return out;
}

const walkOf = (P, circles) => createTownWalk({ bounds: P.walkBounds, boxes: P.layout.boxes, circles, groundAt: P.groundAt, water: P.wet, decks: P.layout.bridges });

test('round D10: every bridge of every place is walked both ways, centre and edges, every 0.5 m — Millbridge, Stonecross, every zone (5 seeds)', () => {
  let n = 0;
  for (const id of ['millbridge', 'stonecross']) for (const seed of SEEDS) {
    const P = planTown(TOWN, seed, STYLES, { id });
    const issues = deckWalkIssues(walkOf(P, P.biome.colliders), P.layout.bridges);
    assert.deepEqual(issues, [], `${id} seed ${seed}: ${JSON.stringify(issues.slice(0, 3))}`); n += P.layout.bridges.length;
  }
  for (const id of ZONES) for (const seed of SEEDS) {
    const F = planFields(FIELDS, D, id, seed, STYLES, { open: Object.fromEntries(ZONES.map(z => [z, true])) });
    const issues = deckWalkIssues(walkOf(F, [...F.biome.colliders, ...F.wood.colliders]), F.layout.bridges);
    assert.deepEqual(issues, [], `${id} seed ${seed}: ${JSON.stringify(issues.slice(0, 3))}`); n += F.layout.bridges.length;
  }
  assert.ok(n >= 25, `bridges walked: ${n}`);
});

test('round D10: every House Kit bridge kind laid over each brook is walked (long-trestle and flat-timber included), and the old walker failed them', () => {
  const zones = ZONES.filter(id => FIELDS[id].bridge);
  let n = 0;
  for (const kind of BRIDGE_KIND_IDS.filter(k => k !== 'drawbridge' && k !== 'wide-road')) for (const id of zones) {   // (a two-cart road bridge is never laid on a 4 m lane)
    const data = structuredClone(FIELDS); data[id].bridge.kind = kind;
    const F = planFields(data, D, id, 7, STYLES, { open: Object.fromEntries(ZONES.map(z => [z, true])) });
    const issues = deckWalkIssues(walkOf(F, [...F.biome.colliders, ...F.wood.colliders]), F.layout.bridges);
    assert.deepEqual(issues, [], `${kind} in ${id}: ${JSON.stringify(issues.slice(0, 3))}`); n++;
  }
  assert.ok(n >= 30, `kinds × zones: ${n}`);
  // the D9 walk (boxes read against the ground, `under` ignored) is stopped on both new kinds
  for (const kind of ['long-trestle', 'flat-timber']) {
    const data = structuredClone(FIELDS); data.reedwater.bridge.kind = kind;
    const F = planFields(data, D, 'reedwater', 7, STYLES, { open: {} });
    const old = createTownWalk({ bounds: F.walkBounds, boxes: F.layout.boxes.map(({ under, ...b }) => b), circles: [...F.biome.colliders, ...F.wood.colliders], groundAt: F.groundAt, water: F.wet, decks: F.layout.bridges });
    assert.ok(deckWalkIssues(old, F.layout.bridges).some(i => i.what === 'stopped on the bridge'), `${kind}: the old walk is caught`);
  }
});
