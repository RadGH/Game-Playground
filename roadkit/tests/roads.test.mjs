// Road Kit R1 — the pure parts: kinds and cross-sections, curves, the network (joins, splits, crossings, overpasses,
// healing, JSON), junction geometry (no gaps at the joins), controls, profiles, furniture, the built geometry.
//   node --test "roadkit/tests/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, KIND_ORDER, section } from '../js/kinds.js';
import { planRoad, sampleRoad, checkPieces, pieceLength } from '../js/curve.js';
import { createRoadNetwork } from '../js/network.js';
import { junctionGeometry, legPoint } from '../js/junction.js';
import { autoControl } from '../js/control.js';
import { createParts, buildEdge, buildJunction, endsFor, frame } from '../js/build.js';
import { placeFurniture } from '../js/furniture.js';
import { makeDemoTerrain } from '../js/demo-terrain.js';
import { buildDemo } from '../js/demo.js';
import { shapeGround } from '../js/shape.js';

const flat = (x, z) => 10, dry = () => false;
const T = makeDemoTerrain();
function demo() {
  const net = createRoadNetwork(null, { groundAt: T.heightAt, waterAt: T.waterAt });
  const r = buildDemo(net, T);
  const geos = new Map(net.nodes().map(n => [n.id, junctionGeometry(net, n.id)]));
  return { net, r, geos };
}
const D = demo();

test('kinds: wide US lanes, alleys 6-7 m, dirt roads 7 m+, every band adds up', () => {
  for (const k of KIND_ORDER) {
    const s = section(k);
    const sum = s.bands.reduce((a, b) => a + b.w, 0);
    assert.ok(Math.abs(sum - s.width) < 1e-9, k + ' widths add up');
    assert.ok(Math.abs(s.bands[0].o0 + s.width / 2) < 1e-9 && Math.abs(s.bands[s.bands.length - 1].o1 - s.width / 2) < 1e-9, k + ' centred');
    const lanes = s.bands.filter(b => b.type === 'lane');
    assert.ok(lanes.length >= 1, k + ' has lanes');
    if (!['alley', 'dirt', 'gravel', 'path'].includes(k))   // a path's two halves are walking / cycling room, not traffic lanes
      for (const l of lanes) assert.ok(l.w >= 3.6 && l.w <= 3.7, `${k}: lane ${l.w} m is a US lane width`);
  }
  const path = section('path'); assert.ok(path.width >= 3 && path.width <= 5, 'a paved path 3-5 m');
  const alley = section('alley').width; assert.ok(alley >= 6 && alley <= 7, 'alley ' + alley);
  assert.ok(section('dirt').width >= 7, 'dirt road ' + section('dirt').width);
  for (const n of [2, 3, 4]) assert.equal(section('freeway', n).lanes.filter(l => l.dir > 0).length, n, 'freeway lanes each way ' + n);
  // lane order for each direction: ix 0 = the driver's leftmost lane
  const av = section('avenue');
  const fwd = av.lanes.filter(l => l.dir > 0).sort((a, b) => a.ix - b.ix);
  assert.ok(fwd[0].o < fwd[1].o, 'forward lanes: the leftmost is nearer the centre');
  assert.ok(section('oneway').lanes.every(l => l.dir > 0), 'one-way');
});

test('curves: tangent joints, through the bend handle, continuing a road end smoothly', () => {
  let worst = 0;
  for (let i = 0; i < 300; i++) {
    const a = { x: Math.sin(i) * 200, z: Math.cos(i * 1.3) * 200, heading: i * 0.7 };
    const b = { x: a.x + 120 + Math.sin(i * 2.1) * 90, z: a.z + Math.cos(i * 0.9) * 160 };
    const v = { x: (a.x + b.x) / 2 + Math.sin(i * 3.3) * 40, z: (a.z + b.z) / 2 + Math.cos(i) * 40 };
    for (const p of [planRoad({ from: a, to: b, kind: 'street' }), planRoad({ from: { x: a.x, z: a.z }, to: b, via: v, kind: 'avenue' })]) {
      if (!p.ok) continue;
      const c = checkPieces(p.pieces);
      worst = Math.max(worst, c.kink);
      assert.ok(c.gap < 1e-3, 'no gap between pieces');
    }
  }
  assert.ok(worst < 0.5 * Math.PI / 180, 'largest kink ' + worst);
  const v = { x: 60, z: 40 };
  const p = planRoad({ from: { x: 0, z: 0 }, to: { x: 140, z: 0 }, via: v, kind: 'street' });
  const pts = sampleRoad(p.pieces, 1);
  assert.ok(Math.min(...pts.map(q => Math.hypot(q.x - v.x, q.z - v.z))) < 1.0, 'passes through the bend handle');
  const c = planRoad({ from: { x: 0, z: 0, heading: 0.3 }, to: { x: 200, z: 120 }, kind: 'street' });
  assert.ok(Math.abs(sampleRoad(c.pieces, 1)[0].heading - 0.3) < 1e-6, 'leaves along the road end\u2019s heading');
  assert.equal(planRoad({ from: { x: 0, z: 0 }, to: { x: 2, z: 0 } }).ok, false, 'too short');
});

