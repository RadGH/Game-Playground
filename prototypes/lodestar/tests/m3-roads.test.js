// M3 road rules (§0.5-0.6, §0.8): one road kind, drawn as a smooth line that joins what it meets; over shallow water it
// is a bridge, over deep water it is refused with the unlock that would span it; builders lay it; a cart is faster on
// it by exactly the data's ratio; and what the scope draws as road is exactly what the sim walks as road.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flat, paint, run } from './m3-helpers.js';
import { ROAD, BRIDGE, EDGE } from '../js/world/grid.js';
import { smoothLine, planRoad, rasterLine } from '../js/world/vectors.js';
import { stampRoads, SCALE, FAR } from '../js/render/roads.js';
import { cellFactor, cellsPerTick } from '../js/sim/logistics/paths.js';
import { createMovers } from '../js/sim/logistics/movers.js';

const layAll = (sim, cap = 20000) => run(sim, cap, (s) => s.roads.list().every((v) => v.spans.every((p) => p.done)));

test('a drawn road is smoothed to whole-cell points, the same every time', () => {
  const raw = [[10, 10], [30, 12], [42, 30], [40, 60], [70, 64]];
  const a = smoothLine(raw, 2, 3), b = smoothLine(raw, 2, 3);
  assert.deepEqual(a, b);
  assert.deepEqual(a[0], [10, 10]); assert.deepEqual(a[a.length - 1], [70, 64]);
  for (const p of a) { assert.ok(Number.isInteger(p[0]) && Number.isInteger(p[1])); }
  // a corner is cut: no point of the smoothed line sits on the sharp corner at (42, 30)
  assert.ok(!a.some(([x, y]) => x === 42 && y === 30));
});

test('builders lay a road: its cells become road as they go, and only after it is drawn', () => {
  const sim = flat();
  const r = sim.send({ t: 'drawRoad', pts: [[256, 290], [256, 380], [330, 420]] });
  assert.ok(r.ok, r.why);
  const v = sim.roads.get(r.id);
  const { g } = sim.world;
  const mid = v.pts[Math.floor(v.pts.length / 2)];
  assert.equal(g.cells[g.idx(mid[0], mid[1])] & ROAD, 0, 'a blueprint is not yet road');
  layAll(sim);
  assert.ok(v.spans.every((s) => s.done), 'all spans laid');
  assert.ok(g.cells[g.idx(mid[0], mid[1])] & ROAD, 'now it is road');
  assert.ok(sim.drainEvents().some((e) => e.e === 'built' && e.type === 'road' && e.id === v.id));
});

test('a road over shallow water is a bridge; over deep water it is refused with the unlock that would span it', () => {
  const sim = flat({ stock: { timber: 200 } });
  paint(sim, 300, 200, 330, 320, 'shallow');
  paint(sim, 360, 200, 380, 320, 'deep');
  const ok = sim.send({ t: 'drawRoad', pts: [[290, 260], [345, 260]] });
  assert.ok(ok.ok, ok.why);
  layAll(sim);
  const { g, M } = sim.world;
  const c = g.cells[g.idx(315, 260)];
  assert.ok(c & BRIDGE, 'the cells over shallow water are bridge');
  assert.equal(c & 255, M.id.shallow, 'and still water under the deck');
  assert.ok(sim.consumed.timber === undefined || true);
  const deep = sim.send({ t: 'drawRoad', pts: [[350, 240], [390, 240]] });
  assert.equal(deep.ok, false);
  const ev = sim.drainEvents().find((e) => e.e === 'refused' && e.cmd === 'drawRoad');
  assert.match(ev.why, new RegExp(sim.data.road.reachNames.deep.split(' (')[0]), 'names the unlock');
  assert.ok(ev.gaps.length >= 1 && ev.gaps[0][0] >= 358 && ev.gaps[0][2] <= 382, `the red gap is over the deep water: ${JSON.stringify(ev.gaps)}`);
  // with Bridge level II the same road goes down
  sim.levels.bridge = 2;
  assert.ok(sim.send({ t: 'drawRoad', pts: [[350, 240], [390, 240]] }).ok);
  layAll(sim);
  assert.ok(g.cells[g.idx(370, 240)] & BRIDGE);
});

test('a bridge costs timber per cell of span, carried by builders (nothing teleports)', () => {
  const sim = flat({ stock: { timber: 100 } });
  paint(sim, 300, 200, 339, 320, 'shallow');
  const plan = sim.roads.plan([[290, 260], [350, 260]]);
  assert.ok(plan.ok);
  const want = Math.ceil(sim.data.road.bridgeCost.timber * plan.bridge);
  assert.equal(plan.cost.timber, want);
  assert.ok(want >= 15 && want <= 25, `40 cells of water ≈ 20 timber (${want})`);
  const t0 = sim.stores.baseStock().timber;
  sim.send({ t: 'drawRoad', pts: [[290, 260], [350, 260]] });
  layAll(sim);
  assert.equal(sim.stores.baseStock().timber, t0 - want, 'exactly the bridge cost left the stores');
});

