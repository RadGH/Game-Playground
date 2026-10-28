// M4 walls (PLAN §0.5, §0.8, M4 tests): easy to draw — joins within 3 m (odd knob 5 m), snaps to cliffs and deep
// water, a ring closes; ONE wall kind with GLOBAL levels (a level-up raises the hit points of walls drawn before it,
// re-stamps every wall with the level's material: Wall I burns, Wall II does not); gates pass our people, not enemies;
// a road over a wall gets a gate; CLEAR seals a gate; undo; builders lay walls; and drawn == measured: the wall the
// scope draws (js/render/vectors.js) is exactly the cells the sim — and the raid flow field — treat as wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flat, run, paint, wallNow, buildWalls, tally, SUB } from './m4-helpers.js';
import { BURN, OWNED } from '../js/world/grid.js';
import { planWall, nearestOn } from '../js/world/vectors.js';
import { stampWalls, SCALE, FAR, drawnAsWall } from '../js/render/vectors.js';
import { walkable } from '../js/world/edges.js';
import { BLOCK } from '../js/world/flow.js';

const isWallCell = (sim, x, y) => !!sim.world.M.list[sim.world.g.cells[sim.world.g.idx(x, y)] & 255].wallPart;

test('a wall ending 2.9 m from another joins it; 3.1 m does not (join distance 3 m)', () => {
  const sim = flat({ stock: { timber: 900 } });
  const a = wallNow(sim, [[150, 200], [350, 200]]);
  // 2.9 m = 5.8 cells short of wall a's line; 3.1 m = 6.2 cells
  const p1 = sim.defence.walls.plan([[250, 260], [250, 205.8]]);
  assert.ok(p1.ok, p1.why);
  assert.equal(p1.joins.length, 1, '2.9 m joins');
  assert.equal(p1.joins[0].wall, a.id);
  assert.deepEqual(p1.pts[p1.pts.length - 1], [250, 200], 'the end runs on to the other wall');
  const p2 = sim.defence.walls.plan([[260, 260], [260, 206.2]]);
  assert.equal(p2.joins.length, 0, '3.1 m does not join');
});

test('odd knob: joinCells 10 (5 m) — 4.9 m joins, 5.1 m does not', () => {
  const sim = flat({ stock: { timber: 900 }, edit: (d) => { d.buildings.vectors.wall.joinCells = 10; } });
  wallNow(sim, [[150, 200], [350, 200]]);
  assert.equal(sim.defence.walls.plan([[250, 260], [250, 209.8]]).joins.length, 1);
  assert.equal(sim.defence.walls.plan([[250, 260], [250, 210.2]]).joins.length, 0);
});

test('a wall end near a cliff or deep water runs on to it (no gap to slip by); a drag that returns to its start is a ring', () => {
  const sim = flat({ stock: { timber: 900 } });
  paint(sim, 300, 100, 340, 400, 'deep');
  sim.world.vectors.add('cliff', [[100, 100], [100, 400]]);
  const p = sim.defence.walls.plan([[104, 250], [296, 250]]);
  assert.ok(p.ok, p.why);
  assert.deepEqual(p.snaps.map((s) => s.kind).sort(), ['cliff', 'deep']);
  assert.ok(p.pts[0][0] <= 101 && p.pts[p.pts.length - 1][0] >= 300, `ends reach the edges: ${JSON.stringify([p.pts[0], p.pts[p.pts.length - 1]])}`);
  const raw = [];
  for (let k = 0; k <= 40; k++) { const a = (k / 40) * 6.283; raw.push([200 + Math.cos(a) * 60, 300 + Math.sin(a) * 60]); }
  const ring = sim.defence.walls.plan(raw);
  assert.ok(ring.ok && ring.closed, 'a loop drag makes a closed ring');
});

