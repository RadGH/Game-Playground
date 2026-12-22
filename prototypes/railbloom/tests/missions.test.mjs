// "Take the wheel": the mission board made from a real (scripted) town, and the rewards the host pays.
//   node --test prototypes/railbloom/tests/missions.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, prepareData } from '../js/sim/sim.js';
import { BST, DAYS_PER_MONTH } from '../js/sim/consts.js';
import { N } from '../js/sim/worldgen.js';
import { startFire } from '../js/sim/growth.js';
import { missionReward, MISSION_PAY } from '../js/sim/missions.js';
import { makeMissions, MISSION_KINDS, nearestRoad, roadField, compass } from '../js/drive/missions.js';
import { scriptTown } from '../tools/play-town.mjs';
import { loadData, loadTuning } from './setup.mjs';

const T = loadTuning();
const data = loadData(), D = prepareData(data);
// one grown town, shared by the tests (a few seconds of sim)
const sim = createSim({ data, tuning: T, opts: { seed: 3, kind: 'valley' } });
scriptTown(sim);
for (let d = 0; d < 420; d++) sim.day();
const S = sim.S;
const inMap = s => s.x > 0 && s.z > 0 && s.x < N && s.z < N && isFinite(s.x) && isFinite(s.z);

test('the town grew enough to drive in', () => {
  assert.ok(S.towns.length >= 1 && S.towns[0].pop > 200, `pop ${S.towns[0]?.pop}`);
  assert.ok(Object.keys(S.buildings).length > 20);
});

test('the board offers up to 3 missions of different kinds, each one complete and inside the map', () => {
  const { offers } = makeMissions(S, T, { D });
  assert.ok(offers.length >= 2, `offers: ${offers.map(o => o.kind)}`);
  assert.ok(offers.length <= 3);
  assert.equal(new Set(offers.map(o => o.kind)).size, offers.length, 'no kind twice');
  for (const o of offers) {
    assert.ok(MISSION_KINDS[o.kind], o.kind);
    assert.equal(o.vehicle, MISSION_KINDS[o.kind].vehicle);
    assert.ok(o.goal.length > 20 && !/undefined|NaN/.test(o.goal), `goal: ${o.goal}`);
    assert.ok(inMap(o.start), `${o.kind} start`);
    assert.ok(o.steps.length >= 1 && o.steps.every(inMap), `${o.kind} steps`);
    assert.ok(o.par[0] < o.par[1] && o.par[1] < o.limit, `${o.kind} times ${o.par} / ${o.limit}`);
    assert.ok(o.reward[3].money > o.reward[2].money && o.reward[2].money > o.reward[1].money, `${o.kind} rewards by medal`);
    assert.deepEqual(o.reward[3], missionReward(T, o.kind, 3), 'the board shows what the host pays');
    assert.ok(o.id.startsWith(`m${Math.floor(S.day / DAYS_PER_MONTH)}-`));
  }
});

test('same city + same month = same board; another month rolls again', () => {
  const a = makeMissions(S, T, { D }), b = makeMissions(S, T, { D });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const ids = new Set();
  for (let m = 0; m < 6; m++) for (const o of makeMissions(S, T, { D, month: 40 + m }).offers) ids.add(o.id);
  assert.ok(ids.size >= 12, 'new ids every month');
});

test('every kind but fire can be made from this town', () => {
  const seen = new Set();
  for (let m = 0; m < 30; m++) for (const o of makeMissions(S, T, { D, month: m, max: 6 }).offers) seen.add(o.kind);
  for (const k of ['delivery', 'mayor', 'survey', 'rescue']) assert.ok(seen.has(k), `${k} offered (seen ${[...seen]})`);
});

test('inspect targets the lowest land value building with no power or water, on the street in front of it', () => {
  // cut the water off one building far from the towers by marking its tile dry
  const b = Object.values(S.buildings).find(x => !x.civic && x.s === BST.OK);
  const i = b.z * N + b.x, keep = S.util[i];
  S.util[i] = keep & ~2;
  const lvKeep = S.maps.lv[i]; S.maps.lv[i] = 0;
  try {
    const o = makeMissions(S, T, { D, max: 6, month: 7 }).offers.find(x => x.kind === 'inspect') || makeMissions(S, T, { D, max: 6, month: 8 }).offers.find(x => x.kind === 'inspect');
    assert.ok(o, 'inspect offered');
    assert.equal(o.building, b.id);
    assert.match(o.goal, /no water/);
    assert.ok(Math.hypot(o.steps[0].x - (b.x + b.w / 2), o.steps[0].z - (b.z + b.d / 2)) < 6, 'the spot is beside it');
    assert.equal(o.steps[0].type, 'hold');
  } finally { S.util[i] = keep; S.maps.lv[i] = lvKeep; }
});

test('a fire is offered first, at the burning building, with a water spot to scoop from', () => {
  const b = Object.values(S.buildings).filter(x => !x.civic && x.s === BST.OK).sort((p, q) => q.w * q.d - p.w * p.d)[0];
  startFire(S, b);
  const { offers } = makeMissions(S, T, { D });
  const o = offers[0];
  assert.equal(o.kind, 'fire');
  assert.equal(o.vehicle, 'heli');
  assert.equal(o.building, b.id);
  const s = o.steps[0];
  assert.equal(s.type, 'fire');
  assert.ok(s.need >= 1);
  assert.ok(S.world.water[Math.floor(s.wz) * N + Math.floor(s.wx)], 'the scoop spot is water');
  // the host's reward puts it out
  const r = sim.command('p1', { type: 'mission', id: o.id, kind: 'fire', medal: 3, building: b.id, x: o.x, z: o.z, town: o.town });
  assert.ok(r.ok && r.money === missionReward(T, 'fire', 3).money, JSON.stringify(r));
  assert.notEqual(S.buildings[b.id].s, BST.FIRE, 'the fire is out');
  assert.ok(!makeMissions(S, T, { D }).offers.some(x => x.kind === 'fire' && x.building === b.id), 'that fire is no longer offered');
});

