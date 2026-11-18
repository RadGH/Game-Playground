// Red Mesa in co-op: every browser's mirror builds the server's identical badlands from the mission (the story mission
// and a desert contract at the other board size), and a frame walking the sand predicts exactly as the server steps it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../../server/data.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { stepMech } from '../../js/sim/mech.js';
import { groundAt, pushOut } from '../../js/sim/world.js';
import { makeMirror, asItems, frameFor } from '../../js/net/mirror.js';
import { starterBuild } from '../../js/sim/starters.js';
import { makeContract } from '../../js/sim/campaign.js';
import { makeRng } from '../../js/sim/rng.js';

const data = loadData();
const story = data.MISSIONS.find(m => m.id === 'm14-red-mesa');

function pair(mission, seed) {
  const roster = [{ pid: 'p1', mid: 'm-p1', name: 'Ann', bot: false, build: { ...asItems(starterBuild(data.PARTS, 'celerity')), name: 'Ann' }, rank: 3 }];
  const def = buildMissionDef(mission);
  const S = createMission(def, { kinds: data.KINDS, T: data.T, players: roster.map(r => ({ id: r.pid, mech: frameFor(data, r.pid, r.build, r.name) })), seed });
  const M = makeMirror({ mission, roster, seed }, data, 'p1');
  return { S, M };
}

test('desert co-op: the mirror is the same badlands as the server (story mission)', () => {
  assert.ok(story && story.map.district === 'desert');
  const { S, M } = pair(story, 77);
  assert.deepEqual(M.def.map, S.def.map, 'same badlands on the server and in the browser');
  assert.deepEqual(M.def.objectives.map(o => o.lots || null), S.def.objectives.map(o => o.lots || null), 'same radar mast and fuel bladders marked');
  // the server's frame alone on the sand against the browser's prediction of it
  S.phase = 'fight'; S.def.waves = []; S.enemies = []; S.def.convoy = null;
  const me = M.byId.get('m-p1'), srv = S.byId.get('m-p1');
  me.x = srv.x; me.z = srv.z;
  const worldApi = { groundAt: (x, z) => groundAt(M.world, x, z), pushOut: (b, r) => pushOut(M.world, b, r), gravity: M.def.gravity ?? 1 };   // as js/netplay.js
  for (let i = 0; i < 150; i++) {
    const inp = { mx: 0.7, mz: -0.5, boost: i % 40 < 15, jumpPressed: i % 60 === 0, jump: i % 60 < 20, qb: i === 40 };
    stepMission(S, { p1: inp }, 1 / 30);
    stepMech(me, inp, 1 / 30, M.T, worldApi, []);
    assert.ok(Math.abs(me.x - srv.x) < 1e-9 && Math.abs(me.z - srv.z) < 1e-9 && Math.abs(me.y - srv.y) < 1e-9, `step ${i}: browser ${me.x},${me.y},${me.z} vs server ${srv.x},${srv.y},${srv.z}`);
  }
});

test('desert co-op: a desert contract (40×40 board) mirrors the same map too', () => {
  const d = { id: 'redwash', name: 'Redwash', type: 'desert', held: 'army', tier: 2, x: 0, y: 0 };
  const tpl = data.CAMP.contracts.find(t => t.type === 'convoy');
  const mission = makeContract(makeRng(99), data.CAMP, data.MAKERS, d, tpl, 0, 3);
  assert.equal(mission.map.district, 'desert'); assert.equal(mission.map.w, 40);
  const { S, M } = pair(mission, 5);
  assert.deepEqual(M.def.map, S.def.map);
  assert.ok(S.def.map.lots.length >= 30);
});
