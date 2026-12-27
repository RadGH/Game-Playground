// Road Kit — the demo town laid on the demo ground, road by road, the way a player would (every road through the same
// net.addRoad a drag uses). Pure. Street names and route numbers are made up.
//   buildDemo(net, T) → { laid: [...], failed: [{ name, why }] }
import { buildInterchange } from './interchange.js';

export const DEMO_ROADS = [
  // the town's spine and its cross street
  { name: 'Calloway Boulevard', kind: 'boulevard', from: [600, 792], via: [900, 772], to: [1236, 818] },
  { name: 'Larkin Avenue', kind: 'avenue', from: [884, 470], via: [872, 800], to: [918, 1150] },
  // residential streets, bent to the ground
  { name: 'Orchard Street', kind: 'street', from: [700, 640], via: [880, 628], to: [1110, 660] },
  { name: 'Wren Street', kind: 'street', from: [690, 980], via: [860, 960], to: [1080, 990] },
  { name: 'Hadley Street', kind: 'street', from: [760, 560], via: [744, 800], to: [770, 1060] },
  { name: 'Bellamy Street', kind: 'street', from: [1050, 990], via: [1030, 880], to: [1046, 720] },
  { name: 'Quill Street', kind: 'oneway', from: [972, 660], to: [990, 790] },
  { name: 'Tanner Alley', kind: 'alley', from: [1110, 660], via: [1120, 740], to: [1112, 812] },
  // a collector curving out to the north-east, a roundabout where it meets Fenwick Road
  { roundabout: [1300, 520], r: 20 },
  { name: 'Fenwick Road', kind: 'collector', from: [1110, 660], via: [1190, 606], to: [1300, 520] },
  { name: 'Sorrel Lane', kind: 'street', from: [1300, 520], via: [1360, 600], to: [1390, 700] },
  { name: 'Coldbrook Road', kind: 'street', from: [1300, 520], via: [1235, 488], to: [1170, 470] },
  // out of town: the rural highway east and south over the valley, farm roads
  { name: 'Route 41', route: '41', kind: 'rural', from: [1236, 818], via: [1400, 1000], to: [1080, 1480] },
  { name: 'Pike Gravel Road', kind: 'gravel', from: [1388, 960], via: [1470, 800], to: [1540, 640] },
  { name: 'Mill Lane', kind: 'dirt', from: [1373, 1080], via: [1470, 1160], to: [1520, 1300] },
  // west over the river
  { name: 'Route 41', route: '41', kind: 'rural', from: [600, 792], via: [420, 760], to: [120, 700] },
  { name: 'Ferry Road', kind: 'gravel', from: [300, 735], via: [250, 900], to: [260, 1110] },
  // the freeway north of town: over the river, through the ridge; Larkin Avenue carried over it, a diamond between them
  { name: 'I-73', kind: 'freeway', lanes: 3, from: [-10, 318], via: [760, 262], to: [1610, 336] },
  { name: 'Larkin Avenue', kind: 'avenue', from: [884, 470], via: [872, 300], to: [862, 120] },
  { interchange: 'diamond', at: [878, 270], size: 0.8 },
];

export function buildDemo(net, T, { roads = DEMO_ROADS } = {}) {
  const laid = [], failed = [];
  for (const r of roads) {
    if (r.interchange) { const res = buildInterchange(net, { type: r.interchange, at: { x: r.at[0], z: r.at[1] }, size: r.size || 1 }); if (res.ok) laid.push({ name: r.interchange, edges: res.ramps }); else failed.push({ name: r.interchange, why: res.why }); continue; }
    if (r.roundabout) { laid.push({ id: net.addRoundabout({ x: r.roundabout[0], z: r.roundabout[1], r: r.r, y: T.heightAt(r.roundabout[0], r.roundabout[1]) }), name: 'roundabout' }); continue; }
    const res = net.addRoad({ from: { x: r.from[0], z: r.from[1] }, to: { x: r.to[0], z: r.to[1] }, via: r.via ? { x: r.via[0], z: r.via[1] } : null, kind: r.kind, name: r.name, route: r.route, cross: r.cross || 'auto', lanes: r.lanes });
    if (res.ok) laid.push({ name: r.name, edges: res.edges });
    else failed.push({ name: r.name, why: res.why });
  }
  return { laid, failed };
}

/** The interchange gallery: two freeways on gentle ground with one of each interchange. */
export const GALLERY = {
  size: 6400,
  roads: [
    { name: 'I-73', kind: 'freeway', from: [-20, 1100], to: [6420, 1100] },
    { name: 'Alder Avenue', kind: 'avenue', from: [800, 300], to: [810, 1900] },
    { name: 'Birch Avenue', kind: 'avenue', from: [2300, 300], to: [2310, 1900] },
    { name: 'Cobalt Avenue', kind: 'avenue', from: [3800, 300], to: [3790, 1900] },
    { name: 'Dover Avenue', kind: 'avenue', from: [5400, 200], to: [5410, 2000] },
    { interchange: 'diamond', at: [805, 1100] },
    { interchange: 'spui', at: [2305, 1100] },
    { interchange: 'parclo', at: [3795, 1100] },
    { interchange: 'cloverleaf', at: [5405, 1100] },
    { name: 'I-81', kind: 'freeway', from: [-20, 4300], to: [6420, 4300] },
    { name: 'Elm Avenue', kind: 'avenue', from: [1500, 3100], to: [1510, 3880] },
    { interchange: 'trumpet', at: [1505, 4300] },
    { name: 'I-90', kind: 'freeway', from: [4400, 2700], to: [4420, 6380] },
    { interchange: 'stack', at: [4410, 4300] },
  ],
  spots: { diamond: [805, 1100], spui: [2305, 1100], parclo: [3795, 1100], cloverleaf: [5405, 1100], trumpet: [1505, 4250], stack: [4410, 4300] },
};

// ------------------------------------------------------------------ the freight line (Transit Kit) and its level crossings
import { layRailLine } from './rail.js';
import { createRailNet, createRailOps } from '../../transitkit/js/blocks.js';
export const DEMO_RAIL = { from: { x: 820, z: 1590 }, to: { x: 1590, z: 900 } };
/** Lay the freight line across the south-east farmland (crossing Route 41 and Mill Lane at grade), sign it, run two trains. */
export function buildDemoRail(net, T, graph, { trains = true } = {}) {
  const L = layRailLine(graph, net, T, DEMO_RAIL);
  if (!L.ok) return { ok: false, why: L.why, crossings: [] };
  const e = graph.edge(L.edge);
  const a = graph.addStation({ edge: L.edge, s: 8, length: 9, name: 'Granger Siding', kind: 'freight' }).id;
  const b = graph.addStation({ edge: L.edge, s: e.length - 8, length: 9, name: 'East Elevator', kind: 'freight' }).id;
  const R = createRailNet(graph);
  R.autoSignal({ spacing: 18 });
  const ops = createRailOps(R);
  if (trains) {
    ops.addTrain({ name: 'Grain', consist: ['loco', 'hopper', 'hopper', 'hopper', 'hopper', 'hopper', 'hopper'], schedule: [{ station: a, wait: { full: true } }, { station: b, wait: { empty: true } }], at: { station: a } });
    ops.addTrain({ name: 'Mixed freight', consist: ['loco', 'boxcar', 'tanker', 'container', 'container', 'boxcar'], schedule: [{ station: b, wait: { time: 25 } }, { station: a, wait: { time: 25 } }], at: { station: b } });
  }
  return { ok: true, crossings: L.crossings, R, ops, edge: L.edge, stations: [a, b] };
}
