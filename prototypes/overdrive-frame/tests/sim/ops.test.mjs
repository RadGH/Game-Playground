// Round 3 mission types and the campaign: masts get planted by standing on them, the data core is carried home (and
// dropped when its carrier goes down), convoy trucks drive out and count as escaped, escort trucks arrive and can be
// lost, the orbital drop steers and lands with a shockwave, the hunt target is placed far away; the campaign frees
// districts in order and every contract template builds a real, not-instantly-finished mission.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { mechStats, weaponSpec, partsIndex } from '../../js/sim/loadout.js';
import { makeMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { makeRng } from '../../js/sim/rng.js';
import { districtStates, storyList, contractsFor, makeContract, applyCampaign, licenceOf } from '../../js/sim/campaign.js';
import { starterBuild } from './balance-fixtures.mjs';
import { aceKinds } from '../../js/sim/ace.js';

const ROOT = new URL('../../', import.meta.url);
const J = p => JSON.parse(readFileSync(new URL(p, ROOT)));
const MISSIONS = J('data/missions.json').missions, CAMP = J('data/campaign.json'), MAKERS = J('../../mechkit/data/makers.json').makers;
const PARTS = J('../../mechkit/data/parts.json'), P = partsIndex(PARTS);
const T = makeTuning(J('data/tuning.json'));
const KINDS = J('data/enemies.json'); delete KINDS._doc;
Object.assign(KINDS, aceKinds(J('data/aces.json'), P));     // the page and the server merge these too (aces + round 5 line frames)
const M = id => MISSIONS.find(m => m.id === id);

function mission(m, { noWaves = false } = {}) {
  const def = buildMissionDef(noWaves ? { ...m, waves: [] } : m);
  const b = starterBuild(PARTS, 'brannoch'), st = mechStats(b, P);
  const mech = makeMech({ id: 'm1', x: 0, z: 0, stats: st, weapons: b.weapons.map((w, i) => w && arm(weaponSpec(P[w], null, st), i)).filter(Boolean) });
  mech.hp = mech.hpMax = 1e7;
  const S = createMission(def, { kinds: KINDS, T, players: [{ id: 'p1', mech }], seed: 5 });
  return { S, mech, step: (sec, inp = () => ({})) => { const ev = []; for (let t = 0; t < 30 * sec && !S.result; t++) ev.push(...stepMission(S, { p1: inp(S, mech) }, 1 / 30).map(e => ({ ...e }))); return ev; } };
}

test('sabotage: standing on each mast plants it; leaving early does not', () => {
  const { S, mech, step } = mission(M('m05-dead-air'), { noWaves: true });
  step(5);
  assert.equal(S.ops.plants.length, 4);
  const st = S.def.start[0];
  for (const p of S.ops.plants) assert.ok(Math.hypot(p.x - st.x, p.z - st.z) > 8, 'masts are away from the drop point');
  const o = S.objectives.find(x => x.type === 'plant');
  mech.x = S.ops.plants[0].x; mech.z = S.ops.plants[0].z; step(1.5); mech.x = st.x; mech.z = st.z; step(0.2);
  assert.equal(o.progress, 0, 'half a plant is not a plant');
  for (const p of S.ops.plants) { mech.x = p.x; mech.z = p.z; step(3.4); }
  assert.ok(o.done, `planted ${o.progress}`);
  assert.equal(S.phase, 'extract');
});

test('recovery: pick up the core, carry it to the dropship; it drops when the carrier goes down', () => {
  const tpl = CAMP.contracts.find(t => t.type === 'salvage'), d = CAMP.districts.find(x => x.id === 'glasswell');
  const m = makeContract(makeRng(3), CAMP, MAKERS, d, tpl, 0, 0);
  const { S, mech, step } = mission(m, { noWaves: true });
  step(5);
  const c = S.ops.core; assert.ok(c);
  mech.x = c.x; mech.z = c.z; step(1.6);
  assert.equal(c.carrier, mech.id);
  mech.hp = 0; mech.down = true; step(0.2);
  assert.equal(c.carrier, null, 'dropped');
  mech.down = false; mech.hp = 1e7; step(1.6);
  assert.equal(c.carrier, mech.id);
  mech.x = S.def.extract.x; mech.z = S.def.extract.z; step(0.5);
  assert.ok(c.home); assert.ok(S.objectives.find(o => o.type === 'carry').done);
});

test('convoy raid: trucks drive to the far side; stopping enough wins it, too many escaping loses it', () => {
  const a = mission(M('m04-cold-cargo'), { noWaves: true });
  a.step(30);
  const trucks = a.S.ops.convoyUnits; assert.ok(trucks.length >= 2, 'trucks rolling');
  const t0 = { x: trucks[0].x, z: trucks[0].z }; a.step(3);
  assert.ok(Math.hypot(trucks[0].x - t0.x, trucks[0].z - t0.z) > 1, 'they move');
  for (let i = 0; i < 60; i++) { for (const e of a.S.ops.convoyUnits) if (!e.dead) a.S.killEnemy(e, 'm1'); a.step(1); }
  const o = a.S.objectives.find(x => x.type === 'intercept');
  // let them all through instead: the raid fails
  const b = mission(M('m04-cold-cargo'), { noWaves: true });
  b.mech.x = 1; b.mech.z = 1; b.step(240);
  assert.ok(b.S.ops.escaped >= 3, `escaped ${b.S.ops.escaped}`);
  assert.equal(b.S.phase, 'failed');
  assert.ok(o.done, `stopped ${o.progress}`);
});

test('escort: trucks cross the district and arrive; losing too many fails it', () => {
  const a = mission(M('m06-last-bus'), { noWaves: true });
  a.step(150);
  assert.equal(a.S.allies.length, 4);
  assert.ok(a.S.ops.arrived >= 3, `arrived ${a.S.ops.arrived}`);
  const b = mission(M('m06-last-bus'), { noWaves: true });
  b.step(25);
  for (const t of b.S.allies) b.S.hurtPlayer(t, 1e7, 'kinetic', null);
  b.step(1);
  assert.equal(b.S.phase, 'failed');
});

test('enemies go for the escort trucks when they are nearer than a mech', () => {
  const a = mission(M('m06-last-bus'));
  a.mech.x = 1; a.mech.z = 1; a.step(60);
  const hits = a.S.allies.reduce((s, t) => s + (t.hpMax - t.hp), 0);
  assert.ok(hits > 0, 'the swarm attacked the trucks');
});

test('orbital drop: steer while falling, land with a shockwave', () => {
  const { S, mech, step } = mission(M('m08-long-fall'));
  const x0 = mech.x;
  step(2, () => ({ mx: 1, mz: 0 }));
  assert.ok(mech.x > x0 + 5, 'steered');
  const ev = step(6);
  assert.ok(ev.some(e => e.type === 'orbitalLand'));
  assert.ok(S.ops.landed);
});

test('hunt: the marked target is placed far from the drop and killing it is the objective', () => {
  const tpl = CAMP.contracts.find(t => t.type === 'hunt'), d = CAMP.districts.find(x => x.id === 'kettle');
  const m = makeContract(makeRng(9), CAMP, MAKERS, d, tpl, 0, 0);
  const { S, step } = mission(m, { noWaves: true });
  const tgt = S.enemies.find(e => e.tag === 'target'); assert.ok(tgt);
  const st = S.def.start[0]; assert.ok(Math.hypot(tgt.x - st.x, tgt.z - st.z) > 8);
  step(5); S.killEnemy(tgt, 'm1'); step(0.2);
  assert.ok(S.objectives.find(o => o.id === 'hunt').done);
});

test('campaign: districts free in order, contracts only in reached districts, same board until a mission is flown', () => {
  const save = { grades: {}, played: 0 };
  const city = list => list.filter(d => d.region === 'city'), out = list => list.filter(d => d.region === 'outskirts');
  let st = districtStates(save, CAMP);
  assert.deepEqual(city(st).filter(d => d.storyOpen).map(d => d.id), ['glasswell']);
  assert.ok(city(st).filter(d => d.reached).every(d => d.id === 'glasswell'));
  // the outskirts (round 6): Pinewatch is open from the start, the next area only once it is freed — never via the city
  assert.deepEqual(out(st).filter(d => d.reached).map(d => d.id), ['pinewatch']);
  save.grades['m01-drop-zone'] = 'B';
  st = districtStates(save, CAMP);
  assert.deepEqual(city(st).filter(d => d.storyOpen).map(d => d.id).sort(), ['kettle', 'linden']);
  assert.deepEqual(out(st).filter(d => d.reached).map(d => d.id), ['pinewatch']);
  assert.ok(districtStates({ grades: { 'm13-pinewatch': 'B' } }, CAMP).find(d => d.id === 'redmesa').reached, 'freeing Pinewatch opens Red Mesa');
  const a = contractsFor(save, CAMP, MAKERS), b = contractsFor(save, CAMP, MAKERS);
  assert.deepEqual(a.map(c => c.id), b.map(c => c.id));
  const reached = new Set(st.filter(d => d.reached).map(d => d.id));
  for (const c of a) assert.ok(reached.has(c.district), c.district);
  assert.notDeepEqual(contractsFor({ ...save, played: 1 }, CAMP, MAKERS).map(c => c.name), a.map(c => c.name));
  // the whole chain: every story mission that exists can be reached
  const all = { grades: {}, played: 0 };
  for (let i = 0; i < 12; i++) for (const x of storyList(all, CAMP, MISSIONS)) if (x.open) all.grades[x.mission.id] = 'A';
  for (const x of storyList(all, CAMP, MISSIONS)) assert.ok(x.done, x.mission.id);
});

test('every contract template builds a mission that runs and is not won by idling', () => {
  for (const tpl of CAMP.contracts) for (const did of ['glasswell', 'saltmarsh', 'spindle', 'crown']) {
    const d = CAMP.districts.find(x => x.id === did); if (tpl.only && tpl.only !== d.held && d.held !== 'both') continue;
    const m = makeContract(makeRng(tpl.type.length * 31 + did.length), CAMP, MAKERS, d, tpl, 0, 0);
    for (const w of m.waves) assert.ok(KINDS[w.kind], w.kind);
    const { S, step } = mission(m);
    step(20);
    assert.notEqual(S.phase, 'won', `${tpl.type} in ${did} won by idling`);
  }
});

test('reputation: contracts earn their client reputation; licences rise with it', () => {
  const save = {};
  applyCampaign(save, { contract: true, client: 'calyx', district: 'linden' }, { won: true, pay: 8000 });
  assert.equal(save.rep.calyx, 4000); assert.equal(save.cleanup.linden, 1);
  assert.equal(licenceOf(save, CAMP, 'calyx').level, 1); assert.equal(licenceOf(save, CAMP, 'brannoch').level, 0);
  applyCampaign(save, { contract: true, client: 'calyx', district: 'linden' }, { won: false, pay: 0 });
  assert.equal(save.rep.calyx, 4000, 'a lost contract earns nothing');
});
