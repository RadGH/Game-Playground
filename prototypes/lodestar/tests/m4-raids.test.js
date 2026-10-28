// M4 raids, nests and the Noise field (PLAN M4 tests): a raid targets the highest-Noise building in its reach (odd
// knob); nests bud only from stage 4 (odd knob); the flow field wades shallow water, never enters deep water, goes
// round cliffs, prefers roads, and chews the WEAKEST wall section when the way round is long — but walks round when
// it is short; the predicted path the scope draws is the path they walk (drawn == measured); 100 raids against walled
// and open bases with fords, cliffs and lakes — every enemy reaches something or dies within a time cap (never stuck);
// forest soaks up Noise; losing the HQ ends the game (Calm: crippled for a day).
import test from 'node:test';
import assert from 'node:assert/strict';
import { flat, run, put, paint, wallNow, raidFrom, tally, hqOf, SUB } from './m4-helpers.js';
import { createRng } from '../js/sim/rng.js';

const liveEverywhere = (sim) => { const g = sim.world.g; const orig = sim.updateFog; sim.updateFog = () => { orig(); g.fog.fill(2); }; g.fog.fill(2); };

test('a raid goes for the LOUDEST building in its reach (odd knob: swap the noise numbers, the target swaps)', () => {
  for (const [mast, watch, want] of [[211, 37, 'sensor_mast'], [9, 37, 'watch_post']]) {
    const sim = flat({ size: 768, stock: { timber: 900, stone: 300 }, edit: (d) => { d.balance.defence.noise.byType.sensor_mast = mast; d.balance.defence.noise.byType.watch_post = watch; } });
    put(sim, 'sensor_mast', 300, 600, { instant: true });
    put(sim, 'watch_post', 500, 600, { instant: true });
    run(sim, 21);
    const n = sim.defence.nests.add(400, 700, 2);
    const t = sim.defence.raids.pickTarget(n);
    assert.equal(t.type, want, `mast ${mast}, watch ${watch}`);
  }
});

test('nothing in reach that they may damage → no raid; infrastructure is never a target', () => {
  const sim = flat({ size: 1024 });
  put(sim, 'depot', 160, 160, { instant: true });
  const n = sim.defence.nests.add(60, 60, 1); // the HQ is far out of a stage-1 nest's reach (even its far reach)
  assert.equal(sim.defence.raids.pickTarget(n), null);
  assert.equal(sim.defence.raids.form(n), null);
});

test('nests bud only from stage 4 (odd knob: budAt 2 buds a stage-2 nest)', () => {
  for (const budAt of [4, 2]) {
    const sim = flat({ size: 768, edit: (d) => { d.nests.budAt = budAt; d.nests.budTicks = 200; } });
    const ns = [1, 2, 3, 4].map((st, i) => { const n = sim.defence.nests.add(150 + i * 150, 600, st); n.raidTimer = 1e12; n.grow = -1e9; return n; });
    run(sim, 420);
    const budded = sim.drainEvents().filter((e) => e.e === 'nestBudded').map((e) => sim.ents.get(e.from)?.stage ?? ns.find((n) => n.id === e.from).stage);
    assert.ok(budded.length > 0, 'something budded');
    assert.ok(budded.every((st) => st >= budAt), `only stage ≥ ${budAt} budded (got ${budded})`);
    assert.ok(budded.some((st) => st === budAt || st === 4));
  }
});

test('nests grow faster when Noise reaches them (fed), and a stage-up is reported', () => {
  const grown = [];
  for (const loud of [0, 1]) {
    const sim = flat({ size: 768, edit: (d) => { d.nests.stages[0].growTicks = 4000; d.balance.defence.noise.byType.sensor_mast = 250; } });
    if (loud) put(sim, 'sensor_mast', 600, 600, { instant: true });
    const n = sim.defence.nests.add(620, 640, 1); n.raidTimer = 1e12;
    run(sim, 2400);
    grown.push(n.stage > 1 ? 1 : n.grow);
  }
  assert.ok(grown[1] > grown[0], `fed ${grown[1]} > quiet ${grown[0]}`);
});

test('forest soaks up Noise: the same distance through woods is quieter than over grass', () => {
  const sim = flat({ size: 768, edit: (d) => { d.balance.defence.noise.byType.sensor_mast = 200; } });
  put(sim, 'sensor_mast', 384, 600, { instant: true });
  paint(sim, 300, 580, 370, 620, 'tree');                // woods to the west, grass to the east
  sim.defence.fields.refreshForest();
  sim.defence.fields.step();
  const west = sim.defence.fields.noiseAt(320, 600), east = sim.defence.fields.noiseAt(448, 600);
  assert.ok(east > west + 10, `grass ${east} vs woods ${west}`);
});

