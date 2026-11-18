// Long missions (round 5): a mission in stages moves on when a stage's required objectives are done (its waves start
// then), keeps a checkpoint (city damage, loot, score), a lost run reports it, and a new run from the checkpoint starts
// at that stage with the city and the loot as they were — the same on the co-op server and in every browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { mechStats, weaponSpec, partsIndex } from '../../js/sim/loadout.js';
import { makeMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { storyList } from '../../js/sim/campaign.js';
import { starterBuild } from './balance-fixtures.mjs';

const ROOT = new URL('../../', import.meta.url);
const J = p => JSON.parse(readFileSync(new URL(p, ROOT)));
const PARTS = J('../../mechkit/data/parts.json'), P = partsIndex(PARTS);
const T = makeTuning(J('data/tuning.json'));
const KINDS = J('data/enemies.json'); delete KINDS._doc;
const MISSIONS = J('data/missions.json').missions, CAMP = J('data/campaign.json');
const M12 = MISSIONS.find(m => m.id === 'm12-long-night');

function run(checkpoint = null) {
  const b = starterBuild(PARTS, 'brannoch'), st = mechStats(b, P);
  const mech = makeMech({ id: 'm1', x: 0, z: 0, stats: st, weapons: b.weapons.map((w, i) => w && arm(weaponSpec(P[w], null, st), i)).filter(Boolean) });
  mech.hp = mech.hpMax = 1e7;
  const S = createMission(buildMissionDef(M12), { kinds: KINDS, T, players: [{ id: 'p1', mech }], seed: 12, checkpoint });
  const ev = [];
  const step = sec => { for (let t = 0; t < 30 * sec && !S.result; t++) ev.push(...stepMission(S, { p1: {} }, 1 / 30).map(e => ({ ...e }))); };
  return { S, mech, step, ev };
}
const finishStage = S => { for (const o of S.objectives) if (!o.optional) { o.done = true; } };

test('the long mission comes in three parts, each with its own objectives', () => {
  const def = buildMissionDef(M12);
  assert.equal(def.stages.length, 3);
  assert.equal(def.objectives, def.stages[0].objectives);
  for (const st of def.stages.slice(1)) assert.ok(st.objectives.some(o => !o.optional), st.label);
  assert.ok(def.stages[1].objectives.find(o => o.type === 'destroy').lots.length === 3, 'gun towers picked from the map');
  assert.ok(M12.length === 'long' && M12.par.time >= 900, '15+ minutes');
});

test('finishing a part starts the next one (its waves count from then) and keeps a checkpoint', () => {
  const { S, step, ev } = run();
  step(6);
  assert.ok(ev.some(e => e.type === 'stage' && e.stage === 0), 'says which part it is');
  const lot = S.world.lots.find(l => l.recipe && l.solid); lot.hp = lot.hpMax * 0.5; lot.stage = 1;
  S.players[0].mats.scrap = 17; S.players[0].loot.push({ tier: 3, seed: 5 });
  finishStage(S); step(0.2);
  assert.equal(S.stage, 1);
  assert.equal(S.phase, 'fight', 'not extract yet');
  assert.ok(S.objectives.some(o => o.id === 'guns'));
  const t0 = S.time, w = S.waves.find(x => x.kind === 'artillery');
  assert.ok(w && w.at >= t0, 'the new part\'s waves start from now');
  assert.ok(ev.some(e => e.type === 'checkpoint' && e.stage === 1));
  const cp = S.checkpoint; assert.equal(cp.stage, 1); assert.equal(cp.players[0].mats.scrap, 17); assert.equal(cp.players[0].loot.length, 1);
  assert.equal(cp.world[lot.i][1], 1, 'the city damage is in it');
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(cp)), 'plain data');
  // the last part: nests placed, then extraction
  finishStage(S); step(0.2);
  assert.equal(S.stage, 2); assert.ok(S.enemies.filter(e => e.kind === 'nest' && !e.dead).length >= 3, 'nests placed');
  finishStage(S); step(0.2);
  assert.equal(S.phase, 'extract');
});

test('a lost run reports its checkpoint; a run from it starts at that part with the city and the loot as they were', () => {
  const a = run(); a.step(5);
  const lot = a.S.world.lots.find(l => l.recipe && l.solid); lot.hp = 1; lot.stage = 2; a.S.players[0].mats.alloy = 9;
  finishStage(a.S); a.step(0.2);
  a.mech.hp = 0; a.mech.down = true; a.step(3);
  assert.equal(a.S.phase, 'failed');
  assert.deepEqual(a.S.result.checkpoint, { stage: 1, label: 'Break the siege guns' });
  const cp = JSON.parse(JSON.stringify(a.S.checkpoint));
  const b = run(cp);
  assert.equal(b.S.stage, 1); assert.equal(b.S.phase, 'drop');
  assert.ok(b.S.objectives.some(o => o.id === 'guns'));
  assert.equal(b.S.world.lots[lot.i].stage, 2, 'the city as it was');
  assert.equal(b.S.players[0].mats.alloy, 9, 'what was picked up is kept');
  b.step(0.1);
  assert.ok(b.ev.some(e => e.type === 'stage' && e.stage === 1 && e.again), 'comms can say "back in at…"');
  // the same checkpoint makes the same mission twice (server and browser agree)
  const c = run(cp);
  assert.deepEqual(c.S.world.lots.map(l => l.stage), b.S.world.lots.map(l => l.stage));
  assert.deepEqual(c.S.objectives.map(o => o.lots || o.id), b.S.objectives.map(o => o.lots || o.id));
});

test('earlier parts\' bonus objectives count in the grade', () => {
  const { S, step } = run(); step(5);
  const bonus = S.objectives.find(o => o.optional);
  finishStage(S); step(0.2);
  assert.ok(S.doneObjectives.includes(bonus));
});

test('the campaign opens the long night in the Spindle once the Broodmother is down', () => {
  const save = { grades: {}, played: 0 };
  const find = () => storyList(save, CAMP, MISSIONS).find(x => x.mission.id === 'm12-long-night');
  assert.ok(find() && !find().open);
  for (let i = 0; i < 12; i++) for (const x of storyList(save, CAMP, MISSIONS)) if (x.open && x.mission.id !== 'm12-long-night') save.grades[x.mission.id] = 'B';
  assert.ok(save.grades['m09-brood-queen']);
  assert.ok(find().open);
});

test('the Proving Ground: five rounds of rival frames, aces in the last two, a checkpoint after each', () => {
  const m = MISSIONS.find(x => x.id === 'a01-proving-ground'), def = buildMissionDef(m);
  assert.equal(def.stages.length, 5);
  const kinds = def.allWaves.map(w => w.kind);
  const ACES = J('data/aces.json'), frames = new Set([...ACES.aces.map(a => 'ace:' + a.id), ...(ACES.grunts || []).map(a => a.id)]);
  for (const k of kinds) assert.ok(KINDS[k] || frames.has(k), k);
  assert.ok(kinds.includes('ace:lancet') && kinds.includes('ace:sawtooth') && kinds.includes('hv-heavy'));
  const save = { grades: {}, played: 0 };
  for (let i = 0; i < 12; i++) for (const x of storyList(save, CAMP, MISSIONS)) if (x.open && x.mission.id !== 'a01-proving-ground') save.grades[x.mission.id] = 'B';
  assert.ok(storyList(save, CAMP, MISSIONS).find(x => x.mission.id === 'a01-proving-ground').open, 'opens in the Foundry after Sawtooth');
});
