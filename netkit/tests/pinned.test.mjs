// Net Kit — pinned mode: a caller that already planned the rivers, places and roads (Planet Kit's planet pass) hands them
// in; Net Kit keeps them exactly, carves the rivers, routes or keeps the roads and resolves every crossing with its own
// chooser + the House Kit bridges. And without `pinned` the output is byte-for-byte what it was before the hook.
//   node --test netkit/tests/pinned.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { planNetwork } from '../js/network.js';
import { findCrossings } from '../js/crossings.js';
import { terrainFrom } from '../js/terrain.js';
import { fingerprint, fingerprintText } from '../../worldbuild/js/core.js';

// a valley running north → south (+z) down a gentle tilt; the river sits a metre under its floor
const ground = (x, z) => 18 + 0.03 * Math.abs(x) - 0.004 * z + 0.6 * Math.sin(x / 37) * Math.cos(z / 53);
const terrain = () => terrainFrom({ groundAt: ground, bounds: [-260, -260, 260, 260], cell: 2, seed: 5 });
function river() {
  const pts = [], surface = [], width = [], depth = [], s = [];
  for (let z = -300; z <= 300; z += 20) { const x = 18 * Math.sin(z / 90); pts.push([x, z]); surface.push(Math.round((17 - 0.004 * z) * 100) / 100); width.push(14); depth.push(1.6); s.push(pts.length > 1 ? s[s.length - 1] + Math.hypot(x - pts[pts.length - 2][0], 20) : 0); }
  return { id: 'pass-river', name: 'Pinned River', kind: 'river', pts, surface, width, depth, s, length: s[s.length - 1], mouth: 'edge', joins: null, flow: 0 };
}
const exits = () => [
  { id: 'exitW', kind: 'exit', name: 'West edge', at: [-256, 30], y: ground(-256, 30), radius: 0, river: null },
  { id: 'exitE', kind: 'exit', name: 'East edge', at: [256, -20], y: ground(256, -20), radius: 0, river: null },
];
const show = n => n.issues.map(i => `${i.rule}: ${i.text}`).join('\n');
const key = n => JSON.stringify({ roads: n.roads.map(r => [r.tier, r.pts, r.y]), crossings: n.crossings.map(c => [c.kind, c.spec, c.deck]), rivers: n.rivers.map(r => [r.pts, r.surface]), ground: n.T.fingerprint() });

test('without `pinned` the network is byte-for-byte what it was before the hook', () => {
  // recorded from the code before the pinned hook was added (2026-12-04): ground + water grids, then every river, place,
  // exit, road, crossing (spec, deck, reasons), issue and town house count as JSON
  // re-recorded 2026-12-08 when the chooser learnt the wide-span kinds: the only change is each seed's highway bridge
  // (stone -> wide-road, its deck ends + the graded road round it); with the old chooser the old prints still matched
  // (7: '92012fcf:f9352ec9:122428', 22: 'd7bd51c7:e53cee68:122589')
  const before = { 7: '98660f31:bdcd660e:122595', 22: 'b9a18564:e2aac6a5:122652' };
  const strip = (k, v) => (typeof v === 'function' ? undefined : v);
  for (const seed of [7, 22]) {
    const n = planNetwork({ seed, size: 768, towns: 4 });
    const txt = JSON.stringify({ rivers: n.rivers, waters: n.waters, places: n.places, exits: n.exits, roads: n.roads, crossings: n.crossings, issues: n.issues, towns: n.towns.map(t => [t.place?.id ?? t.place, t.houses.length, t.walls?.length ?? 0]) }, strip);
    assert.equal(fingerprint(n.T.fine.data, n.water.data) + ':' + fingerprintText(txt) + ':' + txt.length, before[seed], `seed ${seed}`);
  }
});