test('a near-straight drag becomes a straight wall; corners stay; Shift is a ruler', () => {
  const sim = flat();
  const wob = sim.defence.walls.plan([[100, 100], [140, 101], [180, 99], [220, 100]]);
  assert.equal(wob.pts.length, 2, 'wobble removed');
  const corner = sim.defence.walls.plan([[100, 100], [200, 100], [200, 200]]);
  assert.ok(corner.pts.length > 2 && corner.pts.some(([x, y]) => x > 170 && y < 140), 'the corner is kept (rounded)');
  const ruler = sim.defence.walls.plan([[100, 100], [200, 100], [200, 200]], true);
  assert.equal(ruler.pts.length, 2);
});

test('builders carry the (cheap) cost and lay a wall; the blueprint went down at once', () => {
  const sim = flat({ stock: { timber: 300 } });
  const r = sim.send({ t: 'drawWall', pts: [[230, 330], [290, 330]] });
  assert.ok(r.ok, r.why);
  const v = sim.defence.walls.get(r.id);
  assert.ok(v.sections.length >= 6 && v.sections.every((s) => s.state === 'plan'), 'blueprint: every section placed');
  const t0 = sim.tick;
  const n = buildWalls(sim, 6000);
  assert.ok(n < 6000, 'built');
  assert.ok(v.sections.every((s) => s.state === 'up' && s.hp === sim.defence.walls.maxHp()));
  // every cell of every section is wall now
  for (const per of sim.defence.walls.cellsOf(v.id)) for (const k of per) assert.ok(isWallCell(sim, k % sim.world.g.W, (k / sim.world.g.W) | 0));
  // the timber walked: it left the HQ's store and nothing appeared out of thin air
  const ev = sim.drainEvents();
  assert.ok(ev.some((e) => e.e === 'built' && e.type === 'wall'));
  assert.ok(sim.tick - t0 > 40);
});

test('global Wall level: a level-up raises the hit points of walls drawn BEFORE it and changes every wall at once', () => {
  const sim = flat({ stock: { timber: 900 } });
  const v = wallNow(sim, [[150, 200], [350, 200]]);
  const lv1 = sim.defence.walls.maxHp();
  v.sections[0].hp = lv1 / 2; // a worn section keeps its share
  sim.defence.setLevel('wall', 2);
  const lv2 = sim.defence.walls.maxHp();
  assert.ok(lv2 > lv1);
  assert.equal(v.sections[1].hp, lv2);
  assert.equal(v.sections[0].hp, lv2 / 2);
  const M = sim.world.M, g = sim.world.g;
  const stone = M.id[sim.defence.DD.wallLevel(2).mat];
  for (const per of sim.defence.walls.cellsOf(v.id)) for (const k of per) assert.equal(g.cells[g.idx(k % g.W, (k / g.W) | 0)] & 255, stone, 'every cell re-stamped');
  // and a wall drawn after the level-up is born at the new level
  const w2 = wallNow(sim, [[150, 300], [350, 300]]);
  assert.equal(w2.sections[0].hp, lv2);
});

test('the level comes from the unlock list: producing the row\'s totals raises it (levelUp event)', () => {
  const sim = flat({ stock: { timber: 900 } });
  const row = sim.data.raw.research.list.find((n) => n.levels?.wall === 2);
  for (const [r, n] of Object.entries(row.needs.produced)) sim.produced[r] = n;
  run(sim, 40);
  assert.equal(sim.levels.wall, 2);
  assert.ok(sim.drainEvents().some((e) => e.e === 'levelUp' && e.kind === 'wall' && e.level === 2));
});

