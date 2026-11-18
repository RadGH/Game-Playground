// Round 6, co-op on the snowfield: every browser's mirror builds the server's identical snowfield from the mission, and
// the browser's own-frame prediction (stepMech with the mirror's world, as js/netplay.js builds it) slides on the
// lake's ice exactly as the server's frame does — a mismatch would mean a correction on every skid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadData } from '../../server/data.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { stepMech } from '../../js/sim/mech.js';
import { groundAt, pushOut, blocked } from '../../js/sim/world.js';
import { gripFor, iceAt } from '../../js/sim/snowmap.js';
import { makeMirror, asItems, frameFor } from '../../js/net/mirror.js';
import { starterBuild } from '../../js/sim/starters.js';

const data = loadData();
const mission = data.MISSIONS.find(m => m.map?.district === 'snow');

test('snowfield co-op: the mirror is the same snowfield, and prediction on the ice matches the server step for step', () => {
  assert.ok(mission, 'a snowfield story mission');
  // js/netplay.js gives its prediction the ice hook (the rule: the browser's world has the same gripAt as the server's)
  assert.match(readFileSync(new URL('../../js/netplay.js', import.meta.url), 'utf8'), /gripAt:\s*gripFor\(this\.S\.def\.map\)/);
  const roster = [{ pid: 'p1', mid: 'm-p1', name: 'Ann', bot: false, build: { ...asItems(starterBuild(data.PARTS, 'celerity')), name: 'Ann' }, rank: 3 }];
  const def = buildMissionDef(mission);
  const S = createMission(def, { kinds: data.KINDS, T: data.T, players: roster.map(r => ({ id: r.pid, mech: frameFor(data, r.pid, r.build, r.name) })), seed: 77 });
  const M = makeMirror({ mission, roster, seed: 77 }, data, 'p1');
  assert.deepEqual(M.def.map, S.def.map, 'same snowfield on the server and in the browser');
  // an open run of ice to skid along
  let spot = null;
  for (let z = 1; z < def.map.h - 1 && !spot; z++) for (let x = 1; x < def.map.w - 8 && !spot; x++) {
    let ok = true; for (let i = 0; i <= 6 && ok; i++) for (const dz of [-0.5, 0, 0.5]) if (!iceAt(def.map, x + i + 0.5, z + 0.5 + dz) || blocked(S.world, x + i + 0.5, z + 0.5 + dz, 0)) ok = false;
    if (ok) spot = { x: x + 0.5, z: z + 0.5 };
  }
  assert.ok(spot, 'an open run on the ice');
  S.phase = 'fight'; S.def.waves = []; S.enemies = [];
  const me = M.byId.get('m-p1'), srv = S.byId.get('m-p1');
  me.x = srv.x = spot.x; me.z = srv.z = spot.z;
  const worldApi = { groundAt: (x, z) => groundAt(M.world, x, z), pushOut: (b, r) => pushOut(M.world, b, r), gravity: M.def.gravity ?? 1, gripAt: gripFor(M.def.map) };   // as js/netplay.js
  let iceSteps = 0;
  for (let i = 0; i < 120; i++) {
    const inp = { mx: i < 50 ? 1 : i < 70 ? -0.6 : 0, mz: i > 80 && i < 90 ? 0.4 : 0, qb: i === 10 || i === 60, boost: i > 20 && i < 40 };
    stepMission(S, { p1: inp }, 1 / 30);
    stepMech(me, inp, 1 / 30, M.T, worldApi, []);
    if (iceAt(def.map, srv.x, srv.z)) iceSteps++;
    assert.ok(Math.abs(me.x - srv.x) < 1e-9 && Math.abs(me.z - srv.z) < 1e-9 && Math.abs(me.y - srv.y) < 1e-9, `step ${i}: browser ${me.x},${me.z} vs server ${srv.x},${srv.z}`);
  }
  assert.ok(iceSteps > 60, 'and it really was on the ice: ' + iceSteps);
});
