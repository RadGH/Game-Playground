// Every mission in data/missions.json builds, its objectives point at real things, and a kiting bot with a mid build
// can finish the short ones (each mission can be finished, and can't be finished by idling — lessons rule 41).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { mechStats, weaponSpec, partsIndex } from '../../js/sim/loadout.js';
import { makeMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { starterBuild, botInput, goTo } from './balance-fixtures.mjs';

const ROOT = new URL('../../', import.meta.url);
const MISSIONS = JSON.parse(readFileSync(new URL('data/missions.json', ROOT))).missions;
const PARTS = JSON.parse(readFileSync(new URL('../../mechkit/data/parts.json', ROOT))); const P = partsIndex(PARTS);
const T = makeTuning(JSON.parse(readFileSync(new URL('data/tuning.json', ROOT))));
const KINDS = JSON.parse(readFileSync(new URL('data/enemies.json', ROOT))); delete KINDS._doc;
import { aceKinds } from '../../js/sim/ace.js';
Object.assign(KINDS, aceKinds(JSON.parse(readFileSync(new URL('data/aces.json', ROOT))), P, null));   // rival aces are kinds too

const run = (def, input, seconds) => {
  const b = starterBuild(PARTS, 'brannoch'), st = mechStats(b, P);
  const mech = makeMech({ id: 'm1', x: 0, z: 0, stats: st, weapons: b.weapons.map((w, i) => w && arm(weaponSpec(P[w], null, st), i)).filter(Boolean) });
  const S = createMission(def, { kinds: KINDS, T, players: [{ id: 'p1', mech }], seed: 5 });
  for (let t = 0; t < 30 * seconds && !S.result; t++) stepMission(S, { p1: input(S, mech) }, 1 / 30);
  return S;
};

for (const m of MISSIONS) test(`${m.name}: builds, every wave kind exists, objectives point at real lots`, () => {
  const def = buildMissionDef(m);
  for (const w of def.waves) assert.ok(KINDS[w.kind], w.kind);
  for (const o of def.objectives) if (o.lots) { assert.equal(o.lots.length, o.pickLots?.count || o.count || 1); for (const id of o.lots) assert.ok(def.map.lots.find(l => l.id === id), id); }
  const idle = run(def, () => ({}), 30);
  assert.notEqual(idle.phase, 'won', 'won by standing still');
});

test('Drop Zone can be finished by a kiting bot that then walks to the extraction', () => {
  const def = buildMissionDef(MISSIONS[0]);
  const S = run(def, (S, m) => {
    if (S.phase === 'extract') return goTo(S, m, S.def.extract);
    return botInput(S, m);
  }, 600);
  assert.equal(S.phase, 'won', `${S.phase} t ${Math.round(S.time)} kills ${S.stats.kills}`);
});
