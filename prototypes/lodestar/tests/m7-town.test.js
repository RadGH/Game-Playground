// M7 — the town (PLAN M7 tests). Rules, not wording: population never exceeds the beds; with no food the town stops
// growing and then shrinks; raising the Housing level gives EXISTING houses more beds; houses, town services and
// settlers take no damage from enemies (M4's damage rule); smoke over a house lowers morale and moving the smelter
// downwind raises it; work speed IS the morale factor from the data (odd knobs); jobs go to food and water first,
// then nearest a home; nobody arrives sooner than distance ÷ walking speed; a pantry outside the yard ring is filled
// by a porter who walks there; a fire in the crop cuts the farm's output and the farm replants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { flat, put, run, hqOf, hqStock } from './m3-helpers.js';
import { ensureTown } from '../js/sim/town/index.js';
import { townMorale, homeScore, moraleFactor, stepNeedle } from '../js/sim/town/morale.js';
import { assignJobs } from '../js/sim/town/jobs.js';
import { cellsPerTick } from '../js/sim/logistics/paths.js';
import { SUB } from '../js/sim/entities.js';
import { cell } from '../js/world/grid.js';
const tree = (sim, x, y) => sim.world.g.set(x, y, cell(sim.world.M.id.tree, sim.world.M.ambient, 0, 0));

const town = (sim) => ensureTown(sim);
const homes = (sim) => sim.ents.list('building').filter((b) => b.type === 'house' || b.type === 'hq');

test('population never exceeds housing: every home and the whole town stay within their beds', () => {
  const sim = flat({ stock: { timber: 900, stone: 300 }, edit: (d) => { d.balance.town.arriveEvery = 40; d.balance.town.groupMax = 5; d.balance.town.start = { food: 1200, water: 1200 }; } });
  const T = town(sim);
  for (let i = 0; i < 4; i++) put(sim, 'house', 200 + i * 12, 300, { instant: true });
  let maxPop = 0;
  for (let k = 0; k < 6000; k++) {
    sim.step();
    if (k % 20 === 0) {
      let pop = 0, beds = 0;
      for (const b of homes(sim)) { assert.ok((b.residents || 0) <= T.people.bedsOf(b), `home ${b.id} over its beds`); pop += b.residents || 0; beds += T.people.bedsOf(b); }
      assert.ok(pop <= beds);
      maxPop = Math.max(maxPop, pop);
    }
  }
  assert.equal(maxPop, 20 + 4 * sim.data.B.house.beds[0], 'it filled every bed and no more');
  // a house pulled down: its people walk to other beds or leave — never sleep over the beds
  const h = sim.ents.list('building').find((b) => b.type === 'house');
  sim.buildings.demolish(h);
  for (let k = 0; k < 2000; k++) { sim.step(); if (k % 20 === 0) { let pop = 0, beds = 0; for (const b of homes(sim)) { pop += b.residents || 0; beds += T.people.bedsOf(b); } assert.ok(pop <= beds); } }
});

test('no food: the town stops growing, then falls; feeding it again lets it grow', () => {
  const sim = flat({ stock: { timber: 400, stone: 100 }, edit: (d) => { d.balance.town.start = { food: 0, water: 2000 }; d.balance.town.arriveEvery = 40; } });
  const T = town(sim);
  for (let i = 0; i < 3; i++) put(sim, 'house', 200 + i * 12, 300, { instant: true });
  run(sim, 400);
  assert.equal(T.pop, 20, 'nobody came');
  assert.match(T.why, /food/);
  run(sim, 6000);
  assert.ok(T.pop < 20, `people left (pop ${T.pop})`);
  assert.ok(T.left > 0);
  const low = T.pop;
  sim.stores.put(sim.stores.hqPool(), 'food', 2000);
  run(sim, 5000);
  assert.ok(T.pop > low, 'with food they come back');
});