test('pinned rivers are kept exactly (and the caller\'s objects are not touched); places are not planned', () => {
  const rv = river(), copy = JSON.parse(JSON.stringify(rv));
  const n = planNetwork({ seed: 3, terrain: terrain(), layouts: false, pinned: { rivers: [rv], exits: exits(), links: [{ from: 'exitW', to: 'exitE', tier: 'road' }] } });
  assert.equal(n.rivers.length, 1);
  for (const k of ['id', 'pts', 'surface', 'width', 'depth']) assert.deepEqual(n.rivers[0][k], copy[k], k);
  assert.deepEqual(rv, copy, 'the pinned river object is unchanged');
  assert.equal(n.places.length, 0);
  assert.deepEqual(n.exits.map(e => e.id), ['exitW', 'exitE']);
  // still carved: the ground at the river's middle is under its water, the water grid holds its surface
  const w = n.waterAt(rv.pts[15][0], rv.pts[15][1]);
  assert.ok(w && Math.abs(w.surface - rv.surface[15]) < 0.05 && w.depth > 1, JSON.stringify(w));
});

test('a road routed between two pinned exits across a pinned river gets a bridge; no road meets water without a deck', () => {
  const n = planNetwork({ seed: 3, terrain: terrain(), layouts: false, pinned: { rivers: [river()], exits: exits(), links: [{ from: 'exitW', to: 'exitE', tier: 'road' }] } });
  assert.ok(n.roads.length >= 1, 'a road');
  assert.ok(n.roads.some(r => r.ends.some(e => e.place === 'exitW')) && n.roads.some(r => r.ends.some(e => e.place === 'exitE')), 'both exits reached');
  assert.ok(n.crossings.length >= 1, 'a crossing');
  for (const c of n.crossings) assert.ok(!['ford', 'stepping'].includes(c.kind) && c.spec && c.deck.length >= 2, `${c.id}: a ${c.kind} bridge`);
  for (const h of findCrossings(n.roads, n.waters)) assert.ok(n.roads.find(r => r.id === h.road).deckSeg[h.seg], `${h.road} meets ${h.river} at ${h.at} on a deck`);
  assert.deepEqual(n.issues.filter(i => ['crossing', 'deck', 'downhill', 'reach', 'wet'].includes(i.rule)), [], show(n));
});

test('pinned road lines are kept (only the stretch over the water becomes the straight deck); a culture picks the kind', () => {
  const line = []; for (let x = -256; x <= 256; x += 16) line.push([x, Math.round((30 - (x + 256) * 50 / 512) * 100) / 100]);
  line[line.length - 1] = [256, -20];
  const run = culture => planNetwork({ seed: 3, terrain: terrain(), layouts: false, pinned: { rivers: [river()], exits: exits(), roads: [{ id: 'pass-road', tier: 'road', pts: line }], culture } });
  const n = run(null);
  assert.equal(n.roads.length, 1);
  const rd = n.roads[0];
  assert.deepEqual(rd.ends.map(e => e.place), ['exitW', 'exitE'], 'the ends name the exits there');
  assert.equal(n.crossings.length, 1);
  const c = n.crossings[0];
  // every input point off the deck is still on the road (the grading only adds points between them)
  for (const p of line) { const onDeck = Math.hypot(p[0] - c.at[0], p[1] - c.at[1]) < c.length / 2 + 1; if (!onDeck) assert.ok(rd.pts.some(q => Math.abs(q[0] - p[0]) < 0.01 && Math.abs(q[1] - p[1]) < 0.01), `kept ${p}`); }
  assert.deepEqual(n.issues.filter(i => ['crossing', 'deck', 'downhill', 'reach', 'wet'].includes(i.rule)), [], show(n));
  // a timber culture near the crossing changes the House Kit kind (covered timber bridge on a road)
  assert.equal(run('timber-village').crossings[0].kind, 'covered');
});

test('pinned mode is repeatable: same input = the same network', () => {
  const mk = () => planNetwork({ seed: 3, terrain: terrain(), layouts: false, pinned: { rivers: [river()], exits: exits(), links: [{ from: 'exitW', to: 'exitE', tier: 'road' }] } });
  assert.equal(key(mk()), key(mk()));
});
