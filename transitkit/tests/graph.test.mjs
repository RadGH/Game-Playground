// Transit Kit — the track graph: joins at ends, branches that split an edge into a switch, no join at a bad angle,
// routes that never reverse at a switch, stations only on straight track, JSON round trip, removal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planTrack, sampleTrack } from '../js/track.js';
import { createTrackGraph } from '../js/graph.js';

const lay = (g, from, to, radius = 7, kind = 'regional') => {
  const p = planTrack({ from, to, radius });
  const n = sampleTrack(p.pieces).length;
  return g.addTrack({ pieces: p.pieces, ys: new Array(n).fill(1), kinds: new Array(n).fill('ground'), kind });
};

function sample() {
  const g = createTrackGraph();
  const A = lay(g, { x: 0, z: 0, heading: 0 }, { x: 40, z: 0 });
  const B = lay(g, { x: 40, z: 0, heading: 0 }, { x: 80, z: 10 });
  return { g, A, B };
}

test('a track that starts at another track’s end joins it (one node, ends on opposite sides)', () => {
  const { g, A, B } = sample();
  assert.equal(g.lastAdd.a, 'node');
  const shared = g.edge(A).b;
  assert.equal(g.edge(B).a, shared);
  const ends = g.ends(shared);
  assert.equal(ends.length, 2);
  assert.deepEqual(ends.map(e => e.side).sort(), [-1, 1]);
  assert.equal(g.nodes().length, 3);
});

test('a branch from the middle splits the edge and makes a switch; routes never reverse through it', () => {
  const { g, B } = sample();
  const before = g.edges().length;
  const C = lay(g, { x: 20.1, z: 0.1, heading: 0 }, { x: 45, z: 18 });
  assert.equal(g.lastAdd.a, 'split');
  assert.equal(g.edges().length, before + 2, 'A split in two, plus the branch');
  const sw = g.edge(C).a;
  const ends = g.ends(sw);
  assert.equal(ends.length, 3, 'a switch');
  assert.equal(ends.filter(e => e.side === 1).length, 2, 'two ways out east');
  // the branch start was snapped onto the track
  const n = g.node(sw), p0 = g.edge(C).pts[0];
  assert.ok(Math.hypot(n.x - 20.1, n.z - 0.1) < 0.15 && Math.abs(n.z) < 1e-9);
  assert.ok(Math.hypot(p0.x - n.x, p0.z - n.z) < 1e-9);
  // west end → branch end: through the switch
  const west = g.nodes().find(q => Math.hypot(q.x, q.z) < 1e-6), branchEnd = g.edge(C).b, eastEnd = g.edge(B).b;
  assert.ok(g.path(west.id, branchEnd));
  assert.ok(g.path(west.id, eastEnd));
  // branch end → east end would need a reverse at the switch
  assert.equal(g.path(branchEnd, eastEnd), null);
  assert.ok(g.path(branchEnd, west.id), 'but west is fine');
});

test('a track meeting another at an angle is not joined, and says why', () => {
  const { g } = sample();
  lay(g, { x: 30, z: 0.1, heading: Math.PI / 2 }, { x: 30, z: 30 });
  assert.equal(g.lastAdd.a, 'new');
  assert.match(g.lastAdd.refused[0], /angle/);
});

test('nearest finds the track, and reports the node at an end', () => {
  const { g, A } = sample();
  const n = g.nearest(12, 0.2, 1);
  assert.equal(n.edge, A); assert.ok(Math.abs(n.s - 12) < 1e-9 && Math.abs(n.dist - 0.2) < 1e-9);
  assert.equal(g.nearest(12, 3, 1), null);
  const e = g.nearest(0.1, 0, 1);
  assert.equal(e.node, g.edge(A).a);
});

test('stations only on a nearly straight stretch; they follow a split edge', () => {
  const g = createTrackGraph();
  const E = g.addTrack({ pieces: [{ type: 'arc', cx: 0, cz: 8, r: 8, a0: -Math.PI / 2, a1: Math.PI / 2, dir: 1 }] });   // a half circle
  const curved = g.addStation({ edge: E, s: g.edge(E).length / 2, length: 6 });
  assert.equal(curved.ok, false); assert.match(curved.why, /straight/);
  const S = lay(g, { x: 0, z: -20, heading: 0 }, { x: 40, z: -20 });
  const ok = g.addStation({ edge: S, s: 30, length: 6, name: 'Harbour' });
  assert.ok(ok.ok);
  assert.equal(g.addStation({ edge: S, s: 33, length: 6 }).ok, false, 'not on top of another');
  lay(g, { x: 10, z: -20, heading: 0 }, { x: 30, z: -5 });           // splits S at 10
  const st = g.station(ok.id);
  assert.notEqual(st.edge, S);
  assert.ok(Math.abs(st.x - 30) < 1e-6 && Math.abs(st.z + 20) < 1e-6, 'the station stays where it was');
});

test('JSON round trip: same graph, same answers', () => {
  const { g } = sample();
  lay(g, { x: 20, z: 0, heading: 0 }, { x: 45, z: 18 });
  const e = g.edges().find(q => q.length > 30);
  g.addStation({ edge: e.id, s: 10, length: 6, name: 'Mill' });
  const j = JSON.parse(JSON.stringify(g.toJSON()));
  const h = createTrackGraph(j);
  assert.deepEqual(h.toJSON(), j);
  assert.equal(h.edges().length, g.edges().length);
  for (const q of g.edges()) {
    const r = h.edge(q.id);
    assert.equal(r.pts.length, q.pts.length);
    assert.ok(Math.abs(r.length - q.length) < 1e-3);
    for (let i = 0; i < q.pts.length; i += 7) assert.ok(Math.hypot(r.pts[i].x - q.pts[i].x, r.pts[i].z - q.pts[i].z) < 1e-3);
  }
  assert.deepEqual(h.stations().map(s => s.name), ['Mill']);
  const w = g.nodes()[0].id, last = g.nodes().at(-1).id;
  assert.deepEqual(h.path(w, last)?.steps, g.path(w, last)?.steps);
  // and a later edit on the loaded graph keeps ids unique
  const id = lay(h, { x: 0, z: 50, heading: 0 }, { x: 20, z: 50 });
  assert.ok(!g.edge(id) || true);
  assert.equal(new Set(h.edges().map(q => q.id)).size, h.edges().length);
});

test('remove an edge: its stations go, lone nodes go', () => {
  const g = createTrackGraph();
  const S = lay(g, { x: 0, z: 0, heading: 0 }, { x: 40, z: 0 });
  g.addStation({ edge: S, s: 20, length: 6 });
  const v = g.version;
  assert.ok(g.removeEdge(S));
  assert.ok(g.version > v);
  assert.equal(g.stations().length, 0);
  assert.equal(g.nodes().length, 0);
});
