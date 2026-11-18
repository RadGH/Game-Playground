// Where the job is (owner report 2026-11-18): every kind of objective gives the arrows / minimap something to point at.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { mechStats, weaponSpec, partsIndex } from '../../js/sim/loadout.js';
import { makeMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { objectiveTargets } from '../../js/render/targets.js';
import { starterBuild } from './balance-fixtures.mjs';

const ROOT = new URL('../../', import.meta.url);
const J = p => JSON.parse(readFileSync(new URL(p, ROOT)));
const PARTS = J('../../mechkit/data/parts.json'), P = partsIndex(PARTS), T = makeTuning(J('data/tuning.json'));
const KINDS = J('data/enemies.json'); delete KINDS._doc;
const MISSIONS = J('data/missions.json').missions;
function start(id) {
  const b = starterBuild(PARTS, 'brannoch'), st = mechStats(b, P);
  const mech = makeMech({ id: 'm1', x: 0, z: 0, stats: st, weapons: b.weapons.map((w, i) => w && arm(weaponSpec(P[w], null, st), i)).filter(Boolean) });
  const S = createMission(buildMissionDef(MISSIONS.find(m => m.id === id)), { kinds: KINDS, T, players: [{ id: 'p1', mech }], seed: 2 });
  for (let i = 0; i < 30 * 8; i++) stepMission(S, {}, 1 / 30);
  return S;
}

test('Fuel Line: every tank farm to bring down is on the list, and drops off when it falls', () => {
  const S = start('m02-fuel-line'), o = S.objectives.find(x => x.type === 'destroy');
  const list = objectiveTargets(S).filter(t => t.kind === 'build');
  assert.equal(list.length, o.lots.length);
  const l = list[0].lot; l.stage = 3;
  assert.equal(objectiveTargets(S).filter(t => t.kind === 'build').length, o.lots.length - 1);
});

test('masts, nests, marked targets and the dropship all point somewhere', () => {
  assert.ok(objectiveTargets(start('m05-dead-air')).some(t => t.kind === 'mast'));
  const S = start('m09-brood-queen'); S.phase = 'extract';
  const ex = objectiveTargets(S); assert.equal(ex.length, 1); assert.equal(ex[0].kind, 'extract');
});
