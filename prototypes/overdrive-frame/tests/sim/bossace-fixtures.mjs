// Shared by boss.test.mjs and ace.test.mjs: the real data (enemy kinds + the aces), a starter frame driven by the
// balance bot, and a small open map to fight on.
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { mechStats, weaponSpec, partsIndex } from '../../js/sim/loadout.js';
import { makeMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { aceKinds } from '../../js/sim/ace.js';
import { starterBuild, botInput } from './balance-fixtures.mjs';

const ROOT = new URL('../../', import.meta.url);
export const PARTS = JSON.parse(readFileSync(new URL('../../mechkit/data/parts.json', ROOT)));
export const P = partsIndex(PARTS);
export const T = makeTuning(JSON.parse(readFileSync(new URL('data/tuning.json', ROOT))));
export const ACES = JSON.parse(readFileSync(new URL('data/aces.json', ROOT)));
export const KINDS = JSON.parse(readFileSync(new URL('data/enemies.json', ROOT))); delete KINDS._doc;
Object.assign(KINDS, aceKinds(ACES, P));
export const TEST_MISSIONS = JSON.parse(readFileSync(new URL('data/test-missions.json', ROOT))).missions;

export const ARENA = { w: 32, h: 32, lots: [
  { id: 'a', x: 12, z: 8, w: 2, d: 2, h: 1, hp: 3000 }, { id: 'b', x: 6, z: 16, w: 2, d: 1, h: 0.6, hp: 2000 },
  { id: 'c', x: 18, z: 18, w: 3, d: 2, h: 1.4, hp: 5000 }, { id: 'd', x: 8, z: 24, w: 2, d: 2, h: 0.8, hp: 2500 },
] };

/** A player in a maker's starter frame (the same numbers a real pilot gets). */
export function starter(maker = 'brannoch', id = 'p1') {
  const b = starterBuild(PARTS, maker), st = mechStats(b, P);
  return { id, mech: makeMech({ id: 'm-' + id, x: 3, z: 3, stats: st, weapons: b.weapons.map((w, i) => w && arm(weaponSpec(P[w], null, st), i)).filter(Boolean) }) };
}

export function mission(def, players = [starter()], seed = 1) {
  return createMission({ id: 'test', map: ARENA, start: [{ x: 6, z: 6 }], drop: 0.1, objectives: [], ...def }, { kinds: KINDS, T, players, seed });
}

/** Step with the balance bot flying every player (or idle with idle = true). Returns every event seen. */
export function run(S, seconds, { idle = false, until = null } = {}) {
  const all = [];
  for (let i = 0; i < seconds * 30 && !S.result; i++) {
    const inputs = {}; for (const p of S.players) inputs[p.id] = idle ? {} : botInput(S, p.mech);
    for (const e of stepMission(S, inputs, 1 / 30)) all.push(e);
    if (until?.(S)) break;
  }
  return all;
}
export { stepMission };
