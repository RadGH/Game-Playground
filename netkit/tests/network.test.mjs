// Net Kit — the network rules, on several seeds: every road reaches its places; no road meets water without a bridge or
// ford; every deck sits on its banks at its road's height; rivers only run downhill; no road goes through a wall
// without a gate; no town, house or wall in a river; same seed = same network. Each rule also FAILS when broken on
// purpose (lessons rule 32), and the crossing chooser reaches every kind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planNetwork, walkAt, profileAt } from '../js/network.js';
import { checkNetwork } from '../js/checks.js';
import { chooseCrossing, findCrossings } from '../js/crossings.js';
import { riverAt } from '../js/rivers.js';
import { terrainFrom } from '../js/terrain.js';
import { BRIDGE_KINDS } from '../../housekit/js/bridge-data.js';

const SEEDS = [1, 7, 22, 31];
const nets = new Map();
const net = seed => { if (!nets.has(seed)) nets.set(seed, planNetwork({ seed })); return nets.get(seed); };
const show = n => n.issues.map(i => `${i.rule}: ${i.text}`).join('\n');

for (const seed of SEEDS) test(`seed ${seed}: the whole network keeps every rule`, () => {
  const n = net(seed);
  assert.deepEqual(n.issues, [], show(n));
  assert.ok(n.rivers.length >= 2, 'rivers');
  assert.ok(n.roads.length >= 5, 'roads');
  assert.ok(n.crossings.length >= 3, 'crossings');
  assert.ok(n.towns.some(t => t.walls.some(w => w.rings.some(r => r.kind === 'town'))), 'a walled town');
  assert.ok(n.towns.some(t => t.houses.length >= 10), 'a town with houses (House Kit planner)');
});