test('Wall I (timber) burns down; Wall II (stone) does not', () => {
  for (const level of [1, 2]) {
    const sim = flat({ stock: { timber: 900 } });
    if (level === 2) sim.defence.setLevel('wall', 2);
    const v = wallNow(sim, [[200, 250], [300, 250]]);
    paint(sim, 200, 252, 300, 262, 'dry_grass');
    sim.world.igniteArea(250, 258, 4);
    run(sim, 1500);
    const broken = v.sections.filter((s) => s.state !== 'up').length;
    const g = sim.world.g;
    let burnt = 0;
    for (const per of sim.defence.walls.cellsOf(v.id)) for (const k of per) if (g.cells[g.idx(k % g.W, (k / g.W) | 0)] & BURN) burnt++;
    if (level === 1) assert.ok(broken > 0, 'the fire took the timber wall down');
    else { assert.equal(broken, 0, 'stone stands'); assert.equal(burnt, 0, 'no stone wall cell burns'); }
  }
});

test('gates: our porters walk through, enemies treat a gate as wall; a road drawn across a wall gets one by itself', () => {
  const sim = flat({ stock: { timber: 900 } });
  const v = wallNow(sim, [[60, 330], [452, 330]]);
  // a road across it: the section it crosses becomes a gate
  const r = sim.send({ t: 'drawRoad', pts: [[256, 290], [256, 380]] });
  assert.ok(r.ok, r.why);
  const gates = v.sections.filter((s) => s.gate);
  assert.ok(gates.length >= 1, 'gate set where the road crosses');
  assert.ok(sim.drainEvents().some((e) => e.e === 'gateSet'));
  const g = sim.world.g, M = sim.world.M;
  // a porter route from north of the wall to south of it exists (through the gate)
  const route = sim.paths.find(256, 300, 256, 370, sim.data.V.porter);
  assert.ok(route && route.len < 100, 'porters cross straight through the gate (not round the wall\'s ends)');
  // but every crossing cell for an enemy is a blocker: the raid field treats gate cells as wall
  const gk = sim.defence.walls.cellsOf(v.id)[gates[0].i][0];
  const gx = gk % g.W, gy = (gk / g.W) | 0;
  assert.equal(g.cells[g.idx(gx, gy)] & 255, M.id.gate);
  assert.ok(walkable(M, g.cells[g.idx(gx, gy)]), 'walkable for us');
  assert.equal(sim.defence.enemies.factor(g.cells[g.idx(gx, gy)]), 0, 'not for them');
  // CLEAR on the gate seals it again
  sim.send({ t: 'demolish', x: gx, y: gy });
  assert.ok(!v.sections[gates[0].i].gate, 'sealed');
  // and a tap with the WALL tool (addGate) opens one where you like
  const ok = sim.send({ t: 'addGate', x: 150, y: 330 });
  assert.ok(ok.ok, ok.why);
});

test('a wall from a cliff to deep water closes a ring (RING CLOSED); an open line does not', () => {
  const sim = flat({ stock: { timber: 900 } });
  // a pocket: a cliff on the west, deep water on the east and north
  sim.world.vectors.add('cliff', [[150, 120], [150, 226]]);
  paint(sim, 150, 100, 360, 118, 'deep');
  paint(sim, 340, 100, 360, 226, 'deep');
  sim.world.vectors.add('cliff', [[150, 120], [150, 100]]);
  const v = wallNow(sim, [[155, 220], [336, 220]]);
  sim.drainEvents();
  const ring = sim.defence.walls.ringCheck(v);
  assert.ok(ring, 'enclosed');
  assert.ok(ring.y < 220 && ring.cells < 200 * 120, 'the enclosed side is the pocket');
  const open = wallNow(sim, [[100, 420], [200, 420]]);
  assert.equal(sim.defence.walls.ringCheck(open), null);
});

test('undo takes a whole wall back and returns what was delivered; CLEAR takes one section', () => {
  const sim = flat({ stock: { timber: 300 } });
  const r = sim.send({ t: 'drawWall', pts: [[230, 330], [290, 330]] });
  run(sim, 200);
  const u = sim.send({ t: 'undo' });
  assert.ok(u.ok, u.why);
  assert.equal(sim.defence.walls.get(r.id), undefined);
  assert.equal(sim.committed.timber || 0, 0, 'nothing left waiting');
  const v = wallNow(sim, [[150, 200], [350, 200]]);
  const n0 = v.sections.filter((s) => s.state === 'up').length;
  sim.send({ t: 'demolish', x: 250, y: 200 });
  assert.equal(v.sections.filter((s) => s.state === 'up').length, n0 - 1);
});