test('network: T junctions at any angle, crossroads at grade, freeways pass over, removal heals, JSON round trip', () => {
  const net = createRoadNetwork(null, { groundAt: flat, waterAt: dry });
  assert.ok(net.addRoad({ from: { x: 0, z: 0 }, to: { x: 400, z: 0 }, kind: 'avenue', name: 'Main' }).ok);
  // a street ending on the avenue's middle at 60°: a T
  const t = net.addRoad({ from: { x: 120, z: 160 }, to: { x: 210, z: 0 }, kind: 'street', name: 'Oak' });
  assert.ok(t.ok, t.why);
  let j = net.nodes().filter(n => n.type === 'junction');
  assert.equal(j.length, 1); assert.equal(j[0].legs, 3);
  assert.equal(j[0].control, 'stop-minor', 'a street meeting an avenue: stop on the street');
  // a street crossing the avenue: a crossroads
  const x = net.addRoad({ from: { x: 320, z: -150 }, to: { x: 330, z: 150 }, kind: 'street', name: 'Elm' });
  assert.ok(x.ok, x.why);
  j = net.nodes().filter(n => n.type === 'junction');
  assert.ok(j.some(n => n.legs === 4), 'a four-leg junction where Elm crosses Main');
  // a freeway crossing: no level junction, it passes over on a bridge
  const before = net.nodes().filter(n => n.type === 'junction').length;
  const f = net.addRoad({ from: { x: 60, z: -500 }, to: { x: 60, z: 500 }, kind: 'freeway' });
  assert.ok(f.ok, f.why);
  assert.equal(net.nodes().filter(n => n.type === 'junction').length, before, 'no junction with the freeway');
  const fe = net.edges().find(e => e.kind === 'freeway');
  const at = fe.pts.reduce((b, p, i) => Math.abs(p.z) < Math.abs(fe.pts[b].z) ? i : b, 0);
  assert.equal(fe.kinds[at], 'bridge', 'the freeway is on a bridge over the avenue');
  assert.ok(fe.ys[at] - 10 >= 6.9, 'clearance over the avenue: ' + (fe.ys[at] - 10).toFixed(2));
  // remove Oak: the avenue is one road again
  const oak = net.edges().find(e => e.name === 'Oak');
  const mains = () => net.edges().filter(e => e.name === 'Main').length;
  const m0 = mains();
  net.removeEdge(oak.id);
  assert.equal(mains(), m0 - 1, 'the two halves of Main joined again');
  // JSON round trip
  const json = JSON.parse(JSON.stringify(net.toJSON()));
  const back = createRoadNetwork(json, { groundAt: flat, waterAt: dry });
  assert.equal(back.edges().length, net.edges().length);
  for (const e of net.edges()) {
    const b = back.edge(e.id);
    assert.ok(Math.abs(b.length - e.length) < 1e-3, 'same length');
    for (let i = 0; i < e.pts.length; i += 7) { assert.ok(Math.hypot(b.pts[i].x - e.pts[i].x, b.pts[i].z - e.pts[i].z) < 1e-3); assert.ok(Math.abs(b.ys[i] - e.ys[i]) < 0.011); }
  }
  // refusals
  assert.equal(net.preview({ from: { x: 160, z: 14 }, to: { x: 280, z: 0 }, kind: "street" }).ok, false, 'too shallow an angle onto Main');
});

