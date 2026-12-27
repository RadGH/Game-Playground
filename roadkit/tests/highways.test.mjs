// Road Kit R2 — grade separation and highways: every interchange kind builds, nothing crosses at grade that shouldn't,
// clearances under every crossing, a real four-level stack, auxiliary lanes that line up with their ramps, bridge kinds
// by span, highway signs, the town freeway's tunnel and bridges.
//   node --test "roadkit/tests/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoadNetwork } from '../js/network.js';
import { buildInterchange, INTERCHANGES } from '../js/interchange.js';
import { makeGentleTerrain, makeDemoTerrain } from '../js/demo-terrain.js';
import { buildDemo, GALLERY } from '../js/demo.js';
import { segCross } from '../js/curve.js';
import { junctionGeometry } from '../js/junction.js';
import { createParts, buildEdge, buildJunction, endsFor, frame } from '../js/build.js';
import { bridgePlan } from '../js/structures.js';
import { placeFurniture } from '../js/furniture.js';
import { KINDS } from '../js/kinds.js';

const G = makeGentleTerrain();
const gallery = createRoadNetwork(null, { groundAt: G.heightAt, waterAt: G.waterAt });
const built = buildDemo(gallery, G, { roads: GALLERY.roads });

/** Every place two road centre lines cross without sharing a node: their height difference there. */
function crossings(net) {
  const out = [], E = net.edges();
  for (let a = 0; a < E.length; a++) for (let b = a + 1; b < E.length; b++) {
    const e = E[a], f = E[b];
    if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) continue;
    if (e.box[2] < f.box[0] || f.box[2] < e.box[0] || e.box[3] < f.box[1] || f.box[3] < e.box[1]) continue;
    for (let i = 0; i + 1 < e.pts.length; i++) for (let j = 0; j + 1 < f.pts.length; j++) {
      const c = segCross(e.pts[i], e.pts[i + 1], f.pts[j], f.pts[j + 1]);
      if (!c) continue;
      const ye = e.ys[i] + (e.ys[i + 1] - e.ys[i]) * c.t, yf = f.ys[j] + (f.ys[j + 1] - f.ys[j]) * c.u;
      out.push({ e: e.id, f: f.id, ke: e.kind, kf: f.kind, dy: Math.abs(ye - yf), x: c.x, z: c.z });
    }
  }
  return out;
}

test('every interchange kind builds in the gallery, through the same calls a player uses', () => {
  assert.deepEqual(built.failed, [], JSON.stringify(built.failed));
  const ramps = gallery.edges().filter(e => e.kind === 'ramp');
  assert.ok(ramps.length >= 40, 'ramps: ' + ramps.length);
  assert.ok(ramps.every(e => e.sec.oneway), 'ramps are one-way');
  for (const t of INTERCHANGES) assert.ok(GALLERY.roads.some(r => r.interchange === t), t + ' in the gallery');
});

test('no level crossing with a freeway; 5 m under every bridge where two roads cross', () => {
  for (const n of gallery.nodes()) {
    if (n.type !== 'junction') continue;
    const kinds = gallery.legs(n.id).map(l => l.kind);
    assert.ok(!kinds.includes('freeway'), 'a level junction on a freeway at ' + n.id);
  }
  const cs = crossings(gallery);
  assert.ok(cs.length >= 30, 'crossings found: ' + cs.length);
  const tight = cs.filter(c => c.dy < 6.2);
  assert.deepEqual(tight.map(c => `${c.ke}/${c.kf} ${c.dy.toFixed(2)} m at ${Math.round(c.x)},${Math.round(c.z)}`), [], 'every crossing has 5 m of clearance under a 1.2 m deck');
});

test('ramps and flyovers keep to their grade', () => {
  let worst = 0, where = null;
  for (const e of gallery.edges()) {
    const Gr = KINDS[e.kind].maxGrade;
    for (let i = 1; i < e.pts.length; i++) {
      const ds = e.pts[i].s - e.pts[i - 1].s; if (ds < 0.5) continue;
      const g = Math.abs(e.ys[i] - e.ys[i - 1]) / ds / Gr;
      if (g > worst) { worst = g; where = e.name; }
    }
  }
  assert.ok(worst <= 1.06, `worst ${worst.toFixed(3)} × the limit on ${where}`);
});

test('the stack has four levels; the cloverleaf has its loops and collector roads; the trumpet its loop', () => {
  const [sx, sz] = GALLERY.spots.stack;
  let top = 0;
  for (const e of gallery.edges()) if (e.name === 'Flyover') e.pts.forEach((p, i) => { if (Math.hypot(p.x - sx, p.z - sz) < 120) top = Math.max(top, e.ys[i] - G.heightAt(p.x, p.z)); });
  assert.ok(top >= 27, 'highest flyover ' + top.toFixed(1) + ' m above the ground at the centre');
  const loops = gallery.edges().filter(e => e.name === 'Loop ramp');
  assert.ok(loops.length >= 6, 'loop ramp roads: ' + loops.length);
  assert.ok(gallery.edges().filter(e => e.name === 'Collector road').length >= 4, 'collector-distributor roads');
  // a loop really turns: 270° for the cloverleaf's
  const [cx, cz] = GALLERY.spots.cloverleaf;
  const turn = e => { let t = 0; for (let i = 1; i < e.pts.length; i++) { let d = e.pts[i].heading - e.pts[i - 1].heading; d = Math.atan2(Math.sin(d), Math.cos(d)); t += d; } return t; };
  const near = loops.filter(e => Math.hypot(e.pts[0].x - cx, e.pts[0].z - cz) < 700);
  // a loop is laid as two roads; their turns add up
  const byPair = near.reduce((a, e) => a + Math.abs(turn(e)), 0);
  assert.ok(byPair / Math.PI * 180 > 4 * 200, 'cloverleaf loops turn ' + Math.round(byPair / Math.PI * 180) + '° in all');
});