test('traffic reports hover over the worst traffic tiles, apart from each other', () => {
  const tr = S.maps.traffic, keep = tr.slice();
  const road = []; for (let i = 0; i < tr.length; i++) if (S.road[i]) road.push(i);
  tr.fill(0); for (const [k, v] of [[0, 250], [Math.floor(road.length / 2), 240], [road.length - 1, 230], [1, 249]]) tr[road[k]] = v;
  try {
    let o = null;
    for (let m = 0; m < 30 && !o; m++) o = makeMissions(S, T, { D, month: m, max: 6 }).offers.find(x => x.kind === 'traffic');
    assert.ok(o, 'offered');
    assert.ok(o.steps.length >= 2 && o.steps.every(s => s.type === 'hover' && s.t === 4));
    const tiles = o.steps.map(s => Math.floor(s.z) * N + Math.floor(s.x));
    assert.ok(tiles.includes(road[0]) && tiles.every(i => tr[i] >= 230), 'the worst ones');
    for (let a = 0; a < o.steps.length; a++) for (let c = a + 1; c < o.steps.length; c++) assert.ok(Math.hypot(o.steps[a].x - o.steps[c].x, o.steps[a].z - o.steps[c].z) >= 8);
  } finally { tr.set(keep); }
});

test('delivery checkpoints lie on the road route from the factory to the shop', () => {
  let o = null;
  for (let m = 0; m < 30 && !o; m++) o = makeMissions(S, T, { D, month: m, max: 6 }).offers.find(x => x.kind === 'delivery');
  assert.ok(o);
  const f = roadField(S, o.start.x, o.start.z);
  for (const s of o.steps) assert.ok(isFinite(f.d[Math.floor(s.z) * N + Math.floor(s.x)]), 'reachable by road');
  assert.ok(o.steps.filter(s => s.type === 'reach').length >= 2);
});

test('helpers: nearest road, compass', () => {
  const t = S.towns[0], r = nearestRoad(S, t.hall[0], t.hall[1]);
  assert.ok(r && S.road[Math.floor(r.z) * N + Math.floor(r.x)]);
  assert.equal(compass([10, 10], [10, 0]), 'north');
  assert.equal(compass([10, 10], [20, 10]), 'east');
  assert.equal(compass([10, 10], [0, 20]), 'south-west');
});

test('rewards: gold > silver > bronze; a repeat pays only the step up; research for surveys; checks', () => {
  for (const k of Object.keys(MISSION_PAY)) { const [b, s, g] = [1, 2, 3].map(m => missionReward(T, k, m)); assert.ok(g.money > s.money && s.money > b.money && b.money > 0, k); }
  assert.ok(missionReward(T, 'survey', 3).research > missionReward(T, 'inspect', 3).research * 5);
  const money = () => sim.purse('p1');
  const m0 = money(), r0 = S.research;
  const a = sim.command('p1', { type: 'mission', id: 'm99-survey', kind: 'survey', medal: 1 });
  assert.ok(a.ok && a.money === missionReward(T, 'survey', 1).money);
  assert.equal(money(), m0 + a.money);
  assert.equal(S.research, r0 + missionReward(T, 'survey', 1).research);
  const again = sim.command('p1', { type: 'mission', id: 'm99-survey', kind: 'survey', medal: 1 });
  assert.ok(again.ok && again.money === 0 && /already/.test(again.why));
  const better = sim.command('p1', { type: 'mission', id: 'm99-survey', kind: 'survey', medal: 3 });
  assert.equal(better.money, missionReward(T, 'survey', 3).money - missionReward(T, 'survey', 1).money);
  assert.equal(money(), m0 + missionReward(T, 'survey', 3).money);
  assert.equal(sim.command('p1', { type: 'mission', id: 'x', kind: 'joyride', medal: 3 }).ok, false);
  assert.equal(sim.command('p1', { type: 'mission', id: 'x', kind: 'inspect', medal: 0 }).ok, false);
  assert.equal(sim.command('p1', { type: 'mission', id: 'x', kind: 'inspect', medal: 7 }).ok, false);
  assert.equal(sim.command('p1', { type: 'mission', kind: 'inspect', medal: 2 }).ok, false);
});

test('a month pays at most missionsPerMonth missions; a new month pays again', () => {
  const before = sim.purse('p1');
  let paid = 0;
  for (let k = 0; k < T.missionsPerMonth + 5; k++) { const r = sim.command('p1', { type: 'mission', id: `cap-${k}`, kind: 'inspect', medal: 3 }); if (r.money > 0) paid++; }
  assert.ok(paid <= T.missionsPerMonth);
  assert.ok(sim.purse('p1') > before);
  for (let d = 0; d < DAYS_PER_MONTH; d++) sim.day();
  const r = sim.command('p1', { type: 'mission', id: 'cap-next', kind: 'inspect', medal: 3 });
  assert.ok(r.money > 0, 'paid in the new month');
});

test('mission records survive a save and load', async () => {
  const { loadState } = await import('../js/sim/state.js');
  const saved = JSON.parse(JSON.stringify(sim.save()));
  const sim2 = createSim({ data, tuning: T, state: loadState(saved) });
  const r = sim2.command('p1', { type: 'mission', id: 'm99-survey', kind: 'survey', medal: 3 });
  assert.equal(r.money, 0, 'gold already earned before the save');
});
