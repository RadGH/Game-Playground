// Pinewatch in co-op: every browser's mirror builds the server's identical forest from the mission (same trees in the
// same places, same river, same ground drawing), and the browser's own-frame prediction (stepMech with the mirror's
// world, as js/netplay.js builds it) walks into the trees and out again exactly as the server's frame does — a
// mismatch would mean a correction every time a frame brushed a pine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../../server/data.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { stepMech } from '../../js/sim/mech.js';
import { groundAt, pushOut, lotAt } from '../../js/sim/world.js';
import { makeMirror, asItems, frameFor } from '../../js/net/mirror.js';
import { starterBuild } from '../../js/sim/starters.js';

const data = loadData();
const mission = data.MISSIONS.find(m => m.map?.district === 'forest');

test('forest co-op: the mirror is the same forest, and prediction against the trees matches the server step for step', () => {
  assert.ok(mission, 'the forest story mission is in the server data');
  const roster = [{ pid: 'p1', mid: 'm-p1', name: 'Ann', bot: false, build: { ...asItems(starterBuild(data.PARTS, 'celerity')), name: 'Ann' }, rank: 3 }];
  const start = { mission, roster, seed: 77 };
  const def = buildMissionDef(mission);
  const S = createMission(def, { kinds: data.KINDS, T: data.T, players: roster.map(r => ({ id: r.pid, mech: frameFor(data, r.pid, r.build, r.name) })), seed: 77 });
  const M = makeMirror(start, data, 'p1');
  assert.deepEqual(M.def.map, S.def.map, 'same forest on the server and in the browser');
  assert.equal(M.def.map.forest.ground, S.def.map.forest.ground);
  for (let z = 0; z < S.world.h; z++) for (let x = 0; x < S.world.w; x++) assert.equal(lotAt(M.world, x + 0.5, z + 0.5)?.id, lotAt(S.world, x + 0.5, z + 0.5)?.id, `tile ${x},${z}`);
  // the server's frame, alone on the field, against the browser's prediction of it: run into the woods, slide along
  // the trunks, jump, come back out
  S.phase = 'fight'; S.def.waves = []; S.enemies = [];
  const me = M.byId.get('m-p1'), srv = S.byId.get('m-p1');
  // stand the frame on open ground with a pine stand just east of it
  let spot = null;
  for (let z = 2; z < S.world.h - 2 && !spot; z++) for (let x = 2; x < S.world.w - 3 && !spot; x++) if (!lotAt(S.world, x + 0.5, z + 0.5) && lotAt(S.world, x + 1.5, z + 0.5)?.recipe === 'forest-pines' && Math.hypot(x - srv.x, z - srv.z) < 14) spot = { x: x + 0.5, z: z + 0.5 };
  assert.ok(spot, 'a tree next to open ground near the camp');
  srv.x = me.x = spot.x; srv.z = me.z = spot.z;
  const worldApi = { groundAt: (x, z) => groundAt(M.world, x, z), pushOut: (b, r) => pushOut(M.world, b, r), gravity: M.def.gravity ?? 1 };   // as js/netplay.js
  let touched = 0;
  for (let i = 0; i < 240; i++) {
    const a = i / 40, inp = { mx: i < 60 ? 1 : Math.cos(a), mz: i < 60 ? 0.3 : Math.sin(a * 0.7), boost: i % 50 < 20, jumpPressed: i % 70 === 0, jump: i % 70 < 20, qb: i === 90 };
    stepMission(S, { p1: inp }, 1 / 30);
    stepMech(me, inp, 1 / 30, M.T, worldApi, []);
    if (pushOut(S.world, { x: srv.x, z: srv.z, y: srv.y, vx: 0, vz: 0 }, srv.r + 0.03)) touched++;     // up against a trunk
    assert.ok(Math.abs(me.x - srv.x) < 1e-9 && Math.abs(me.z - srv.z) < 1e-9 && Math.abs(me.y - srv.y) < 1e-9, `step ${i}: browser ${me.x},${me.y},${me.z} vs server ${srv.x},${srv.y},${srv.z}`);
  }
  assert.ok(touched > 0, 'the frame really brushed the trees');
});
