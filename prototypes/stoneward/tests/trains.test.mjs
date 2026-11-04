// M10 — track, stations, lines, freight and passenger trains.
import test from 'node:test';
import assert from 'node:assert/strict';
import { townSim, M, BUILDINGS, MATERIALS } from './helpers.mjs';
import { RAIL_PART } from '../js/sim/logistics/trains.js';
import { BURN } from '../js/sim/cells.js';
import { saveSim, loadInto } from '../js/sim/save.js';
import { createSim } from '../js/sim/sim.js';
import { addSystems } from '../js/sim/world-systems.js';
import { blankChunk } from '../js/planet/chunkgen.js';

/** A clear dry row of land from x0 to x1 at y (2 cells wide), with no buildings on it. */
function clearRow(sim, x0, x1, y) {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1) + 1; x++) for (const yy of [y, y + 1]) {
    const at = sim.cell(x, yy); if (!at) return false;
    const { c, i } = at, m = c.mat[i];
    if (c.part[i] || (m && (M.liquid[m] || M.built[m]))) return false;
  }
  return true;
}

/** Two founded towns ~250 m apart with a clear row of land between them for track. */
function twoTowns() {
  for (const seed of [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]) {
    const { sim, town } = townSim({ seed, width: 4096 });
    if (!town) continue;
    for (const dx of [260, -260, 220, -220, 300, -300]) {
      const t2 = sim.order({ t: 'found', x: town.x + dx, y: town.y, name: 'Brookmere' });
      if (!t2) continue;
      if (Math.abs(t2.y - town.y) > 30) continue;
      const xa = Math.min(town.x, t2.x) - 10, xb = Math.max(town.x, t2.x) + 10;
      for (const dy of [22, 26, 30, 34, -24, -28, -32, 40, -40, 46, -46]) {
        const y = Math.round(town.y + dy);
        if (!clearRow(sim, xa, xb, y)) continue;
        // a station needs room beside the track at both ends
        const T = sim.state.town;
        for (const b of T.buildings) if (b.kind === 'keep') { b.store.stone = 400; b.store.iron_ore = 400; b.store.log = 200; }
        return { sim, a: sim.state.town.towns[0], b: t2, y, xa, xb };
      }
      break;
    }
  }
  throw new Error('no seed with two towns and a clear row between them');
}

/** Lay track between two towns and an instant station at each end. */
function linked() {
  const w = twoTowns();
  const { sim, a, b, y } = w;
  const n = sim.order({ t: 'rail', x0: a.x, y0: y, x1: b.x, y1: y });
  assert.ok(typeof n === 'number' && n > 0, 'track laid: ' + n);
  const k = BUILDINGS.kinds.station;
  const place = town => {
    for (const side of [-(k.h >> 1) - 1, (k.h >> 1) + 2]) for (const off of [0, 8, -8, 16, -16]) {
      const r = sim.order({ t: 'station', x: town.x + off, y: y + side, instant: true });
      if (r && typeof r === 'object') return r;
    }
    return null;
  };
  const sa = place(a), sb = place(b);
  assert.ok(sa && sb, 'both stations placed');
  for (let k = 0; k < 25; k++) sim.step();
  return { ...w, sa, sb };
}

const stockOf = (sim, id) => sim.town.stock(id);

test('rail materials can never burn, melt or be blasted', () => {
  const list = MATERIALS.list;
  for (const id of ['rail', 'rail_bridge']) {
    const m = list.find(r => r.id === id);
    assert.ok(m, id + ' exists');
    assert.equal(m.hard, 255);
    assert.ok(!m.ignite && !m.melt && !m.blastTo, id + ' has nothing that destroys it');
    assert.equal(M.ignite[M.id[id]], 0); assert.equal(M.melt[M.id[id]], 0); assert.equal(M.blastTo[M.id[id]], 255);
  }
  // extras are appended: every earlier material keeps its id
  assert.equal(M.id.empty, 0);
  assert.ok(M.id.rail > M.id.well);
});