test('raising the Housing level raises the beds of houses built before it (global, not per house); the Town charter row does it', () => {
  const sim = flat({ stock: { timber: 400 } });
  const T = town(sim);
  const h = put(sim, 'house', 220, 300, { instant: true });
  const beds = sim.data.B.house.beds;
  assert.equal(T.people.bedsOf(h), beds[0]);
  sim.levels.house = 2;
  assert.equal(T.people.bedsOf(h), beds[1]);
  sim.levels.house = 1;
  // the research row: produce its food and the level goes up for every house
  const row = Object.values(sim.data.NODE).find((n) => n.levels?.house);
  sim.produced.food = row.needs.produced.food;
  run(sim, 60);
  assert.equal(sim.levels.house, row.levels.house);
  assert.equal(T.people.bedsOf(h), beds[row.levels.house - 1]);
  assert.ok(sim.drainEvents().some((e) => e.e === 'levelUp' && e.kind === 'house'));
});

test('damage rule: houses, farms, wells, fisheries, the Commons, lamp posts and walking settlers take zero damage from enemies', async (t) => {
  let rule = null;
  try { rule = await import('../js/sim/defence/targets.js'); } catch { /* M4's damage rule has not landed in this tree */ }
  if (!rule) { t.skip('M4 js/sim/defence/targets.js is not here yet'); return; }
  const { canDamage, RULE } = rule;
  const sim = flat({ stock: { timber: 400, stone: 100 }, edit: (d) => { d.balance.town.arriveEvery = 20; } });
  town(sim);
  const rows = sim.data.raw.buildings.list.filter((b) => ['house', 'farm', 'fishery', 'well', 'commons', 'lamp_post'].includes(b.id));
  assert.equal(rows.length, 6);
  for (const r of rows) {
    assert.equal(r.tag, 'town', `${r.id} is a town row`);
    assert.ok(!RULE.enemy.has(r.tag));
    const b = { kind: 'building', type: r.id, built: 1 };
    assert.equal(canDamage(sim, b, { team: 1 }), false, `${r.id} cannot be hurt by enemies`);
  }
  put(sim, 'house', 220, 300, { instant: true });
  let m = null;
  for (let k = 0; k < 600 && !m; k++) { sim.step(); m = sim.ents.list('migrant')[0]; }
  assert.ok(m, 'a group of settlers is on the road');
  assert.equal(canDamage(sim, m, { team: 1 }), false, 'settlers are never attacked');
});

test('smoke over a house lowers morale; the same smelter downwind of the houses does not', () => {
  const scoreWith = (dx) => {
    const sim = flat({ size: 512, hq: [90, 90], stock: { timber: 400, stone: 300 }, edit: (d) => { d.balance.town.morale.rate = 1; } });
    sim.world.setWind(0, 2); // blowing toward +x
    const T = town(sim);
    const h = put(sim, 'house', 300, 300, { instant: true });
    h.residents = 6;
    const sm = put(sim, 'smelter', 300 + dx, 300, { instant: true });
    sm.store = { copper_ore: 24, coal: 8 };
    sim.ents.get(sm.id).keep = { copper_bar: null };
    let smoky = 0, n = 0, sumTarget = 0;
    for (let k = 0; k < 1500; k++) {
      sim.step();
      if (k > 300 && k % 20 === 13) { const s = T.homeAt(h.id); smoky += s.smoky ? 1 : 0; n++; sumTarget += T.target; }
    }
    assert.ok(sm.made > 0 || sm.batch, 'the smelter ran');
    return { smoky: smoky / n, target: sumTarget / n };
  };
  const upwind = scoreWith(-24), downwind = scoreWith(24);
  assert.ok(upwind.smoky > 0.3, `smoke hangs over the house with the smelter upwind (${upwind.smoky})`);
  assert.equal(downwind.smoky, 0, 'downwind, the smoke blows away from the houses');
  assert.ok(downwind.target > upwind.target, `morale is higher with the smelter downwind (${downwind.target} > ${upwind.target})`);
});