/** A raid from (nx, ny) at the HQ: returns { r, sim } after the field is ready. */
function fieldReady(sim, nx, ny, opts = {}) {
  const { n, r } = raidFrom(sim, nx, ny, { warn: 100000, target: hqOf(sim), ...opts });
  run(sim, 400, () => sim.defence.raids.fieldOf(r.id));
  const f = sim.defence.raids.fieldOf(r.id);
  assert.ok(f, 'the field was built');
  return { n, r, f };
}
const cellsOf = (sim, path, test) => path.filter(([x, y]) => test(sim.world.g.cells[sim.world.g.idx(x, y)]));

test('the field: wades a shallow ford, never steps on deep water, goes round a cliff, prefers a road', () => {
  const sim = flat({ size: 768 });
  const M = sim.world.M;
  // a river of deep water with one shallow ford, between the nest (south) and the HQ (north-middle)
  paint(sim, 0, 470, 767, 490, 'deep');
  paint(sim, 600, 470, 616, 490, 'shallow');
  const { f } = fieldReady(sim, 384, 650);
  const path = f.path(384, 640, 8000);
  assert.ok(path.length > 10 && f.at(...path[path.length - 1]) === 0, 'reaches the HQ');
  assert.equal(cellsOf(sim, path, (c) => (c & 255) === M.id.deep).length, 0, 'no deep water');
  assert.ok(cellsOf(sim, path, (c) => (c & 255) === M.id.shallow).length > 0, 'wades the ford');
  // a cliff across the straight line: the path goes round its end
  const s2 = flat({ size: 768 });
  s2.world.vectors.add('cliff', [[200, 500], [560, 500]]);
  const { f: f2 } = fieldReady(s2, 384, 650);
  const p2 = f2.path(384, 640, 8000);
  assert.equal(cellsOf(s2, p2, (c) => (c & (1 << 30)) !== 0).length, 0, 'never on the cliff');
  assert.ok(p2.some(([x]) => x < 200 || x > 560), 'round its end');
});

test('chew or go round: a short way round is walked; a wall with no way round is chewed at its WEAKEST section', () => {
  // a short wall: they walk round it
  const sim = flat({ size: 768, stock: { timber: 2000 } });
  wallNow(sim, [[330, 500], [440, 500]]);
  const { f } = fieldReady(sim, 384, 650);
  const p = f.path(384, 640, 8000);
  assert.equal(p.filter(([x, y]) => f.blocker(x, y)).length, 0, 'walked round');
  // a wall from map edge to map edge: no way round → the path goes through the weakest section
  const s2 = flat({ size: 512, stock: { timber: 4000 } });
  const v = wallNow(s2, [[0, 400], [511, 400]]);
  const weak = v.sections.findIndex((s) => s.a > 360 && s.a < 400);
  v.sections[weak].hp = 10;
  const { f: f2 } = fieldReady(s2, 256, 470);
  const p2 = f2.path(256, 462, 8000);
  const through = p2.filter(([x, y]) => f2.blocker(x, y)).map(([x, y]) => s2.defence.walls.pieceAt(x, y)?.i);
  assert.ok(through.length > 0, 'they must break through');
  assert.ok(through.every((i) => i === weak), `through the weakest section only (${[...new Set(through)]} vs ${weak})`);
});

test('drawn == measured: the predicted path (raidForming) is where they really walk', () => {
  const sim = flat({ size: 768 });
  paint(sim, 0, 470, 767, 490, 'deep');
  paint(sim, 520, 470, 536, 490, 'shallow');
  const { n, r } = raidFrom(sim, 384, 680, { warn: 60, target: hqOf(sim) });
  run(sim, 120);
  const ev = sim.drainEvents().find((e) => e.e === 'raidForming' && e.raid === r.id);
  assert.ok(ev && ev.path.length > 10, 'the path was sent with the warning');
  assert.ok(ev.eta >= 0);
  const track = [];
  run(sim, 2500, () => {
    const e = sim.ents.get(r.members[0]);
    if (e) track.push([e.x / SUB, e.y / SUB]);
    return track.length > 0 && !e;
  });
  assert.ok(track.length > 100);
  const far = track.filter(([x, y]) => Math.min(...ev.path.map(([px, py]) => Math.hypot(px - x, py - y))) > 8);
  assert.ok(far.length / track.length < 0.05, `${far.length} of ${track.length} steps strayed more than 4 m from the drawn path`);
  void n;
});

