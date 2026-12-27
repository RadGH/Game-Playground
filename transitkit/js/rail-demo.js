// Transit Kit — the signalled freight network demo (network.html and the tests): a double-track oval main line with
// two yards, a passing siding, a branch to a mine (a wye where it leaves), an industrial line crossing the oval twice
// at grade (two diamonds), signalled the textbook way, and five freight trains of mixed wagons on schedules. Flat ground
// at height 1 (tiles). Pure.
//   const D = buildRailDemo(graph) → { R, ops, stations: { … }, log }
import { arcFrom, planTrack } from './track.js';
import { createRailNet, createRailOps } from './blocks.js';

const oval = (x0, z0, len, r) => [
  { type: 'line', x0, z0, x1: x0 + len, z1: z0 },
  { type: 'arc', cx: x0 + len, cz: z0 + r, r, a0: -Math.PI / 2, a1: Math.PI / 2, dir: 1 },
  { type: 'line', x0: x0 + len, z0: z0 + 2 * r, x1: x0, z1: z0 + 2 * r },
  { type: 'arc', cx: x0, cz: z0 + r, r, a0: Math.PI / 2, a1: 3 * Math.PI / 2, dir: 1 },
];
const Y = 1;
const flat = (g, pieces, kind = 'regional') => {
  const id = g.addTrack({ pieces, kind });
  const e = g.edge(id); e.ys.fill(Y);
  return id;
};

export function buildRailDemo(graph, { trains = true, chain = true } = {}) {
  const log = [];
  for (const n of graph.nodes()) n.y = Y;
  const main = flat(graph, oval(14, 54, 70, 14));
  for (const n of graph.nodes()) n.y = Y;
  const st = (edge, s, name) => { const r = graph.addStation({ edge, s, length: 9, name, kind: 'freight' }); if (!r.ok) log.push(name + ': ' + r.why); return r.id; };
  const ashford = st(main, 22, 'Ashford Yard');
  const brick = st(main, 70 + Math.PI * 14 + 40, 'Brick Works');
  // a passing siding beside the bottom straight (westbound there): out, along, back in
  {
    const hit = graph.nearest(70, 82, 1);
    const p = [];
    let x = hit.x, z = hit.z, h = hit.heading;
    for (const [dir, sw, len] of [[1, 0.35, 0], [-1, 0.35, 0], [0, 0, 22], [-1, 0.35, 0], [1, 0.35, 0]]) {
      if (dir === 0) { const x1 = x + Math.cos(h) * len, z1 = z + Math.sin(h) * len; p.push({ type: 'line', x0: x, z0: z, x1, z1 }); x = x1; z = z1; continue; }
      const a = arcFrom(x, z, h, 7, dir, sw); p.push(a.piece); x = a.x; z = a.z; h = a.heading;
    }
    flat(graph, p);
    log.push('siding ' + JSON.stringify(graph.lastAdd));
  }
  // the branch to the mine: leaves the top straight eastbound, curves north
  let mine = null;
  {
    const hit = graph.nearest(40, 54, 1);
    const pl = planTrack({ from: { x: hit.x, z: hit.z, heading: hit.heading }, to: { x: 66, z: 6 }, radius: 9 });
    const b = flat(graph, pl.pieces);
    mine = st(b, graph.edge(b).length - 6, 'Hollow Mine');
    // the wye's other leg: from the branch back onto the top straight westbound
    const h2 = graph.nearest(...nearOn(graph, b, 16), 1);
    const back = planTrack({ from: { x: h2.x, z: h2.z, heading: h2.heading + Math.PI }, to: { x: 22, z: 54, heading: Math.PI }, radius: 9 });
    if (back.ok) flat(graph, back.pieces); else log.push('wye: ' + back.why);
  }
  // an industrial line crossing the oval north to south at grade: two diamonds
  const ind = flat(graph, [{ type: 'line', x0: 56, z0: 32, x1: 56, z1: 104 }]);
  const quarry = st(ind, 5, 'Quarry Siding'), docks = st(ind, graph.edge(ind).length - 5, 'Canal Docks');
  const R = createRailNet(graph);
  R.autoSignal({ spacing: 14, chainAtJunctions: chain });
  // the diamonds get chain signals on their way in too
  if (chain) for (const d of R.diamonds()) for (const [edge, s] of [[d.a, d.sa], [d.b, d.sb]]) for (const dir of [1, -1]) {
    const e = graph.edge(edge), at = s - dir * 4;
    if (at > 1 && at < e.length - 1) R.addSignal({ edge, dir, s: at, kind: 'chain' });
    const out = s + dir * 4;
    if (out > 1 && out < e.length - 1) R.addSignal({ edge, dir, s: out, kind: 'rail' });
  }
  const ops = createRailOps(R);
  if (trains) {
    const add = (o, label) => { const id = ops.addTrain(o); if (!id) log.push('train ' + label + ' not placed'); return id; };
    add({ name: 'Coal 1', consist: ['loco', 'hopper', 'hopper', 'hopper', 'hopper', 'hopper'], schedule: [{ station: mine, wait: { full: true } }, { station: brick, wait: { empty: true } }], at: { station: mine } }, 'coal 1');
    add({ name: 'Mixed 7', consist: ['loco', 'boxcar', 'tanker', 'container', 'boxcar', 'tanker'], schedule: [{ station: ashford, wait: { time: 20 } }, { station: brick, wait: { time: 20 } }], at: { station: ashford } }, 'mixed');
    add({ name: 'Express parcels', maxKmh: 100, consist: ['loco', 'container', 'container'], schedule: [{ station: brick, wait: { time: 12 } }, { station: ashford, wait: { time: 12 } }], at: { station: brick } }, 'express');
    add({ name: 'Stone shuttle', maxKmh: 50, consist: ['loco', 'hopper', 'hopper', 'hopper'], schedule: [{ station: quarry, wait: { full: true } }, { station: docks, wait: { empty: true } }], at: { station: quarry } }, 'shuttle');
    add({ name: 'Tank train', maxKmh: 60, consist: ['loco', 'tanker', 'tanker', 'tanker', 'tanker'], schedule: [{ station: brick, wait: { full: true } }, { station: mine, wait: { empty: true } }], at: { x: 98, z: 68 } }, 'tank');
  }
  return { R, ops, stations: { ashford, brick, mine, quarry, docks }, log };
}
function nearOn(graph, edge, s) { const p = graph.pointAt(edge, s); return [p.x, p.z]; }