test('laying track takes stone and iron ore from the stock, and refuses without them', () => {
  const { sim, a, b, y } = twoTowns();
  const T = sim.state.town;
  for (const s of T.buildings) { s.store.iron_ore = 0; }
  const before = sim.town.stock();
  const r = sim.order({ t: 'rail', x0: a.x, y0: y, x1: a.x + 40, y1: y });
  assert.equal(typeof r, 'string', 'refused: ' + r);
  assert.equal(sim.trains.state.track.length, 0);
  assert.deepEqual(sim.town.stock(), before, 'nothing was taken');
  T.buildings.find(s => s.kind === 'keep').store.iron_ore = 50;
  const st0 = sim.town.stock();
  const n = sim.order({ t: 'rail', x0: a.x, y0: y, x1: a.x + 40, y1: y });
  assert.ok(typeof n === 'number' && n > 0, 'laid: ' + n);
  const st1 = sim.town.stock();
  const lots = Math.ceil(n / 2 / BUILDINGS.rail.per);
  assert.equal(st0.stone - st1.stone, lots * BUILDINGS.rail.cost.stone);
  assert.equal(st0.iron_ore - st1.iron_ore, lots * BUILDINGS.rail.cost.iron_ore);
  const at = sim.cell(a.x + 10, y);
  assert.equal(at.c.ground[at.i], M.id.rail);
  assert.equal(at.c.part[at.i], RAIL_PART);
  // laying over track already there costs nothing
  const st2 = sim.town.stock();
  assert.equal(sim.order({ t: 'rail', x0: a.x, y0: y, x1: a.x + 40, y1: y }), 0);
  assert.deepEqual(sim.town.stock(), st2);
  void b;
});

test('track survives fire right beside it, cooling lava on it, and roads laid across it', () => {
  const { sim, a, y } = twoTowns();
  sim.order({ t: 'rail', x0: a.x, y0: y, x1: a.x + 30, y1: y });
  const x = a.x + 15;
  // set the track cell itself as hot as fire gets, and set its neighbours burning
  const at = sim.cell(x, y);
  at.c.temp[at.i] = 255;
  for (const [ox, oy] of [[0, -1], [0, 2], [-1, 0], [2, 0]]) {
    const p = sim.cell(x + ox, y + oy); if (!p) continue;
    p.c.mat[p.i] = M.id.tree; p.c.tall[p.i] = 7; p.c.life[p.i] = 90; p.c.temp[p.i] = 255; p.c.flag[p.i] |= BURN;
    sim.wake(p.c);
  }
  sim.wake(at.c);
  // lava cooling to crust right on the track
  const lv = sim.cell(x + 6, y);
  sim.rules.setCell(lv.c, lv.i, M.id.crust); lv.c.life[lv.i] = 250;
  let burned = false;
  for (let k = 0; k < 3000; k++) { sim.step(); if (k === 5) { const q = sim.cell(x, y - 1); burned = !!(q.c.flag[q.i] & BURN) || q.c.mat[q.i] !== M.id.tree; } }
  assert.ok(burned, 'the trees beside the track really caught fire');
  assert.notEqual(lv.c.mat[lv.i], M.id.crust, 'the crust on the track cooled');
  for (let dx = 0; dx <= 30; dx++) for (const yy of [y, y + 1]) {
    const p = sim.cell(a.x + dx, yy);
    assert.equal(p.c.ground[p.i], M.id.rail, `track at ${dx},${yy - y} is still track`);
    assert.equal(p.c.part[p.i], RAIL_PART);
    assert.ok(!(p.c.flag[p.i] & BURN), 'track never burns');
  }
  // a road across the track goes round it: the track cells stay track
  sim.order({ t: 'road', x0: x + 3, y0: y - 6, x1: x + 3, y1: y + 6, tier: 'dirt' });
  const p = sim.cell(x + 3, y);
  assert.equal(p.c.ground[p.i], M.id.rail);
});

test('track over shallow water is a rail bridge; deep water is refused', () => {
  // find shallow and deep water cells near the first town
  const { sim, town } = townSim({ seed: 7 });
  const T = sim.state.town; T.buildings.find(b => b.kind === 'keep').store.iron_ore = 200; T.buildings.find(b => b.kind === 'keep').store.stone = 200;
  let shallow = null, deep = null;
  for (let r = 10; r < 400 && !(shallow && deep); r += 2) for (let k = 0; k < 64; k++) {
    const x = Math.round(town.x + Math.cos(k / 64 * Math.PI * 2) * r), y = Math.round(town.y + Math.sin(k / 64 * Math.PI * 2) * r);
    const ok = (yy, xx, f) => { for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const p = sim.cell(xx + ox, yy + oy); if (!p || p.c.mat[p.i] !== M.id.water || !f(p.c.height[p.i])) return false; } return true; };
    if (!shallow && ok(y, x, h => h >= BUILDINGS.rail.shallow)) shallow = { x, y };
    if (!deep && ok(y, x, h => h < BUILDINGS.rail.shallow - 6)) deep = { x, y };
  }
  if (shallow) {
    const n = sim.order({ t: 'rail', x0: shallow.x, y0: shallow.y, x1: shallow.x, y1: shallow.y });
    assert.equal(n, 4);
    const p = sim.cell(shallow.x, shallow.y);
    assert.equal(p.c.mat[p.i], M.id.rail_bridge);
  }
  if (deep) assert.equal(typeof sim.order({ t: 'rail', x0: deep.x, y0: deep.y, x1: deep.x, y1: deep.y }), 'string');
  assert.ok(shallow || deep, 'found some water to try');
});

