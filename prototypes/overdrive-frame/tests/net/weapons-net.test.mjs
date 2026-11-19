// Round 7 weapons in co-op: everything the renderer reads about the new weapons reaches a browser's mirror through the
// snapshots (js/net/snap.js) — zones (gravity wells, burning ground, nanite clouds, storms, orbital marks), thrown
// bomblets, the status look bits on enemies (chilled, frozen, rift) and shots that are not bullets (orbs, the saw disc,
// scythe waves) with their look.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPacker, applySnap } from '../../js/net/snap.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { arm } from '../../js/sim/weapons.js';
import { weaponSpec } from '../../js/sim/loadout.js';
import { energyMaxOf } from '../../js/sim/mech.js';
import { P, T, KINDS, starter } from '../sim/bossace-fixtures.mjs';

const K2 = { ...KINDS, tough: { ...KINDS.trooper, name: 'Tough post', job: 'chase', speed: 0, cd: 999, range: 0.01, dmg: 0, hp: 200000, mats: {} } };
const DEF = { id: 'r7net', map: { w: 32, h: 32, lots: [] }, start: [{ x: 4, z: 16 }], drop: 0, objectives: [], waves: [] };

function build(weapons) {
  const p = starter('calyx');
  p.mech.weapons = weapons.map((id, i) => arm(weaponSpec(P[id], null, p.mech.stats), i));
  p.mech.hp = p.mech.hpMax = 1e7;
  return p;
}

test('co-op: zones, bomblets, frozen / chilled / rift looks and orb + disc shots all reach the mirror', () => {
  const W = ['squall-storm-caller', 'hailstorm-cluster-mortar', 'coldsnap-cryo-projector', 'lantern-seeker-orbs'];
  const p = build(W), S = createMission(DEF, { kinds: K2, T, players: [p], seed: 3 });
  const M = createMission(DEF, { kinds: K2, T, players: [build(W)], seed: 3 });
  M.enemies = []; M.byId = new Map(M.mechs.map(m => [m.id, m])); M.shots = []; M._dead = 0;
  const packer = createPacker(), apply = snap => applySnap(M, snap, {});
  apply(packer.pack(S, { full: true }));
  for (const [x, z] of [[6.4, 16], [12, 16], [12.5, 16.6], [8, 18]]) S.spawn('tough', x, z, { warn: 0, force: true });
  const seen = { zone: new Set(), bomblets: 0, frozen: false, orb: false, look: new Set() };
  for (let i = 0; i < 5 * 30; i++) {
    const m = p.mech; m.energy = energyMaxOf(m, T); m.heat = 0;
    const t = i / 30;
    // cryo spray on the near one all along; storm + mortar on the far pair once; orbs early
    stepMission(S, { [p.id]: { ax: t < 0.1 ? 12 : 6.4, az: 16, fire: [t < 0.05, t < 0.05, true, t < 0.05] } }, 1 / 30);
    if (i % 2) continue;                                          // 15 snapshots a second, like the server
    apply(packer.pack(S));
    // the mirror agrees with the server on every zone and bomblet right now
    assert.deepEqual(M.zones.map(z => [z.id, z.kind]), S.zones.map(z => [z.id, z.kind]));
    for (const [j, z] of M.zones.entries()) { assert.ok(Math.abs(z.x - S.zones[j].x) < 0.01 && Math.abs(z.r - S.zones[j].r) < 0.01 && Math.abs(z.t - S.zones[j].t) < 0.01); }
    assert.equal(M.bomblets.length, S.bomblets.length);
    for (const z of M.zones) seen.zone.add(z.kind);
    seen.bomblets = Math.max(seen.bomblets, M.bomblets.length);
    for (const e of S.enemies) { const me = M.byId.get(e.id); if (me) assert.equal(me.look | 0, e.look | 0, 'status look bits'); if (me && me.look & 2) seen.frozen = true; }
    for (const s of M.shots) { if (s.orb) seen.orb = true; if (s.look) seen.look.add(s.look); }
  }
  assert.ok(seen.zone.has('storm'), 'storm zone'); assert.ok(seen.bomblets >= 3, `bomblets ${seen.bomblets}`);
  assert.ok(seen.frozen, 'a frozen enemy is drawn frozen'); assert.ok(seen.orb && seen.look.has('orb-launcher'), 'orbs with their look');
});

test('co-op: gravity wells, burning ground, nanite clouds, an orbital mark and the saw disc reach the mirror', () => {
  const W = ['deadweight-gravity-launcher', 'firepot-lobber', 'rustbloom-nanite-sprayer', 'zenith-orbital-lance'];
  const p = build(W), S = createMission(DEF, { kinds: K2, T, players: [p], seed: 4 });
  const M = createMission(DEF, { kinds: K2, T, players: [build(W)], seed: 4 });
  M.enemies = []; M.byId = new Map(M.mechs.map(m => [m.id, m])); M.shots = []; M._dead = 0;
  const packer = createPacker();
  applySnap(M, packer.pack(S, { full: true }), {});
  for (const [x, z] of [[11, 16], [9, 14], [9, 18]]) S.spawn('tough', x, z, { warn: 0, force: true });
  const kinds = new Set();
  for (let i = 0; i < 3 * 30; i++) {
    const m = p.mech; m.energy = energyMaxOf(m, T); m.heat = 0;
    const first = i === 0;
    stepMission(S, { [p.id]: { ax: i < 2 ? 11 : 9, az: i < 2 ? 16 : 18, fire: [first, first, i === 1 || i === 2, first] } }, 1 / 30);
    applySnap(M, packer.pack(S), {});
    for (const z of M.zones) kinds.add(z.kind);
  }
  for (const k of ['well', 'fire', 'nanite', 'orbital']) assert.ok(kinds.has(k), `${k} zone reached the mirror (saw ${[...kinds]})`);
  // the disc: a shot of kind glaive, flagged so the renderer draws a spinning saw
  const q = build(['boomerang-saw-disc']), S2 = createMission(DEF, { kinds: K2, T, players: [q], seed: 5 });
  const M2 = createMission(DEF, { kinds: K2, T, players: [build(['boomerang-saw-disc'])], seed: 5 });
  M2.enemies = []; M2.byId = new Map(M2.mechs.map(m => [m.id, m])); M2.shots = [];
  const pk2 = createPacker();
  stepMission(S2, { [q.id]: { ax: 12, az: 16, fire: [true] } }, 1 / 30); stepMission(S2, { [q.id]: {} }, 1 / 30);
  applySnap(M2, pk2.pack(S2), {});
  assert.ok(M2.shots.some(s => s.glaive && s.look === 'glaive'), 'the disc is drawn as a disc');
});