test('work speed equals the morale factor from the data (odd knobs low 0.37, high 1.43)', () => {
  const sim = flat({ stock: { timber: 400 }, edit: (d) => { d.balance.town.morale.low = 0.37; d.balance.town.morale.high = 1.43; d.balance.town.morale.rate = 0.013; } });
  const T = town(sim);
  for (let x = 290; x < 310; x++) tree(sim, x, 272); // something to cut
  const lum = put(sim, 'lumber', 300, 256, { instant: true });
  run(sim, 200);
  assert.equal(lum.workers, sim.data.B.lumber.jobs, 'fully staffed');
  for (let i = 0; i < 5; i++) {
    run(sim, 37);
    assert.ok(Math.abs(sim.hooks.workFactor(lum) - (0.37 + (1.43 - 0.37) * T.morale)) < 1e-12);
    assert.ok(Math.abs(T.factor - moraleFactor(T.morale, sim.data.balance.town)) < 1e-12);
  }
  // builders (a site, or a road crew) work at the morale factor too
  assert.equal(sim.hooks.workFactor(null), T.factor);
  // the needle never moves more than `rate` a town step
  assert.equal(stepNeedle(0.5, 0.9, 0.013), 0.513);
  assert.equal(stepNeedle(0.5, 0.505, 0.013), 0.505);
  // half staffed = half speed
  lum.workers = 2; assert.ok(Math.abs(sim.hooks.workFactor(lum) - 0.5 * T.factor) < 1e-12);
});

test('morale: each input is its weight; a home with everything but the Commons scores 1 − the Commons weight', () => {
  const cfg = flat({ size: 128, hq: [64, 64] }).data.balance.town;
  const all = { food: true, water: true, commons: true, light: true, safety: true };
  assert.equal(homeScore(all, false, cfg), 1);
  for (const k of Object.keys(all)) assert.ok(Math.abs(homeScore({ ...all, [k]: false }, false, cfg) - (1 - cfg.morale.weights[k])) < 1e-12, k);
  assert.ok(Math.abs(homeScore(all, true, cfg) - (1 - cfg.smokePenalty)) < 1e-12);
  const m = townMorale([{ residents: 3, ok: all, smoky: false }, { residents: 1, ok: { ...all, food: false }, smoky: false }], cfg);
  assert.ok(Math.abs(m.target - (3 + (1 - cfg.morale.weights.food)) / 4) < 1e-12);
  assert.equal(m.lamps.food, 0.25);
  assert.equal(m.lamps.water, 0);
});

test('jobs: food and water first, then nearest a home; nobody at all lights INPUT "no workers"', () => {
  // pure rule
  const list = [{ b: { id: 1 }, jobs: 4, first: false, d2: 100 }, { b: { id: 2 }, jobs: 4, first: false, d2: 10 }, { b: { id: 3 }, jobs: 4, first: true, d2: 9999 }];
  assignJobs(list, 6);
  assert.deepEqual(list.map((x) => [x.b.id, x.got]), [[3, 4], [2, 2], [1, 0]]);
  // in the sim: 20 people, 3 camps + a farm = 16 jobs + 4 → the far camp is short
  const sim = flat({ stock: { stone: 200 }, edit: (d) => { d.balance.town.startPop = 9; } }); // no timber: the lumber camps want to work
  const T = town(sim);
  for (const cx of [300, 420]) for (let x = cx - 8; x < cx + 8; x++) tree(sim, x, 272);
  const near = put(sim, 'lumber', 300, 256, { instant: true });
  const far = put(sim, 'lumber', 420, 256, { instant: true });
  const farm = put(sim, 'farm', 150, 380, { instant: true });
  run(sim, 200);
  assert.equal(T.pop, 9);
  assert.equal(farm.workers, 4, 'the farm (food) is staffed first though it is furthest');
  assert.equal(near.workers, 4);
  assert.equal(far.workers, 1);
  T.draft(1);
  run(sim, 40);
  assert.equal(far.workers, 0, 'a drafted person leaves their job');
  assert.equal(far.lamps.input, 'no workers');
  assert.equal(sim.hooks.workFactor(far), 0, 'nobody there, nothing made');
  T.release(1);
  run(sim, 40);
  assert.equal(far.workers, 1);
  assert.equal(far.lamps.input, null);
});