for (const seed of SEEDS) test(`seed ${seed}: every road reaches its destinations`, () => {
  const n = net(seed), ids = new Set(n.roads.map(r => r.id));
  for (const p of [...n.places, ...n.exits]) assert.ok(n.roads.some(r => r.ends.some(e => e.place === p.id)), `${p.name} has a road`);
  for (const r of n.roads) for (const [i, e] of r.ends.entries()) {
    const end = r.pts[i ? r.pts.length - 1 : 0];
    if (e.place) { const p = [...n.places, ...n.exits].find(q => q.id === e.place); assert.ok(p, `${r.id} end place ${e.place}`); assert.ok(Math.hypot(end[0] - p.at[0], end[1] - p.at[1]) < (e.inside ? p.radius : 0.05), `${r.id} ends at ${p.name}`); }
    else { assert.ok(ids.has(e.road), `${r.id} joins ${e.road}`); const o = n.roads.find(q => q.id === e.road); const d = Math.min(...o.pts.slice(0, -1).map((a, k) => { const b = o.pts[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.max(0, Math.min(1, ((end[0] - a[0]) * (b[0] - a[0]) + (end[1] - a[1]) * (b[1] - a[1])) / (L * L))); return Math.hypot(end[0] - a[0] - (b[0] - a[0]) * t, end[1] - a[1] - (b[1] - a[1]) * t); })); assert.ok(d < 0.6, `${r.id}'s end is ON ${o.id} (${d.toFixed(2)} m off)`); }
  }
});

for (const seed of SEEDS) test(`seed ${seed}: no road crosses water without a crossing; every deck matches its banks and its road`, () => {
  const n = net(seed);
  for (const h of findCrossings(n.roads, n.waters)) assert.ok(n.roads.find(r => r.id === h.road).deckSeg[h.seg], `${h.road} meets ${h.river} at ${h.at} on a deck`);
  for (const c of n.crossings) {
    const D = c.deck, s = c.spec, rd = n.roads.find(r => r.id === c.road);
    assert.ok(Math.abs(D[0][1] - s.ya) < 0.03 && Math.abs(D[D.length - 1][1] - s.yb) < 0.03, `${c.id} deck ends`);
    assert.ok(Math.abs(profileAt(rd, s.a) - s.ya) < 0.05 && Math.abs(profileAt(rd, s.b) - s.yb) < 0.05, `${c.id}: the road meets the deck at its height`);
    for (const [p, y] of [[s.a, s.ya], [s.b, s.yb]]) { const g = n.T.heightAt(p[0], p[1]); assert.ok(g <= y + 0.12 && g >= y - 0.6, `${c.id} (${c.kind}): bank ${g.toFixed(2)} at a deck end ${y}`); }
    if (!c.wet) assert.ok(Math.min(...D.slice(1, -1).map(p => p[1])) > c.surface + 0.3, `${c.id} (${c.kind}) clears the water`);
    // the walker on the deck stands on the deck line
    const mid = D[Math.floor(D.length / 2)], w = walkAt(n, mid[0], mid[2]);
    assert.equal(w.on, 'deck'); assert.ok(Math.abs(w.y - mid[1]) < 0.05, `${c.id}: walked ${w.y} = deck ${mid[1]}`);
    assert.ok(c.reasons.length >= 3, `${c.id} says why`);
  }
});

for (const seed of SEEDS) test(`seed ${seed}: rivers flow downhill; towns, houses and walls stay out of the water; every road through a wall has a gate`, () => {
  const n = net(seed);
  for (const w of n.waters) if (w.kind !== 'moat') for (let i = 1; i < w.surface.length; i++) assert.ok(w.surface[i] <= w.surface[i - 1] + 1e-9, `${w.id} rises at ${i}`);
  for (const w of n.rivers) for (let i = 1; i < w.width.length; i++) assert.ok(w.width[i] >= w.width[i - 1], `${w.id} narrows downstream at ${i}`);
  for (const p of n.places) assert.equal(riverAt(n.waters, p.at[0], p.at[1], 0), null, `${p.name} not in water`);
  for (const t of n.towns) {
    for (const h of t.houses) assert.equal(riverAt(n.waters, h.house.at[0], h.house.at[1], 0), null, `${t.place.name}: house in water`);
    for (const w of t.walls) for (const r of w.rings) for (const p of r.line) assert.equal(riverAt(n.waters, p[0], p[1], 0), null, `${t.place.name}: ${r.kind} wall in water at ${p}`);
  }
  assert.ok(!n.issues.some(i => i.rule === 'wall'), show(n));
  // the castle: a closed moat round its bailey, joined to a river when one is near
  for (const C of n.castles) if (C.moat) { assert.ok(C.moat.closed && C.moat.pts.length > 12); if (C.channel) assert.ok(n.waters.some(w => w.id === C.channel.joins) || C.channel.joins === C.moat.id); }
});

test('same seed = the same network; another seed = another', () => {
  const a = planNetwork({ seed: 7, layouts: false }), b = planNetwork({ seed: 7, layouts: false }), c = planNetwork({ seed: 8, layouts: false });
  const key = n => JSON.stringify({ roads: n.roads.map(r => [r.tier, r.pts, r.y]), crossings: n.crossings.map(x => [x.kind, x.spec]), rivers: n.rivers.map(r => [r.pts, r.surface]), ground: n.T.fingerprint() });
  assert.equal(key(a), key(b));
  assert.notEqual(key(a), key(c));
});

test('checks fail when broken', () => {
  const n = planNetwork({ seed: 7 });
  assert.deepEqual(n.issues, [], show(n));
  const again = f => { const save = []; f(save); const out = checkNetwork(n); for (const undo of save.reverse()) undo(); return out.map(i => i.rule); };
  // a deck segment forgotten → a road meeting water with no crossing
  assert.ok(again(s => { const rd = n.roads.find(r => r.deckSeg.some(Boolean)), k = rd.deckSeg.findIndex(Boolean), v = rd.deckSeg[k]; rd.deckSeg[k] = null; s.push(() => { rd.deckSeg[k] = v; }); }).includes('crossing'));
  // a river that rises
  assert.ok(again(s => { const r = n.rivers[0], v = r.surface[5]; r.surface[5] = r.surface[4] + 1; s.push(() => { r.surface[5] = v; }); }).includes('downhill'));
  // a road removed → a place with no road
  assert.ok(again(s => { const i = n.roads.findIndex(r => r.ends.some(e => e.place?.startsWith('exit'))), r = n.roads[i]; n.roads.splice(i, 1); s.push(() => n.roads.splice(i, 0, r)); }).includes('reach'));
  // a deck end moved off its road's height
  assert.ok(again(s => { const c = n.crossings[0], v = c.spec.ya; c.spec.ya = v + 1; s.push(() => { c.spec.ya = v; }); }).includes('deck'));
  // a gate taken out of a wall
  assert.ok(again(s => { const w = n.towns.flatMap(t => t.walls).find(w => w.gates.length), g = w.gates.slice(); w.gates.length = 0; s.push(() => w.gates.push(...g)); }).includes('wall'));
  // a town moved into a river
  assert.ok(again(s => { const p = n.places[0], v = p.at, r = n.rivers[0], m = r.pts[Math.floor(r.pts.length / 2)]; p.at = m; s.push(() => { p.at = v; }); }).includes('wet'));
});

test('the crossing chooser: every kind, from the water, the tier and the culture', () => {
  const want = {
    drawbridge: { width: 6, depth: 1.6, tier: 'road', moat: true },
    stepping: { width: 4, depth: 0.5, tier: 'path' },
    footbridge: { width: 8, depth: 1.2, tier: 'path', span: 14 },
    ford: { width: 6, depth: 0.5, tier: 'track' },
    culvert: { width: 2.6, depth: 0.5, tier: 'road' },
    trestle: { width: 9, depth: 1.5, tier: 'track', rise: 6 },
    wood: { width: 10, depth: 1.4, tier: 'track', rise: 1.5, span: 20 },
    covered: { width: 9, depth: 1.2, tier: 'road', culture: 'timber-village', span: 20 },
    humpback: { width: 6, depth: 1, tier: 'road', culture: 'stone-town', span: 14 },
    stone: { width: 9, depth: 1.3, tier: 'road', culture: 'market-town', span: 20 },
    viaduct: { width: 18, depth: 2, tier: 'highway', span: 70 },
    // the flat-deck and wide-span kinds (2026-12-08)
    'flat-timber': { width: 7, depth: 1.4, tier: 'track', span: 10 },
    'flat-stone': { width: 6, depth: 1, tier: 'road', culture: 'stone-town', span: 12, rise: 1.8 },
    'multi-arch': { width: 24, depth: 2, tier: 'road', culture: 'market-town', span: 30 },
    'long-trestle': { width: 30, depth: 1.8, tier: 'road', culture: 'timber-village', span: 40 },
    'wide-road': { width: 9, depth: 1.3, tier: 'highway', culture: 'market-town', span: 20 },
  };
  for (const [kind, ctx] of Object.entries(want)) assert.equal(chooseCrossing(ctx).kind, kind, `${kind} ← ${JSON.stringify(ctx)}`);
  for (const k of Object.keys(BRIDGE_KINDS)) assert.ok(k in want, `the chooser can pick ${k}`);
  // a timber gully on a road: a trestle; the same in stone: a viaduct
  assert.equal(chooseCrossing({ width: 10, depth: 1.5, tier: 'road', culture: 'timber-village', rise: 7, span: 30 }).kind, 'trestle');
  assert.equal(chooseCrossing({ width: 10, depth: 1.5, tier: 'road', culture: 'stone-town', rise: 7, span: 30 }).kind, 'viaduct');
});

test("any game's ground: terrainFrom samples a groundAt into the same grids", () => {
  const T = terrainFrom({ groundAt: (x, z) => 20 + x * 0.02 - Math.abs(z) * 0.03, bounds: [-200, -200, 200, 200], cell: 2 });
  assert.ok(Math.abs(T.heightAt(10, 50) - (20 + 0.2 - 1.5)) < 0.02);
  const n = planNetwork({ seed: 3, terrain: T, towns: 3, rivers: 1, tributaries: 0, layouts: false });
  assert.ok(n.roads.length >= 1);
  assert.ok(!n.issues.some(i => ['crossing', 'deck', 'downhill'].includes(i.rule)), show(n));
});

test('the chooser by span and tier (2026-12-08): flat short spans, wide spans get the wide kinds, viaducts only past them', () => {
  const k = ctx => chooseCrossing({ width: 10, depth: 1.5, rise: 0.5, ...ctx }).kind;
  // highways: a wide road bridge from a short span up to the wide-span reach, then a viaduct; in timber country too
  for (const span of [12, 30, 60]) assert.equal(k({ tier: 'highway', culture: 'market-town', span }), 'wide-road', `highway ${span} m`);
  assert.equal(k({ tier: 'highway', culture: 'timber-village', span: 20 }), 'wide-road', 'highways are built in stone');
  assert.equal(k({ tier: 'highway', span: 80 }), 'viaduct');
  // roads near a stone town: humpback (low banks) or flat stone (high banks) on a short span, one arch, then several
  assert.equal(k({ tier: 'road', culture: 'stone-town', span: 14, rise: 0.4 }), 'humpback');
  assert.equal(k({ tier: 'road', culture: 'stone-town', span: 14, rise: 2 }), 'flat-stone');
  assert.equal(k({ tier: 'road', culture: 'stone-town', span: 19 }), 'stone');
  for (const span of [24, 40, 64]) assert.equal(k({ tier: 'road', culture: 'stone-town', span }), 'multi-arch', `road ${span} m`);
  // roads near a timber town: covered up to 30 m, then a long timber bridge
  assert.equal(k({ tier: 'road', culture: 'timber-village', span: 26 }), 'covered');
  assert.equal(k({ tier: 'road', culture: 'timber-village', span: 45 }), 'long-trestle');
  // tracks: flat plank bridge on a short span, the trestle-bent bridge in between, a long timber bridge past 30 m
  assert.equal(k({ tier: 'track', span: 11 }), 'flat-timber');
  assert.equal(k({ tier: 'track', span: 20 }), 'wood');
  assert.equal(k({ tier: 'track', span: 40 }), 'long-trestle');
  // every pick says why
  for (const kind of ['wide-road', 'multi-arch', 'long-trestle', 'flat-stone', 'flat-timber']) assert.ok(chooseCrossing({ width: 10, depth: 1.5, ...{ 'wide-road': { tier: 'highway', span: 20 }, 'multi-arch': { tier: 'road', culture: 'stone-town', span: 30 }, 'long-trestle': { tier: 'track', span: 40 }, 'flat-stone': { tier: 'road', culture: 'stone-town', span: 12, rise: 2 }, 'flat-timber': { tier: 'track', span: 10 } }[kind] }).reasons.length >= 3, kind);
});