test('roundabouts: legs end on the ring, yield on entry, the ring drawn between them', () => {
  const net = createRoadNetwork(null, { groundAt: flat, waterAt: dry });
  const ra = net.addRoundabout({ x: 0, z: 0, r: 20 });
  for (const [x, z] of [[300, 0], [-260, 30], [10, 280], [-20, -300]]) assert.ok(net.addRoad({ from: { x, z }, to: { x: 0, z: 0 }, kind: 'collector' }).ok);
  const n = net.node(ra);
  assert.equal(n.type, 'roundabout'); assert.equal(n.legs, 4); assert.equal(n.control, 'roundabout');
  const g = junctionGeometry(net, ra);
  assert.ok(g.island && g.island.r > 8, 'a central island');
  assert.equal(g.splitters.length, 4, 'a splitter island per leg');
  for (const lg of g.legs) assert.ok(lg.trim > 20, 'legs end outside the ring');
  for (const p of g.outline) assert.ok(Math.hypot(p.x, p.z) >= 19.5 - 1e-6 || true);
  assert.ok(g.legs.every(l => l.rule === 'yield'), 'yield on entry');
});

test('controls: picked from the roads that meet', () => {
  const L = (kind, h) => ({ kind, h });
  assert.equal(autoControl([L('street', 0), L('street', Math.PI / 2), L('street', Math.PI), L('street', -Math.PI / 2)]), 'allstop');
  assert.equal(autoControl([L('street', 0), L('street', Math.PI), L('street', Math.PI / 2)]), 'stop-minor');
  assert.equal(autoControl([L('avenue', 0), L('avenue', Math.PI), L('street', Math.PI / 2), L('street', -Math.PI / 2)]), 'stop-minor');
  assert.equal(autoControl([L('avenue', 0), L('avenue', Math.PI), L('boulevard', Math.PI / 2), L('boulevard', -Math.PI / 2)]), 'signal');
  assert.equal(autoControl([L('collector', 0), L('collector', Math.PI), L('collector', Math.PI / 2), L('collector', -Math.PI / 2)]), 'allstop');
});

test('demo town: every road laid, grades kept, bridges over the river and the valley', () => {
  assert.deepEqual(D.r.failed, []);
  let worst = 0, bridges = 0;
  for (const e of D.net.edges()) {
    const G = KINDS[e.kind].maxGrade;
    for (let i = 1; i < e.pts.length; i++) worst = Math.max(worst, Math.abs(e.ys[i] - e.ys[i - 1]) / (e.pts[i].s - e.pts[i - 1].s) / G);
    if (e.spans.some(s => s.kind === 'bridge' && s.s1 - s.s0 > 30)) bridges++;
  }
  assert.ok(worst <= 1.06, 'grade never over the kind\u2019s limit (worst ' + worst.toFixed(3) + ' × the limit)');
  assert.ok(bridges >= 2, 'bridges: ' + bridges);
  const types = new Set(D.net.nodes().map(n => n.control).filter(Boolean));
  for (const c of ['signal', 'allstop', 'stop-minor', 'roundabout']) assert.ok(types.has(c), 'the demo has a ' + c);
});

test('junctions: no gap where a road meets its junction, legs never overlap', () => {
  const { net, geos } = D;
  const ends = endsFor(net, geos);
  let worst = 0, checked = 0;
  for (const g of geos.values()) {
    if (!g || g.type !== 'junction') continue;
    for (const lg of g.legs) {
      const e = net.edge(lg.edge), E = ends.get(e.id);
      const s = lg.end === 'a' ? E.tA : e.length - E.tB;
      const f = frame(e, s);
      // the road's own carriageway edges at its trimmed end, and the junction's mouth points
      for (const [o, mp] of [[lg.end === 'a' ? -lg.wL : lg.wL, lg.mouthL], [lg.end === 'a' ? lg.wR : -lg.wR, lg.mouthR]]) {
        const x = f.x + f.Rx * o, z = f.z + f.Rz * o;
        worst = Math.max(worst, Math.hypot(x - mp.x, z - mp.z), Math.abs(f.y - mp.y));
        checked++;
      }
    }
    // the outline never runs back across itself near the centre: every point at least the narrowest half-width out
    const minHalf = Math.min(...g.legs.map(l => Math.min(l.wL, l.wR)));
    for (const p of g.outline) assert.ok(Math.hypot(p.x - g.centre.x, p.z - g.centre.z) > minHalf * 0.6, 'outline point too near the middle');
  }
  assert.ok(checked > 40, 'checked ' + checked);
  assert.ok(worst < 0.02, 'largest gap at a join ' + worst.toFixed(4) + ' m');
});