test('auxiliary lanes: the ramp lane starts (or ends) exactly on an added lane; the added lane tapers away', () => {
  let checked = 0;
  for (const n of gallery.nodes()) {
    if (n.type !== 'flow') continue;
    const legs = gallery.legs(n.id);
    const ramp = legs.find(l => l.kind === 'ramp' && Math.abs(l.off) > 0.1);
    if (!ramp) continue;
    const re = gallery.edge(ramp.edge), pt = ramp.end === 'a' ? re.pts[0] : re.pts[re.pts.length - 1];
    // the ramp lane's centre (one-lane ramp: its middle) against the lanes of the road it leaves
    const others = legs.filter(l => l !== ramp);
    let best = Infinity;
    for (const o of others) {
      const e = gallery.edge(o.edge), q = o.end === 'a' ? e.pts[0] : e.pts[e.pts.length - 1];
      for (const l of e.sec.lanes) { const x = q.x - Math.sin(q.heading) * l.o, z = q.z + Math.cos(q.heading) * l.o; best = Math.min(best, Math.hypot(x - pt.x, z - pt.z)); }
    }
    const laneO = re.sec.lanes[0].o;
    assert.ok(best < 0.25 + Math.abs(laneO), 'ramp lane on an added lane at ' + n.id + ': ' + best.toFixed(2));
    checked++;
  }
  assert.ok(checked >= 20, 'flow nodes checked: ' + checked);
  assert.ok(gallery.nodes().filter(n => n.type === 'taper').length >= 10, 'tapers where added lanes end');
});

test('bridge kinds by span: girders, a truss over water, a concrete arch over a deep valley, a suspension bridge for a long crossing, box girders between', () => {
  const mk = (len, { water = false, depth = 8 } = {}) => {
    const net = createRoadNetwork(null, { groundAt: (x) => (x > 50 && x < 50 + len ? 40 - depth : 40), waterAt: (x) => water && x > 60 && x < 40 + len ? 33 : false });
    net.addRoad({ from: { x: 0, z: 0 }, to: { x: 100 + len, z: 0 }, kind: 'rural' });
    const e = net.edges()[0];
    return bridgePlan(e, { s0: 50, s1: 50 + len }, net);
  };
  assert.equal(mk(50).type, 'girder');
  assert.equal(mk(150, { water: true }).type, 'truss');
  assert.equal(mk(200, { depth: 40 }).type, 'arch');
  assert.equal(mk(420, { water: true }).type, 'suspension');
  assert.equal(mk(150, { depth: 10 }).type, 'box');
  assert.ok(mk(150, { depth: 10 }).piers.length >= 2, 'piers under a box girder');
});

test('highway signs: a gantry before every exit (never in a tunnel), gore signs, shields after entrances, mile markers; tunnels and portals drawn', () => {
  const T = makeDemoTerrain();
  const net = createRoadNetwork(null, { groundAt: T.heightAt, waterAt: T.waterAt });
  assert.deepEqual(buildDemo(net, T).failed, []);
  const geos = new Map(net.nodes().map(n => [n.id, junctionGeometry(net, n.id)]));
  const ends = endsFor(net, geos);
  const items = placeFurniture(net, geos, { ends });
  const exits = net.nodes().filter(n => n.type === 'flow' && net.legs(n.id).some(l => l.kind === 'ramp' && l.end === 'a'));
  const gantries = items.filter(i => i.type === 'gantry');
  assert.ok(exits.length >= 2 && gantries.length >= exits.length, `gantries ${gantries.length} for ${exits.length} exits`);
  for (const g of gantries) { const n = net.nearest(g.x, g.z, 30, e => e.kind === 'freeway'); assert.notEqual(net.pointAt(n.edge, n.s).span, 'tunnel', 'gantry in a tunnel'); }
  assert.ok(gantries.every(g => g.signs.some(s => s.key.startsWith('guide:'))), 'guide signs on every gantry');
  assert.ok(items.filter(i => i.face === 'exitgore').length >= 2 && items.some(i => i.face === 'shield') && items.some(i => i.face === 'mile'), 'gore signs, shields, mile markers');
  // the freeway goes through the ridge: the tunnel tube and its portals are built
  const B = createParts();
  for (const e of net.edges()) buildEdge(B, net, e, ends.get(e.id));
  for (const g of geos.values()) buildJunction(B, net, g);
  assert.ok(B.parts.get('tunnel')?.i.length > 1000, 'tunnel tube');
  assert.ok(B.parts.get('lamp')?.i.length > 0, 'tunnel lights');
  assert.ok(B.parts.get('steel')?.i.length > 0 && B.parts.get('deck')?.i.length > 0, 'bridge steel and concrete');
  assert.ok(net.edges().some(e => e.kind === 'freeway' && e.spans.some(s => s.kind === 'tunnel' && s.s1 - s.s0 > 100)), 'a freeway tunnel');
  assert.ok(net.edges().some(e => e.spans.some(s => s.kind === 'bridge' && s.s1 - s.s0 > 100)), 'a long bridge');
  void frame;
});