test('a station must stand beside track', () => {
  const { sim, a, y } = twoTowns();
  assert.equal(typeof sim.order({ t: 'station', x: a.x, y: y - 3, instant: true }), 'string', 'no track yet');
});

test('two stations on connected track make a line; one station alone does not', () => {
  const { sim, sa, sb, a, y } = linked();
  const lines = sim.trains.lines();
  assert.equal(lines.length, 1);
  assert.deepEqual([...lines[0].stations].sort((p, q) => p - q), [sa.id, sb.id].sort((p, q) => p - q));
  assert.ok(lines[0].length > 150, 'line length ' + lines[0].length);
  const v = sim.trains.view(null);
  assert.equal(v.lines.length, 1);
  assert.ok(v.lines[0].secs > 0);
  // a separate spur with one station on it is not a line
  const y2 = y + 40;
  let spur = false;
  for (const dy of [0, 6, 12, 20, -50, -56, -64]) {
    if (typeof sim.order({ t: 'rail', x0: a.x - 20, y0: y2 + dy, x1: a.x + 20, y1: y2 + dy }) !== 'number') continue;
    if (typeof sim.order({ t: 'station', x: a.x, y: y2 + dy - 3, instant: true }) !== 'object') continue;
    for (let k = 0; k < 25; k++) sim.step();
    assert.equal(sim.trains.lines().length, 1, 'still one line');
    spur = true; break;
  }
  assert.ok(spur, 'a spur with one station was built to check');
});

test('a save keeps the track, the lines and every train where it was', () => {
  const { sim, macro } = (() => { const w = linked(); return { sim: w.sim, macro: w.sim.macro }; })();
  sim.state.town.gold = 1000;
  const line = sim.trains.lines()[0];
  sim.order({ t: 'train.add', line: line.key, kind: 'freight' });
  for (let k = 0; k < 20 * 30; k++) sim.step();
  const save = JSON.parse(JSON.stringify(saveSim(sim, {})));
  const sim2 = createSim({ macro, M });
  loadInto(sim2, save, blankChunk);
  addSystems(sim2, BUILDINGS);
  assert.equal(sim2.trains.lines().length, 1);
  assert.deepEqual(sim2.state.trains.trains, sim.state.trains.trains, 'trains kept their place');
  for (let k = 0; k < 20 * 30; k++) { sim.step(); sim2.step(); }
  assert.deepEqual(sim2.state.trains.trains, sim.state.trains.trains, 'and keep running the same');
});

test('a freight train carries goods between two towns, and they only appear on arrival', () => {
  const { sim, a, b, sa } = linked();
  const T = sim.state.town;
  // the first town has far more stone than the second
  const keepA = T.buildings.find(s => s.kind === 'keep' && s.town === a.id);
  const keepB = T.buildings.find(s => s.kind === 'keep' && s.town === b.id);
  keepA.store.stone = 300; keepB.store.stone = 0;
  const line = sim.trains.lines()[0];
  const id = sim.order({ t: 'train.add', line: line.key, kind: 'freight' });
  assert.equal(typeof id, 'number');
  const tr = () => sim.trains.state.trains.find(t => t.id === id);
  // run until the train has loaded at A
  let loadedAt = -1, k = 0;
  const stoneB = () => stockOf(sim, b.id).stone || 0;
  let bBefore = null;
  for (; k < 20 * 400; k++) {
    sim.step();
    const t = tr();
    if (loadedAt < 0 && t.load?.g === 'stone') { loadedAt = k; bBefore = stoneB(); }
    if (loadedAt >= 0) {
      if (t.load?.g === 'stone') assert.equal(stoneB(), bBefore, 'the stone is on the train, not yet in the second town');
      else break;
    }
  }
  assert.ok(loadedAt >= 0, 'the train loaded stone at the town that had more');
  assert.ok(stoneB() > bBefore, 'stone arrived in the second town');
  assert.ok(sim.trains.state.stats[line.key].delivered > 0);
  void sa;
});