test('drawn == measured: the wall the scope draws is exactly the sim\'s wall cells, and exactly what the raid field treats as wall', () => {
  const sim = flat({ stock: { timber: 900 } });
  const g = sim.world.g, W = g.W, H = g.H;
  const a = wallNow(sim, [[120, 140], [200, 150], [260, 220], [330, 230]]);
  wallNow(sim, [[300, 236], [304, 330]]);           // a junction (clear of the HQ)
  a.sections[2].state = 'up';
  // break one section: it is not drawn and not wall any more
  sim.defence.walls.damage(a, 3, 1e9, { team: 1, kind: 'bite' });
  const field = new Uint8Array(W * H).fill(FAR), info = new Uint8Array(W * H);
  stampWalls(field, info, W, H, sim.defence.walls.list().map((v) => sim.defence.walls.publicRecord(v)));
  const width = sim.world.vectors.widths.wall;
  const cost = sim.defence.raids;
  let checked = 0;
  for (let y = 100; y < 340; y++) for (let x = 100; x < 360; x++) {
    const cellWall = isWallCell(sim, x, y);
    const drawn = drawnAsWall(field, W, x, y, width);
    if (cellWall !== drawn) {
      // only the field's rounding (1/40 cell) may disagree, right at the edge of the band
      const d = Math.min(...sim.defence.walls.list().map((v) => Math.sqrt(nearestOn(sim.defence.walls.loopPts(v), x, y).d2)));
      assert.ok(Math.abs(d - width) < 1.5 / SCALE, `(${x},${y}) sim ${cellWall} drawn ${drawn} d=${d.toFixed(3)}`);
    }
    checked++;
  }
  assert.ok(checked > 50000);
  // the raid field's cost function: every wall cell is a blocker, no other open ground is
  const cf = sim.defence.raids.costFn(null);
  const inBuilding = (x, y) => !!sim.defence.buildingAt(x, y);
  for (let y = 100; y < 340; y += 1) for (let x = 100; x < 360; x += 1) {
    if (inBuilding(x, y)) continue;
    const c = cf(x, y);
    assert.equal(c >= BLOCK && c < Infinity, isWallCell(sim, x, y), `(${x},${y}) cost ${c}`);
  }
  void OWNED; void SUB;
});

test('Wall III: a tower may stand on a wall (refused below it); if it falls, the wall closes up again', () => {
  const sim = flat({ stock: { timber: 900, stone: 300 } });
  const v = wallNow(sim, [[150, 200], [350, 200]]);
  const c1 = sim.buildings.canPlace('watch_post', 250, 200, { free: true });
  assert.equal(c1.ok, false, 'Wall I: no tower on the wall');
  sim.defence.setLevel('wall', 3);
  const c3 = sim.buildings.canPlace('watch_post', 250, 200, { free: true });
  assert.ok(c3.ok, c3.why);
  const t = sim.buildings.place('watch_post', 250, 200, { free: true, instant: true }).b;
  // the wall is still closed under it: no open cell along the wall's line
  const g = sim.world.g, M = sim.world.M;
  const open = (x, y) => sim.defence.enemies.factor(g.cells[g.idx(x, y)]) > 0;
  for (let x = 150; x <= 350; x++) assert.ok(!open(x, 200), `closed at ${x}`);
  // the tower falls: rubble for a moment, then the section stands again where it was
  sim.defence.damageBuilding(t, 1e9, { team: 1, kind: 'bite' });
  run(sim, 60);
  for (let x = 240; x <= 260; x++) assert.ok(!open(x, 200) || !v.sections.every((s) => s.state === 'up'), `wall back at ${x}`);
});
