// Road Kit — the traffic simulation in a Web Worker. The page sends the network (its JSON) and asks for steps; the
// worker answers with vehicle poses, the signal lights, walk signals, pedestrians and (now and then) the overlay.
//   messages in:  { type: 'init', net, seed } · { type: 'step', dt, overlay? } · { type: 'stats' }
//   messages out: { type: 'ready', target } · { type: 'frame', poses (Float32Array), count, signals, peds, stats?, overlay? }
import { createRoadNetwork } from './network.js';
import { junctionGeometry } from './junction.js';
import { buildLaneGraph } from './lanes.js';
import { createTraffic } from './traffic.js';

let sim = null, net = null, buf = null, sigNodes = [];
self.onmessage = e => {
  const m = e.data;
  if (m.type === 'init') {
    net = createRoadNetwork(m.net, { groundAt: () => 0 });
    const geos = new Map(net.nodes().map(n => [n.id, junctionGeometry(net, n.id)]));
    const G = buildLaneGraph(net, geos);
    sim = createTraffic(net, G, { seed: m.seed || 7, target: m.target ?? null, railStops: m.railStops || null });
    sigNodes = [...sim.ctl.keys()].map(id => ({ id, legs: net.legs(id).length }));
    self.postMessage({ type: 'ready', target: sim.TARGET, links: G.links.length });
    return;
  }
  if (!sim) return;
  if (m.type === 'step') {
    if (m.rail) sim.setRail(m.rail);
    sim.step(Math.min(0.25, m.dt));
    const p = sim.poses(buf); buf = null;
    // signals: per signalled node, per leg: through light, left light, walk
    const signals = {};
    for (const s of sigNodes) { const row = []; for (let i = 0; i < s.legs; i++) row.push(sim.signal(s.id, i, false), sim.signal(s.id, i, true), sim.walk(s.id, i)); signals[s.id] = row; }
    const out = { type: 'frame', poses: p.data, count: p.count, signals, peds: sim.peds() };
    if (m.overlay) out.overlay = sim.overlay();
    if (m.stats) out.stats = sim.stats();
    self.postMessage(out, [p.data.buffer]);
  }
  if (m.type === 'give') buf = m.buf;
};
self.postMessage({ type: 'boot' });
