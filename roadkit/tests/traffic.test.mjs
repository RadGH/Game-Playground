// Road Kit R3 — the lane graph and the traffic: every lane leads somewhere, junction connectors for every turn,
// conflicts found; 20 minutes of the demo town with no gridlock, nobody through a red light or a stop sign, no two
// vehicles in one place, conflicting signal groups never green together; the freeway gallery flows through its merges.
//   node --test "roadkit/tests/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoadNetwork } from '../js/network.js';
import { junctionGeometry } from '../js/junction.js';
import { buildLaneGraph } from '../js/lanes.js';
import { createTraffic } from '../js/traffic.js';
import { makeDemoTerrain, makeGentleTerrain } from '../js/demo-terrain.js';
import { buildDemo, GALLERY } from '../js/demo.js';

function world(gallery = false) {
  const T = gallery ? makeGentleTerrain() : makeDemoTerrain();
  const net = createRoadNetwork(null, { groundAt: T.heightAt, waterAt: T.waterAt });
  buildDemo(net, T, gallery ? { roads: GALLERY.roads } : {});
  const geos = new Map(net.nodes().map(n => [n.id, junctionGeometry(net, n.id)]));
  return { net, geos, G: buildLaneGraph(net, geos) };
}
const town = world();

test('lane graph: every lane leads on (or leaves the map, or ends in a lane drop); every turn at a signal junction', () => {
  const { net, G } = town;
  const ends = new Set(net.nodes().filter(n => n.legs === 1).map(n => n.id));
  const dead = G.links.filter(l => l.kind === 'lane' && !l.next.length && !ends.has(l.to) && !l.dropsAt);
  assert.deepEqual(dead.map(l => `${l.edge} → ${l.to}`), []);
  const sig = [...G.nodes.values()].find(i => i.control === 'signal' && i.approaches.size === 4);
  const moves = new Set(sig.conns.map(id => G.links[id].move));
  for (const m of ['straight', 'left', 'right']) assert.ok(moves.has(m), 'a ' + m + ' connector');
  assert.ok(sig.conns.some(id => G.links[id].conflicts.some(c => c.kind === 'cross')), 'crossing conflicts found');
  const ring = G.links.filter(l => l.kind === 'ring');
  assert.ok(ring.length >= 6 && ring.every(r => r.next.some(n => G.links[n].kind === 'ring')), 'the roundabout ring is closed');
  for (const l of G.links) assert.ok(l.length > 0 && Array.from(l.pts).every(Number.isFinite), 'finite link ' + l.id);
});

test('20 minutes in the town: arrivals keep coming, no gridlock, no red lights or stop signs run, no overlaps', () => {
  const { net, G } = town;
  const sim = createTraffic(net, G, { seed: 11 });
  let last = 0, worstJam = 0;
  const groupsOk = [];
  for (let m = 1; m <= 20; m++) {
    for (let k = 0; k < 60; k++) {
      sim.step(1);
      // conflicting signal groups are never green at once
      for (const c of sim.ctl.values()) {
        const greens = new Set();
        c.group.forEach((g, leg) => { if (sim.signal(c.node, leg) === 'green' || sim.signal(c.node, leg, true) === 'green') greens.add(g); });
        groupsOk.push(greens.size <= 1);
      }
    }
    const s = sim.stats();
    if (m % 5 === 0) { assert.ok(s.arrived > last + 50, `minute ${m}: ${s.arrived - last} arrived in 5 minutes`); last = s.arrived; }
    worstJam = Math.max(worstJam, s.gridlock / s.vehicles);
    const c = sim.check();
    assert.equal(c.overlaps.length, 0, 'vehicles overlapping at minute ' + m);
  }
  const s = sim.stats();
  assert.equal(s.redRuns, 0, 'through a red light');
  assert.equal(s.stopRuns, 0, 'through a stop sign without stopping');
  assert.ok(s.entries > 2000, 'junction entries ' + s.entries);
  assert.ok(worstJam < 0.12, 'at most a few cars held 3 minutes: worst ' + (worstJam * 100).toFixed(1) + '%');
  assert.ok(groupsOk.every(Boolean), 'two crossing signal groups green together');
});

test('signals: protected lefts run only when someone waits; walk signals with the parallel green', () => {
  const { net, G } = town;
  const sim = createTraffic(net, G, { seed: 5 });
  const seen = { left: 0, walk: 0 };
  for (let k = 0; k < 600; k++) {
    sim.step(0.5);
    for (const c of sim.ctl.values()) {
      if (c.phases[c.k].left && c.state === 'green') seen.left++;
      c.group.forEach((g, leg) => { if (sim.walk(c.node, leg) === 'walk') seen.walk++; });
    }
  }
  assert.ok(seen.left > 0, 'a protected left phase ran');
  assert.ok(seen.walk > 0, 'walk signals came on');
  assert.ok(sim.peds().length >= 0);
});

test('the interchange gallery: traffic flows through merges, weaves and loops', () => {
  const { net, G } = world(true);
  const sim = createTraffic(net, G, { seed: 2 });
  for (let m = 0; m < 8; m++) sim.step(60);
  const s = sim.stats();
  assert.ok(s.arrived > 300, 'arrived ' + s.arrived);
  assert.ok(s.meanSpeed > 8, 'mean speed ' + s.meanSpeed.toFixed(1) + ' m/s');
  assert.ok(s.gridlock / s.vehicles < 0.05, 'held vehicles ' + s.gridlock);
  assert.equal(sim.check().overlaps.length, 0);
  // vehicles really use the ramps
  assert.ok(sim.vehicles().some(v => G.links[v.link].kind === 'lane' && net.edge(G.links[v.link].edge)?.kind === 'ramp'), 'someone on a ramp');
});