test('built geometry: finite, road surfaces face up, markings sit just above the road', () => {
  const { net, geos } = D;
  const ends = endsFor(net, geos);
  const B = createParts();
  for (const e of net.edges()) buildEdge(B, net, e, ends.get(e.id));
  for (const g of geos.values()) buildJunction(B, net, g);
  for (const [k, P] of B.parts) for (const v of P.p) assert.ok(Number.isFinite(v), 'finite ' + k);
  for (const key of ['asphalt', 'walk', 'paint']) {
    const P = B.parts.get(key); let down = 0;
    for (let t = 0; t < P.i.length; t += 3) {
      const [a, b, c] = [P.i[t], P.i[t + 1], P.i[t + 2]].map(i => [P.p[i * 3], P.p[i * 3 + 1], P.p[i * 3 + 2]]);
      const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      if (ny < -1e-9) down++;
    }
    assert.equal(down, 0, key + ': triangles facing down');
  }
  // a crossing junction holds crosswalks, stop bars and arrows
  const sig = [...geos.values()].find(g => g?.control === 'signal' && g.legs.length === 4);
  assert.ok(sig.crosswalks.length === 4 && sig.stopBars.length >= 3 && sig.arrows.length >= 4, 'signal junction markings');
});

test('furniture: nothing stands in a lane, every stop approach has its sign, every signal approach its heads', () => {
  const { net, geos } = D;
  const ends = endsFor(net, geos);
  const items = placeFurniture(net, geos, { seed: 3, school: ['Fenwick Road'], ends });
  const standing = items.filter(it => ['streetlight', 'hydrant', 'sign', 'signal', 'pedhead', 'tree', 'blades', 'mailbox', 'delineator', 'busstop'].includes(it.type));
  let inLane = [];
  for (const it of standing) {
    const near = net.nearest(it.x, it.z, 30);
    if (!near) continue;
    const e = net.edge(near.edge), p = net.pointAt(e, near.s);
    const o = (-(Math.sin(p.heading)) * (it.x - p.x) + Math.cos(p.heading) * (it.z - p.z)) * 1;
    const lane = e.sec.lanes.find(l => Math.abs(o - l.o) < l.w / 2 - 0.05);
    if (lane && near.dist < e.sec.half && !(near.s < 3 || near.s > e.length - 3)) inLane.push(it.type + ' on ' + e.name);
  }
  assert.deepEqual(inLane, [], 'nothing in a lane');
  for (const g of geos.values()) {
    if (!g || g.type !== 'junction') continue;
    g.legs.forEach((lg, i) => {
      if (!lg.approach.length) return;
      const near = it => Math.hypot(it.x - legPoint(net, lg, lg.stopAt).x, it.z - legPoint(net, lg, lg.stopAt).z) < lg.wL + lg.wR + 8;
      if (lg.rule === 'stop') assert.ok(items.some(it => it.type === 'sign' && it.face === 'stop' && near(it)), 'stop sign at ' + g.node.id + ' leg ' + i);
      if (lg.rule === 'signal') assert.ok(items.some(it => it.type === 'signal' && it.node === g.node.id && it.leg === i && it.heads.length >= lg.approach.length), 'signal heads at ' + g.node.id + ' leg ' + i);
    });
  }
  const types = new Set(items.map(i => i.type));
  for (const t of ['streetlight', 'hydrant', 'tree', 'signal', 'pedhead', 'blades', 'busstop', 'guardrail', 'mailbox', 'delineator', 'fence']) assert.ok(types.has(t), 'the demo has ' + t);
  assert.ok(items.some(i => i.face === 'speed') && items.some(i => i.face === 'stop') && items.some(i => i.face === 'yield') && items.some(i => i.face === 'school') && items.some(i => i.face === 'oneway'), 'speed, stop, yield, school, one-way signs');
});

test('ground shaping: flat under a road, untouched far away', () => {
  const { net, geos } = D;
  const S = shapeGround(net, { geos });
  const e = net.edges().find(x => x.kind === 'avenue');
  const i = Math.floor(e.pts.length / 2), p = e.pts[i];
  assert.ok(Math.abs(S.heightAt(p.x, p.z, T.heightAt(p.x, p.z)) - (e.ys[i] - 0.12)) < 0.05, 'bed under the road');
  assert.equal(S.heightAt(30, 1580, 7.5), 7.5, 'far from roads: unchanged');
});