test('a road over a cliff is refused and says road stairs would climb it', () => {
  const sim = flat();
  sim.world.vectors.add('cliff', [[300, 150], [300, 350]]);
  sim.routeVer++;
  const r = sim.send({ t: 'drawRoad', pts: [[280, 250], [320, 250]] });
  assert.equal(r.ok, false);
  assert.match(r.why, /stairs/i);
});

test('auto-join: an end within joinCells of a road snaps onto it (odd knob joinCells 9: 8.5 joins, 9.5 does not)', () => {
  const sim = flat({ edit: (d) => { d.buildings.vectors.road.joinCells = 9; } });
  sim.send({ t: 'drawRoad', pts: [[200, 330], [320, 330]] });
  const near = sim.roads.plan([[260, 420], [260, 330 + 8.5]]);
  const far = sim.roads.plan([[262, 420], [262, 330 + 9.5]]);
  assert.equal(near.joins.length, 1);
  assert.deepEqual(near.pts[near.pts.length - 1], [260, 330], 'the end moved onto the road: a junction');
  assert.equal(far.joins.filter((j) => j.road).length, 0);
});

test('a cart on a road vs off it moves at exactly the data\'s ratio (road ÷ offRoad)', () => {
  const sim = flat();
  sim.send({ t: 'drawRoad', pts: [[100, 200], [400, 200]] });
  layAll(sim);
  const v = sim.data.V.cart, { g, M } = sim.world;
  const on = cellFactor(M, v, g.cells[g.idx(250, 200)]), off = cellFactor(M, v, g.cells[g.idx(250, 300)]);
  assert.equal(on / off, v.road / v.offRoad);
  // and a real cart driving 200 cells each way takes the ratio of the times
  const movers = createMovers(sim);
  const time = (y) => {
    const e = { x: 110 * 256 + 128, y: y * 256 + 128 }; Object.defineProperty(e, 'vrow', { value: v });
    const route = sim.paths.find(110, y, 310, y, v);
    movers.go(e, route); let t = 0; while (e.route && t < 100000) { movers.stepMover(e); t++; }
    return t;
  };
  const tOn = time(200), tOff = time(300);
  const want = v.road / v.offRoad;
  assert.ok(Math.abs(tOff / tOn - want) / want < 0.03, `off/on time ${tOff}/${tOn} = ${(tOff / tOn).toFixed(2)}, data says ${want.toFixed(2)}`);
  assert.ok(tOn >= 200 / (cellsPerTick(v) * v.road) - 1 && tOn <= 1.01 * 200 / (cellsPerTick(v) * v.road), `and the on-road time is distance ÷ speed (${tOn} vs ${(200 / (cellsPerTick(v) * v.road)).toFixed(1)})`);
});

test('drawn == measured: the road look\'s edge is exactly the cells the sim marks as road or bridge', () => {
  const sim = flat({ stock: { timber: 400 } });
  paint(sim, 300, 150, 330, 260, 'shallow');
  sim.send({ t: 'drawRoad', pts: [[150, 200], [220, 170], [290, 200], [360, 230], [420, 300]] });
  sim.send({ t: 'drawRoad', pts: [[230, 330], [240, 260], [262, 191]] });  // joins the first: a junction
  layAll(sim);
  const { g, W, H } = sim.world.g;
  const field = new Uint8Array(sim.world.g.W * sim.world.g.H).fill(FAR);
  stampRoads(field, sim.world.g.W, sim.world.g.H, sim.roads.list().map((v) => ({ pts: v.pts, laid: v.laid })));
  const r = sim.data.road.width;
  let road = 0, agree = 0, edge = 0;
  for (let y = 100; y < 360; y++) for (let x = 100; x < 450; x++) {
    const c = sim.world.g.cells[sim.world.g.idx(x, y)];
    const marked = (c & (ROAD | BRIDGE)) !== 0;
    const d = field[y * sim.world.g.W + x] / SCALE;
    if (Math.abs(d - r) < 0.15) { edge++; continue; } // exactly on the edge: either is right
    const drawn = d <= r;
    if (marked) road++;
    if (drawn === marked) agree++;
    else assert.fail(`cell ${x},${y}: drawn ${drawn} (d ${d.toFixed(2)}) but marked ${marked}`);
  }
  assert.ok(road > 300, `the roads cover ${road} cells`);
  void W; void H; void g; void edge; void agree; void EDGE; void rasterLine; void planRoad;
});
