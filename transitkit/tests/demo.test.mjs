// Transit Kit — the review page's starting network builds cleanly: every track tangent everywhere (including the
// branch snapped onto the main line), every station and line accepted, the switch made, a JSON round trip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTrackGraph } from '../js/graph.js';
import { sampleKink } from '../js/track.js';
import { createRunner } from '../js/runner.js';
import { makeDemoTerrain } from '../js/demo-terrain.js';
import { buildDemo } from '../js/demo-layout.js';

test('the demo network: no complaints, no kinks, a switch, seven lines that run', () => {
  const T = makeDemoTerrain({ seed: 3 });
  const g = createTrackGraph();
  const { lines, log } = buildDemo(g, T);
  assert.deepEqual(log, []);
  assert.equal(lines.length, 7);
  for (const e of g.edges()) assert.ok(sampleKink(e.pts) < 0.5 * Math.PI / 180, `${e.id} (${e.kind}) has a kink`);
  assert.ok(g.nodes().some(n => g.ends(n.id).length === 3), 'the branch made a switch');
  assert.ok(lines.some(l => l.loop), 'the tram runs a loop');
  const kinds = new Set(g.edges().map(e => e.kind));
  for (const k of ['tram', 'metro', 'regional', 'highspeed', 'maglev', 'hyperloop']) assert.ok(kinds.has(k), k);
  const run = createRunner(g, lines);
  for (let i = 0; i < 200; i++) run.step(1);
  assert.ok(run.trains().some(t => t.state === 'dwell') && run.trains().some(t => t.kmh > 30));
  const j = JSON.parse(JSON.stringify(g.toJSON()));
  assert.deepEqual(createTrackGraph(j).toJSON(), j);
});