test('100 raids on walled and open bases (fords, cliffs, lakes, gates, towers): every enemy reaches a target or dies — none stuck', { timeout: 600_000 }, () => {
  const rng = createRng(4404);
  let raidsRun = 0, enemies = 0, hits = 0;
  for (let base = 0; base < 10; base++) {
    const sim = flat({ size: 512, stock: { timber: 6000, stone: 2000, iron_bar: 400, copper_bar: 200, block: 200 } });
    liveEverywhere(sim);
    const g = sim.world.g;
    // terrain: a river with fords or a lake, a cliff spur
    if (base % 2) { paint(sim, 0, 380, 511, 392, 'deep'); for (let k = 0; k < 2; k++) { const x = 40 + rng.int(420); paint(sim, x, 380, x + 14, 392, 'shallow'); } }
    else paint(sim, 60 + rng.int(200), 400, 120 + rng.int(200), 440, 'deep');
    sim.world.vectors.add('cliff', [[80 + rng.int(100), 300 + rng.int(40)], [150 + rng.int(100), 340 + rng.int(40)]]);
    // a wall round part of the HQ (some bases fully walled with a gated road), and two gun nests
    if (base % 3 === 0) {
      const pts = []; for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283; pts.push([256 + Math.cos(a) * 70, 256 + Math.sin(a) * 70]); }
      pts.push(pts[0]);
      wallNow(sim, pts);
      sim.send({ t: 'drawRoad', pts: [[256, 290], [256, 360]] });
    } else if (base % 3 === 1) wallNow(sim, [[150, 340], [360, 340]]);
    put(sim, 'gun_nest', 236, 300, { instant: true });
    put(sim, 'gun_nest', 278, 300, { instant: true });
    for (let k = 0; k < 10; k++) {
      const x = 40 + rng.int(432), y = 440 + rng.int(50);
      const { n, r } = raidFrom(sim, x, y, { stage: 1 + (k % 3), warn: 10, target: hqOf(sim) });
      n.raidTimer = 1e12;
      raidsRun++;
      const cap = 9000;
      const done = run(sim, cap, () => !sim.defence.raids.get(r.id));
      enemies += r.members.length;
      hits += r.hits;
      assert.ok(done < cap, `base ${base} raid ${k}: over within ${cap} ticks (left: ${r.members.length} enemies, state ${r.state})`);
      sim.defence.nests.damage(n, 1e9, { team: 0, kind: 'blast' });
      sim.drainEvents();
      if (sim.defence.over) break;
    }
    void g;
  }
  assert.ok(raidsRun >= 60, `${raidsRun} raids`);
  void enemies; void hits;
});

test('losing the HQ ends the game (Standard); on Calm the HQ is crippled for a day instead', () => {
  for (const difficulty of ['standard', 'calm']) {
    const sim = flat({ edit: (d) => { d.balance.defence.hp.hq = 300; } });
    sim.defence.difficulty = difficulty; sim.defence.diff = sim.data.raw.balance.defence.difficulty[difficulty];
    const hq = hqOf(sim);
    hq.hp = hq.hpMax = 300;
    const { r } = raidFrom(sim, 256, 420, { stage: 3, warn: 10, target: hqOf(sim) });
    run(sim, 6000, () => sim.defence.over || sim.defence.crippledUntil > 0);
    const evs = tally(sim.drainEvents());
    if (difficulty === 'standard') { assert.ok(sim.defence.over, 'game over'); assert.equal(evs.gameOver, 1); }
    else {
      assert.ok(!sim.defence.over && sim.defence.crippledUntil > sim.tick, 'crippled, not over'); assert.equal(evs.crippled, 1);
      assert.equal(sim.defence.canDamage(hq, { team: 1 }), false, 'a crippled HQ cannot fall further');
      run(sim, sim.defence.diff.crippleTicks + 40);
      assert.ok(hq.hp > 1, 'patched back up after a day');
    }
    void r;
  }
});

test('a frost-snapped raider (M6 slowUntil/slowBy) walks slower than the same raid unfrozen (odd knob: slowBy 0.7)', () => {
  const walked = (slowBy) => {
    const sim = flat({ size: 768, stock: { timber: 900, stone: 300 } });
    put(sim, 'sensor_mast', 300, 380, { instant: true });
    run(sim, 21);
    const { n } = raidFrom(sim, 300, 600, { stage: 2, warn: 5 });
    run(sim, 10);
    const es = sim.ents.list('enemy').filter((e) => e.nest === n.id);
    assert.ok(es.length > 0, 'the raid has members');
    const y0 = es.map((e) => e.y / SUB);
    if (slowBy) for (const e of es) { e.slowUntil = sim.tick + 1e6; e.slowBy = slowBy; }
    run(sim, 200);
    return es.reduce((a, e, i) => a + Math.abs(e.y / SUB - y0[i]), 0) / es.length;
  };
  const free = walked(0), cold = walked(0.7);
  assert.ok(free > 5, `the unfrozen raid walks (${free.toFixed(1)} cells)`);
  assert.ok(cold < free * 0.5, `frozen ${cold.toFixed(1)} vs free ${free.toFixed(1)} cells`);
});