test('two trains on one line never block each other', () => {
  const solo = linked();
  const pair = linked();
  const ls = solo.sim.trains.lines()[0], lp = pair.sim.trains.lines()[0];
  for (const w of [solo, pair]) w.sim.state.town.gold = 1000;
  const a = solo.sim.order({ t: 'train.add', line: ls.key, kind: 'passenger' });
  const p1 = pair.sim.order({ t: 'train.add', line: lp.key, kind: 'passenger' });
  pair.sim.order({ t: 'train.add', line: lp.key, kind: 'passenger' });
  pair.sim.order({ t: 'train.add', line: lp.key, kind: 'passenger' });
  const ta = solo.sim.trains.state.trains.find(t => t.id === a), tb = pair.sim.trains.state.trains.find(t => t.id === p1);
  let moves = 0;
  for (let k = 0; k < 20 * 120; k++) {
    solo.sim.step(); pair.sim.step();
    assert.equal(tb.leg, ta.leg); assert.ok(Math.abs(tb.d - ta.d) < 1e-9, 'the first train runs exactly as it would alone');
    if (tb.v > 0) moves++;
  }
  assert.ok(moves > 100, 'the trains really ran');
  // every train on the busy line made progress
  for (const t of pair.sim.trains.state.trains) assert.ok(pair.sim.trains.state.stats[lp.key].trips > 0 && (t.v > 0 || t.wait > 0 || t.d > 0));
});

test('a train at speed shrugs off a hit; a stopped one takes it and can be wrecked', () => {
  const { sim } = linked();
  sim.state.town.gold = 1000;
  const line = sim.trains.lines()[0];
  const id = sim.order({ t: 'train.add', line: line.key, kind: 'freight' });
  const t = sim.trains.state.trains.find(t => t.id === id);
  assert.ok(sim.trains.vulnerable(id), 'waiting at the station');
  assert.equal(sim.trains.hit(id, 10), true);
  assert.equal(t.hp, BUILDINGS.trains.freight.hp - 10);
  // run until it is at full speed
  let k = 0; while (!(t.wait === 0 && t.v >= 0.07 * BUILDINGS.trains.freight.speed - 1e-9) && k++ < 4000) sim.step();
  assert.ok(!sim.trains.vulnerable(id), 'at speed');
  assert.equal(sim.trains.hit(id, 9999), false);
  assert.equal(t.hp, BUILDINGS.trains.freight.hp - 10, 'no damage at speed');
  // wait for it to stop at the next station, then wreck it
  k = 0; while (t.wait === 0 && k++ < 8000) sim.step();
  assert.ok(sim.trains.vulnerable(id));
  sim.events.length = 0;
  assert.equal(sim.trains.hit(id, 9999), 'wrecked');
  assert.ok(!sim.trains.state.trains.some(x => x.id === id), 'gone');
  assert.ok(sim.events.some(e => e.t === 'say' && /wrecked/.test(e.text)));
});

test('a small town on a passenger line with a big one is more appealing', () => {
  const { sim, a, b } = linked();
  const T = sim.state.town;
  // make the first town big
  for (let k = 0; k < 40; k++) T.people.push({ id: T.nextId++, town: a.id, x: a.x, y: a.y, home: null, job: null, task: { t: 'rest', until: 1e9 }, carry: null, path: null, pi: 0, hunger: 0, wait: 0 });
  const small = T.towns.find(t => t.id === b.id), big = T.towns.find(t => t.id === a.id);
  assert.equal(sim.trains.appeal(small), 0, 'no passenger train yet');
  T.gold = 1000;
  const line = sim.trains.lines()[0];
  sim.order({ t: 'train.add', line: line.key, kind: 'freight' });
  assert.equal(sim.trains.appeal(small), 0, 'freight alone does not bring settlers');
  sim.order({ t: 'train.add', line: line.key, kind: 'passenger' });
  assert.ok(sim.trains.appeal(small) > 1, 'the small town draws settlers from the big one: ' + sim.trains.appeal(small));
  assert.equal(sim.trains.appeal(big), 0, 'the big town gains nothing from the small one');
  assert.deepEqual(sim.trains.linkedTowns(small.id), [big.id]);
});

test('the same seed and the same orders give the same railway', () => {
  const run = () => {
    const { sim } = linked();
    sim.state.town.gold = 1000;
    const line = sim.trains.lines()[0];
    sim.order({ t: 'train.add', line: line.key, kind: 'freight' });
    sim.order({ t: 'train.add', line: line.key, kind: 'passenger' });
    for (let k = 0; k < 20 * 200; k++) sim.step();
    return JSON.stringify({ trains: sim.state.trains, stock: sim.town.stock(), pop: sim.state.town.people.length });
  };
  assert.equal(run(), run());
});
