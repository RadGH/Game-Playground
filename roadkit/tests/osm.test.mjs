// Road Kit — roads from map data (js/osm.js) and buildings on footprints (js/footprints.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kindFromTags, solveHeights, importWays, smoothPolyline, controlsFromMap } from '../js/osm.js';
import { createRoadNetwork } from '../js/network.js';
import { checkPieces, sampleRoad } from '../js/curve.js';
import { buildFootprints, triangulate, orientedBox } from '../js/footprints.js';
import { autoControl } from '../js/control.js';

test('map tags → kinds: freeway carriageways, ramps, divided roads, one-ways, streets, paths; lanes from the tags', () => {
  const k = t => kindFromTags(t, { urban: true });
  assert.equal(k({ highway: 'motorway', oneway: 'yes', lanes: '3' }).kind, 'motorway1');
  assert.equal(k({ highway: 'motorway', oneway: 'yes', lanes: '3' }).lanes, 3);
  assert.equal(k({ highway: 'motorway_link' }).kind, 'ramp');
  assert.equal(k({ highway: 'motorway_link' }).oneway, 1, 'links are one-way');
  assert.equal(kindFromTags({ highway: 'primary', oneway: 'yes', lanes: '2' }, { urban: true, divided: true }).kind, 'carriage');
  assert.equal(k({ highway: 'secondary', oneway: 'yes' }).kind, 'oneway');
  assert.equal(k({ highway: 'primary', lanes: '5' }).kind, 'avenue');
  assert.equal(k({ highway: 'tertiary' }).kind, 'collector');
  assert.equal(kindFromTags({ highway: 'primary', lanes: '2', maxspeed: '55 mph' }, { urban: false }).kind, 'rural');
  assert.equal(k({ highway: 'residential' }).kind, 'street');
  assert.deepEqual(k({ highway: 'primary', 'lanes:forward': '2', 'lanes:backward': '1' }).lanes, [1, 2]);
  assert.equal(k({ highway: 'cycleway' }).kind, 'path');
  assert.equal(k({ highway: 'footway', surface: 'dirt' }), null, 'dirt trails are not paved paths');
  assert.equal(k({ highway: 'residential', oneway: '-1' }).oneway, -1);
  assert.equal(k({ highway: 'primary', bridge: 'yes', layer: '1' }).bridge, true);
  assert.equal(k({ highway: 'bus_stop' }), null);
});

test('heights: an overpass clears the road under it by 7.2 m and its approaches keep their grade; a bridge clears water', () => {
  const flat = () => 100;
  // a street along x, a road crossing it on a bridge (layer 1) along z, with approaches
  const lines = [
    { pts: [[-300, 0], [300, 0]], kind: 'street', layer: 0 },
    { pts: [[0, -400], [0, -60]], kind: 'avenue', layer: 0 },
    { pts: [[0, -60], [0, 60]], kind: 'avenue', layer: 1, bridge: true },
    { pts: [[0, 60], [0, 400]], kind: 'avenue', layer: 0 },
  ];
  const report = [];
  const H = solveHeights(lines, { groundAt: flat, report });
  assert.ok(report.length >= 1, 'one crossing found');
  for (const c of report) assert.ok(c.clear >= 7.2 - 0.05, 'clearance ' + c.clear.toFixed(2));
  // the shared vertices agree
  assert.ok(Math.abs(H[1][1] - H[2][0]) < 1e-4 && Math.abs(H[2][1] - H[3][0]) < 1e-4);
  // the approach falls at the avenue's grade (6 %) at most
  const ap = H[1], d = 340;
  assert.ok((ap[1] - ap[0]) / d <= 0.06 + 1e-3, 'approach grade ' + ((ap[1] - ap[0]) / d).toFixed(3));
  assert.ok(Math.abs(H[0][0] - 100) < 0.01, 'the street stays on the ground');
  // a bridge over water: 5 m over the water
  const W = solveHeights([{ pts: [[-200, 0], [-60, 0]], kind: 'street' }, { pts: [[-60, 0], [0, 0], [60, 0]], kind: 'street', bridge: true }, { pts: [[60, 0], [200, 0]], kind: 'street' }],
    { groundAt: (x) => (Math.abs(x) < 50 ? 92 : 100), waterAt: x => (Math.abs(x) < 50 ? 95 : false) });
  assert.ok(W[1][1] >= 100 - 1e-6, 'the deck spans between its ends (no sag to the river)');
});

