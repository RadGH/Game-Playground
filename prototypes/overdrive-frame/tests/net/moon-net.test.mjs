// Round 5, co-op on the moon: every browser's mirror builds the server's identical outpost from the mission, and the
// browser's own-frame prediction (stepMech with the mirror's world, as js/netplay.js builds it) jumps exactly as the
// server's frame does under low gravity — a mismatch would mean a correction every jump.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../../server/data.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { stepMech } from '../../js/sim/mech.js';
import { groundAt, pushOut } from '../../js/sim/world.js';
import { makeMirror, asItems, frameFor } from '../../js/net/mirror.js';
import { starterBuild } from '../../js/sim/starters.js';

const data = loadData();
const mission = data.MISSIONS.find(m => m.map?.district === 'moon');

test('moon co-op: the mirror is the same outpost, and prediction under low gravity matches the server step for step', () => {
  assert.ok(mission && mission.gravity < 1);
  const roster = [{ pid: 'p1', mid: 'm-p1', name: 'Ann', bot: false, build: { ...asItems(starterBuild(data.PARTS, 'celerity')), name: 'Ann' }, rank: 3 }];
  const start = { mission, roster, seed: 77 };
  const def = buildMissionDef(mission);
  const S = createMission(def, { kinds: data.KINDS, T: data.T, players: roster.map(r => ({ id: r.pid, mech: frameFor(data, r.pid, r.build, r.name) })), seed: 77 });
  const M = makeMirror(start, data, 'p1');
  assert.deepEqual(M.def.map, S.def.map, 'same outpost on the server and in the browser');
  assert.equal(M.gravity, S.gravity); assert.equal(M.gravity, mission.gravity);
  // the server's frame, alone on the field (no waves, no nests), against the browser's prediction of it
  S.phase = 'fight'; S.def.waves = []; S.enemies = [];
  const me = M.byId.get('m-p1'), srv = S.byId.get('m-p1');
  me.x = srv.x; me.z = srv.z;
  const worldApi = { groundAt: (x, z) => groundAt(M.world, x, z), pushOut: (b, r) => pushOut(M.world, b, r), gravity: M.def.gravity ?? 1 };   // as js/netplay.js
  let top = 0;
  for (let i = 0; i < 150; i++) {
    const inp = { mx: 0.6, mz: -0.4, jumpPressed: i % 60 === 0, jump: i % 60 < 30, qb: i === 40 };
    stepMission(S, { p1: inp }, 1 / 30);
    stepMech(me, inp, 1 / 30, M.T, worldApi, []);
    top = Math.max(top, srv.y);
    assert.ok(Math.abs(me.x - srv.x) < 1e-9 && Math.abs(me.z - srv.z) < 1e-9 && Math.abs(me.y - srv.y) < 1e-9, `step ${i}: browser ${me.x},${me.y},${me.z} vs server ${srv.x},${srv.y},${srv.z}`);
  }
  assert.ok(top > 0.75, 'and it really was a moon jump: ' + top.toFixed(2));
});
