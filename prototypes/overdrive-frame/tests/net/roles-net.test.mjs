// Round 5 enemy roles in co-op: everything the renderer reads about them reaches a browser's mirror through the
// snapshots (js/net/snap.js) — the bulwark's dome flag, the medic's patient, the spore clouds and the slowed frame,
// and the Halden-Voss line frames (enemy-team mechs a mirror builds itself, like a rival ace: netplay.js _newMech).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPacker, applySnap } from '../../js/net/snap.js';
import { KINDS, mission, starter, stepMission } from '../sim/bossace-fixtures.mjs';

/** The browser's copy: the same mission, enemies cleared (they come from the server), mechs built like _newMech. */
function mirrorOf(S) {
  const M = mission({ waves: [] }, [starter()]);
  M.enemies = []; M.byId = new Map(M.mechs.map(m => [m.id, m])); M.shots = []; M._dead = 0;
  const makeMech = r => {
    if (!r.E || !r.K) return null;
    const K = M.kinds[r.K]; if (!K?.ace) return null;
    return { id: r.i, team: 'enemy', ace: r.A, kind: r.K, build: K.ace.build, paint: K.ace.paint, name: K.ace.callsign, x: 0, z: 0, y: 0, face: 0, aim: 0, anim: 'idle', hp: 1, hpMax: 1, r: 0.22, weapons: [], status: {}, boss: !K.ace.grunt, grunt: !!K.ace.grunt };
  };
  return { M, apply: snap => applySnap(M, snap, { makeMech }) };
}

test('co-op: domes, heal beams, spore clouds, slowed frames and line frames all reach the mirror', () => {
  const p = starter(); p.mech.hp = p.mech.hpMax = 1e7;
  const S = mission({ waves: [] }, [p]);
  const step = sec => { for (let i = 0; i < sec * 30; i++) { p.mech.x = 6; p.mech.z = 6; stepMission(S, { [p.id]: {} }, 1 / 30); } };
  step(0.2);
  const { M, apply } = mirrorOf(S), packer = createPacker();
  apply(packer.pack(S, { full: true }));
  S.spawn('bulwark', 22, 22, { warn: 0 }); const tank = S.spawn('tank', 22.5, 22, { warn: 0 }); tank.hp = tank.hpMax * 0.3;
  S.spawn('medic', 23, 22.5, { warn: 0 });
  S.spawn('drifter', 7, 6, { warn: 0 });
  S.spawn('hv-light', 16, 14, { warn: 0 }); S.spawn('hv-light', 17, 14, { warn: 0 });
  for (let i = 0; i < 6 * 15; i++) { step(2 / 30); apply(packer.pack(S)); }
  const mt = M.byId.get(tank.id);
  assert.ok(mt && mt.shielded === tank.shielded && tank.shielded, 'the dome flag');
  const med = S.enemies.find(e => e.kind === 'medic'), mmed = M.byId.get(med.id);
  assert.ok(med.healing && mmed.healing === med.healing, 'the heal beam names the same patient');
  assert.ok(S.clouds.length && M.clouds.length === S.clouds.length, 'the spore cloud');
  assert.ok(Math.abs(M.clouds[0].x - S.clouds[0].x) < 0.01 && M.clouds[0].r === S.clouds[0].r);
  const mm = M.mechs.find(m => m.pid === p.id) || M.byId.get(p.mech.id);
  assert.ok(p.mech.status.slow > 0 && mm.status.slow > 0, 'the slowed frame (HUD + your own prediction)');
  const grunts = M.mechs.filter(m => m.grunt && !m.dead);
  assert.equal(grunts.length, 2, 'both line frames are drawn');
  assert.ok(grunts.every(g => KINDS[g.kind].ace.grunt && g.build), 'built from their Mech Kit parts');
});