test('ways → network: junctions where ways share a vertex, smooth curves (no kinks), heights carried, a ramp Y is a flow node', () => {
  const net = createRoadNetwork(null, { groundAt: () => 50 });
  const ways = [
    { pts: [[0, 0], [100, 0], [200, 10], [300, 40]], ys: [50, 50, 51, 52], kind: 'avenue', lanes: 2, name: 'Main' },
    { pts: [[100, -120], [100, 0], [100, 150]], ys: [50, 50, 50], kind: 'street', name: 'Cross' },
    // a freeway carriageway with a ramp peeling off at a shallow angle
    { pts: [[0, 500], [200, 500], [500, 500]], ys: [50, 50, 50], kind: 'motorway1', lanes: 2, name: 'I-5' },
    { pts: [[200, 500], [320, 520], [420, 560]], ys: [50, 50, 50], kind: 'ramp', lanes: 1 },
  ];
  const r = importWays(net, ways);
  assert.ok(r.edges.length >= 7, 'split at the shared vertices: ' + r.edges.length);
  const nodes = net.nodes();
  const cross = nodes.find(n => Math.hypot(n.x - 100, n.z) < 0.1);
  assert.ok(cross && cross.legs === 4 && cross.type === 'junction', 'a crossroads');
  const y = nodes.find(n => Math.hypot(n.x - 200, n.z - 500) < 0.1);
  assert.equal(y.type, 'flow', 'the ramp Y');
  for (const e of net.edges()) {
    const ck = checkPieces(e.pieces);
    assert.ok(ck.kink < 0.02 && ck.gap < 0.02, `edge ${e.id} kink ${ck.kink} gap ${ck.gap}`);
    assert.ok([...e.ys].every(Number.isFinite));
    const a = net.node(e.a), b = net.node(e.b);
    assert.ok(Math.hypot(e.pts[0].x - a.x, e.pts[0].z - a.z) < 0.02 && Math.hypot(e.pts[e.pts.length - 1].x - b.x, e.pts[e.pts.length - 1].z - b.z) < 0.02, 'ends on their nodes');
  }
  // the map's signals decide: a junction with a signal near gets one, a busy junction without one gets stops
  controlsFromMap(net, { signals: [[100, 1]] });
  assert.equal(net.node(cross.id).control, 'signal');
});

test('smoothed polylines keep their ends and pass close to every corner', () => {
  const P = [[0, 0], [50, 0], [80, 30], [80, 90], [40, 120]];
  const pieces = smoothPolyline(P, { radius: 20 });
  const s = sampleRoad(pieces, 1);
  assert.ok(Math.hypot(s[0].x, s[0].z) < 1e-6 && Math.hypot(s[s.length - 1].x - 40, s[s.length - 1].z - 120) < 1e-6);
  assert.ok(checkPieces(pieces).kink < 0.01);
  for (const [x, z] of P.slice(1, -1)) assert.ok(Math.min(...s.map(p => Math.hypot(p.x - x, p.z - z))) < 9, 'near corner ' + x + ',' + z);
});

test('paths meet without signs or signals', () => {
  assert.equal(autoControl([{ kind: 'path', h: 0 }, { kind: 'path', h: 2 }, { kind: 'path', h: 4 }]), 'none');
});

test('footprint buildings: walls face out, roofs up, a gable on a house, flat roofs elsewhere, nothing floats', () => {
  const ring = [[0, 0], [12, 0], [12, 8], [0, 8]];
  const ground = (x, z) => 10 + x * 0.05;        // a slope
  const r = buildFootprints([{ ring, height: 6, levels: 2, use: 'house', id: 1 }, { ring: [[30, 0], [70, 0], [70, 25], [50, 25], [50, 40], [30, 40]], height: 14, levels: 4, use: 'office', id: 2 }], { groundAt: ground });
  assert.equal(r.stats.buildings, 2); assert.equal(r.stats.pitched, 1);
  let bad = 0, minY = Infinity;
  for (let k = 0; k < r.i.length; k += 3) {
    const v = j => [r.p[r.i[j] * 3], r.p[r.i[j] * 3 + 1], r.p[r.i[j] * 3 + 2]];
    const a = v(k), b = v(k + 1), c = v(k + 2), e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], m = r.i[k] * 3;
    if (n[0] * r.n[m] + n[1] * r.n[m + 1] + n[2] * r.n[m + 2] <= 0) bad++;
    minY = Math.min(minY, a[1], b[1], c[1]);
  }
  assert.equal(bad, 0, 'triangles wound the way their normals point');
  assert.ok(minY < 10, 'the foundation reaches the lowest ground');
  assert.equal(triangulate([[0, 0], [4, 0], [4, 4], [2, 2], [0, 4]]).length, 9);
  const ob = orientedBox([[0, 0], [10, 5], [7, 11], [-3, 6]]);
  assert.ok(ob.fill > 0.98 && Math.abs(ob.L - Math.hypot(10, 5)) < 0.5);
});