test('settlers walk in from the map edge: nobody arrives sooner than distance ÷ walking speed', () => {
  const sim = flat({ stock: { timber: 400 }, edit: (d) => { d.balance.town.arriveEvery = 20; } });
  const T = town(sim);
  const h = put(sim, 'house', 220, 300, { instant: true });
  const seen = new Map();
  let arrivedAt = null;
  for (let k = 0; k < 8000 && arrivedAt === null; k++) {
    sim.step();
    for (const m of sim.ents.list('migrant')) if (!seen.has(m.id)) seen.set(m.id, { tick: sim.tick, x: m.x / SUB, y: m.y / SUB });
    if ((h.residents || 0) > 0) arrivedAt = sim.tick;
  }
  assert.ok(arrivedAt, 'someone moved in');
  const first = [...seen.values()][0];
  const g = sim.world.g;
  assert.ok(first.x < 2 || first.y < 2 || first.x > g.W - 2 || first.y > g.H - 2, 'they set out from the edge of the map');
  const dist = Math.hypot(first.x - (h.door[0] + 0.5), first.y - (h.door[1] + 0.5));
  const v = sim.data.V.migrant;
  assert.ok(arrivedAt - first.tick >= dist / (cellsPerTick(v) * v.road) - 1, `walked ${arrivedAt - first.tick} ticks for ${dist.toFixed(0)} cells`);
  assert.ok(T.pop > 20);
});

test('a house outside every yard ring keeps a pantry the porters fill by walking there; its people eat from it', () => {
  const sim = flat({ stock: { timber: 400 }, edit: (d) => { d.balance.town.arriveEvery = 20; } });
  const T = town(sim);
  const h = put(sim, 'house', 256, 400, { instant: true }); // 144 cells from the HQ: outside its 64-cell ring
  assert.ok(sim.stores.poolOf(h.id).own, 'the house is its own pool');
  run(sim, 4000);
  assert.ok(h.residents > 0);
  const hauls = sim.deliveries.filter((d) => d.res === 'food' || d.res === 'water');
  assert.ok(hauls.length > 0, 'food or water was carried to the house');
  const v = sim.data.V.porter;
  for (const d of hauls) assert.ok(d.at - d.loadedAt >= Math.hypot(d.to[0] - d.from[0], d.to[1] - d.from[1]) / (cellsPerTick(v) * v.road) - 1, 'not faster than walking');
  assert.ok(sim.consumed.food > 0);
  assert.equal(h.fed, true);
  void T; void hqOf; void hqStock;
});

test('the farm field burns: fire in the crop cuts the farm\'s output share, and the farm replants', () => {
  const sim = flat({ stock: { timber: 400 } });
  town(sim);
  const f = put(sim, 'farm', 300, 340, { instant: true });
  run(sim, 100);
  assert.equal(f.cropShare, 1);
  run(sim, 2000, () => f.stage === 2); // ripe (dry) crop
  assert.equal(f.stage, 2);
  const ripe = sim.world.M.id.crop_ripe;
  assert.equal(sim.world.g.cells[sim.world.g.idx(f.fp.x0 + 14, f.fp.y0 + 10)] & 255, ripe, 'the field is drawn ripe');
  sim.world.igniteArea(f.fp.x0 + 14, f.fp.y0 + 10, 4);
  let low = 1;
  for (let k = 0; k < 900; k++) { sim.step(); if (f.cropShare < low) low = f.cropShare; }
  assert.ok(low < 0.95, `the fire took some of the field (${low})`);
  const before = sim.hooks.workFactor(f);
  void before;
  run(sim, 3000);
  assert.equal(f.cropShare, 1, 'replanted');
});

test('a fishery must stand on a bank; the SETTLERS switch closes the road; same seed = same town', () => {
  const sim = flat({ stock: { timber: 400 } });
  town(sim);
  const dry = sim.buildings.canPlace('fishery', 300, 300);
  assert.equal(dry.ok, false);
  assert.match(dry.why, /water/);
  for (let y = 330; y < 360; y++) for (let x = 280; x < 330; x++) sim.world.g.set(x, y, sim.world.M.id.shallow);
  sim.routeVer++;
  assert.equal(sim.buildings.canPlace('fishery', 300, 322).ok, true);
  // settlers switch
  const r = sim.send({ t: 'setTown', settlers: false });
  assert.equal(r.ok, true);
  put(sim, 'house', 220, 280, { instant: true });
  run(sim, 2000);
  assert.equal(sim.town.pop, 20);
  assert.match(sim.town.why, /closed/);
  // determinism
  const go = () => { const s = flat({ stock: { timber: 400 }, edit: (d) => { d.balance.town.arriveEvery = 30; } }); town(s); put(s, 'house', 220, 300, { instant: true }); put(s, 'farm', 300, 340, { instant: true }); run(s, 3000); return s.hash(); };
  assert.equal(go(), go());
});
