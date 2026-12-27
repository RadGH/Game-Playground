// Eugene Drive — Road Kit traffic round the player, in a worker: the roads of the squares near you (map ways with their
// heights) become one network (Road Kit importWays: the same junctions the squares draw), its lane graph and Road Kit's
// traffic (IDM car following, MOBIL lane changes, signals with protected lefts, stop signs, right on red). Cars come
// in and leave at the edges of the area.
//   in:  { type: 'init', ways, signals, stops, allStops, seed, target } · { type: 'step', dt } · { type: 'give', buf }
//   out: { type: 'ready', nodes: [{ id, x, z, legs: [heading…] }], vehicles } · { type: 'frame', poses, count, signals }
import { createRoadNetwork } from '../../../../roadkit/js/network.js';
import { importWays, controlsFromMap } from '../../../../roadkit/js/osm.js';
import { junctionGeometry } from '../../../../roadkit/js/junction.js';
import { buildLaneGraph } from '../../../../roadkit/js/lanes.js';
import { createTraffic } from '../../../../roadkit/js/traffic.js';

let sim = null, net = null, buf = null, sigNodes = [];
self.onmessage = e => {
  const m = e.data;
  if (m.type === 'init') {
    try {
      net = createRoadNetwork(null, { groundAt: () => 0 });
      importWays(net, m.ways);
      controlsFromMap(net, { signals: m.signals, stops: m.stops, allStops: m.allStops });
      const geos = new Map(net.nodes().map(n => [n.id, junctionGeometry(net, n.id)]));
      const G = buildLaneGraph(net, geos);
      sim = createTraffic(net, G, { seed: m.seed || 7, target: m.target ?? null, peds: false });
      // cars come in at the area's edges: a minute and a half run ahead fills the streets before the first frame
      for (let k = 0; k < 360; k++) sim.step(0.25);
      sigNodes = [...sim.ctl.keys()].map(id => ({ id, n: net.node(id), legs: net.legs(id) }));
      self.postMessage({ type: 'ready', nodes: sigNodes.map(s => ({ id: s.id, x: s.n.x, z: s.n.z, legs: s.legs.map(l => l.h) })), vehicles: sim.TARGET, links: G.links.length });
    } catch (err) { self.postMessage({ type: 'error', message: String(err?.stack || err) }); }
    return;
  }
  if (!sim) return;
  if (m.type === 'step') {
    sim.step(Math.min(0.25, m.dt));
    const p = sim.poses(buf); buf = null;
    const signals = {};
    for (const s of sigNodes) { const row = []; for (let i = 0; i < s.legs.length; i++) row.push(sim.signal(s.id, i, false), sim.signal(s.id, i, true), sim.walk(s.id, i)); signals[s.id] = row; }
    self.postMessage({ type: 'frame', poses: p.data, count: p.count, signals }, [p.data.buffer]);
  }
  if (m.type === 'give') buf = m.buf;
};
