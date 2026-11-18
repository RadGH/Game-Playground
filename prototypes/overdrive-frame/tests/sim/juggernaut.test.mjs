// The second boss, the Juggernaut (sim/juggernaut.js, data/enemies.json juggernaut): the shield generator protects the
// hull, broken legs slow it and bring it to its knees, every attack marks the ground before it lands, the cannon only
// hurts inside its lane, and a strong build beats it in its story mission (m10-iron-stride), every player getting the
// boss material.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, PARTS, P, T, mission, run, starter } from './bossace-fixtures.mjs';
import { partWorld, bossSpeedMul } from '../../js/sim/boss.js';
import { inLane, legsBroken } from '../../js/sim/juggernaut.js';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { mechStats, weaponSpec } from '../../js/sim/loadout.js';
import { makeMech } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { starterBuild, botInput, goTo } from './balance-fixtures.mjs';
import { createPacker, applySnap } from '../../js/net/snap.js';

const K = KINDS.juggernaut;
const MISSIONS = JSON.parse(readFileSync(new URL('../../data/missions.json', import.meta.url))).missions;
const M10 = MISSIONS.find(m => m.id === 'm10-iron-stride');

/** The walker placed straight away (players far off unless given), fight phase, its attacks held back. */
function withWalker({ x = 24, z = 12, players, hold = true } = {}) {
  const S = mission({ waves: [{ at: 0, kind: 'juggernaut', count: 1, from: { x, z } }] }, players);
  const e0 = () => S.enemies.find(q => q.kind === 'juggernaut');
  run(S, 2.5, { idle: true, until: () => e0() && e0().state !== 'warn' });
  const e = e0();
  if (hold) for (const k in e.cds) e.cds[k] = 999;
  return { S, e };
}
const hitPart = (S, e, id, amount) => { const at = partWorld(S, e, id); return S.damageEnemy(e, amount, 'kinetic', 'm-p1', 0, at.x, at.z); };
const breakIt = (S, e, id) => hitPart(S, e, id, e.parts.find(p => p.id === id).hp + 1);
/** A strong pilot: the maker's starter frame with every part Experimental (the top rarity, the same stat function). */
function strong(maker, id) {
  const b = starterBuild(PARTS, maker);
  const shoulders = PARTS.parts.filter(p => p.slot === 'weapon' && p.mount === 'shoulder' && p.kind === 'missile-pod');
  b.weapons[3] = shoulders[0]?.id || b.weapons[2];
  const up = x => (x ? { id: x, rarity: 'experimental', rolls: [] } : x);
  const B = { ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, k === 'weapons' ? v.map(up) : k === 'paint' ? v : up(v)])) };
  const st = mechStats(B, P);
  return { id, mech: makeMech({ id: 'm-' + id, x: 3, z: 3, stats: st, weapons: B.weapons.map((w, i) => w && arm(weaponSpec(P[w.id], w, st), i)).filter(Boolean) }) };
}

test('juggernaut: every part in the data is one the City Kit model can break, and it is an army boss', () => {
  const recipeParts = ['cannon', 'rack-left', 'rack-right', 'generator', 'leg-fl', 'leg-fr', 'leg-rl', 'leg-rr'];
  assert.deepEqual(K.parts.map(p => p.id).sort(), recipeParts.slice().sort());
  assert.equal(K.recipe, 'ar-juggernaut'); assert.equal(K.job, 'boss'); assert.equal(K.faction, 'army');
  assert.equal(K.parts.filter(p => p.leg).length, 4); assert.equal(K.parts.filter(p => p.rack).length, 2);
  assert.ok(K.parts.some(p => p.id === K.shield.part));
});

test('juggernaut: the shield generator standing cuts hull damage hard; broken, the hull takes full damage', () => {
  const { S, e } = withWalker();
  assert.ok(e.shield, 'the dome is up at the start');
  let hp0 = e.hp; S.damageEnemy(e, 1000, 'kinetic', 'm-p1', 0, e.x, e.z); const shielded = hp0 - e.hp;
  // a part still takes its full hit under the dome (only the hull is covered)
  const rack = e.parts.find(p => p.id === 'rack-left'); hitPart(S, e, 'rack-left', 800);
  assert.equal(Math.round(rack.hpMax - rack.hp), 800, 'parts are not covered by the dome');
  breakIt(S, e, 'generator');
  assert.ok(!e.shield && S.events.some(ev => ev.type === 'bossPart' && ev.part === 'generator'));
  e.stagger = 0;
  hp0 = e.hp; S.damageEnemy(e, 1000, 'kinetic', 'm-p1', 0, e.x, e.z); const open = hp0 - e.hp;
  assert.ok(shielded > 0 && shielded <= open * 0.2, `shielded ${shielded} vs open ${open}`);
});

test('juggernaut: the generator is on its back — a hit from the front never reaches it', () => {
  const { S, e } = withWalker();
  const gen = e.parts.find(p => p.id === 'generator');
  const front = { x: e.x + Math.cos(e.face) * 0.5, z: e.z + Math.sin(e.face) * 0.5 };
  S.damageEnemy(e, 3000, 'kinetic', 'm-p1', 0, front.x, front.z);
  assert.equal(gen.hp, gen.hpMax);
  const back = partWorld(S, e, 'generator');
  assert.ok(Math.cos(Math.atan2(back.z - e.z, back.x - e.x) - e.face) < -0.9, 'the generator sits behind it');
});

test('juggernaut: breaking two legs slows it, brings it to its knees and stops the stomp', () => {
  const walked = broken => {
    const { S, e } = withWalker({ x: 22, z: 26, players: [starter('brannoch', 'p1')], hold: false });
    for (const id of broken) breakIt(S, e, id);
    e.stagger = 0; for (const k in e.cds) e.cds[k] = 999;     // walking only
    S.mechs[0].x = 4; S.mechs[0].z = 4;
    const x0 = e.x, z0 = e.z; run(S, 6, { idle: true });
    return { d: Math.hypot(e.x - x0, e.z - z0), e, S };
  };
  const whole = walked([]), lame = walked(['leg-fl', 'leg-rr']);
  assert.ok(lame.d < whole.d * 0.8, `two legs off: ${lame.d.toFixed(2)} tiles vs ${whole.d.toFixed(2)} whole`);
  assert.ok(bossSpeedMul(lame.S, lame.e) < 0.7);
  // the second leg: a long stagger (kneel), and no stomp after it even with a frame right under it
  const { S, e } = withWalker({ players: [starter('brannoch', 'p1')], hold: false });
  breakIt(S, e, 'leg-fl'); e.stagger = 0;
  breakIt(S, e, 'leg-fr');
  assert.ok(S.events.some(ev => ev.type === 'bossKneel') && e.stagger >= (K.kneel || 3) - 0.01, 'kneels on the second leg');
  assert.equal(legsBroken(e, K), 2);
  S.mechs[0].x = e.x + 0.9; S.mechs[0].z = e.z; e.stagger = 0; e.cds.stomp = 0;
  const evs = run(S, 4, { idle: true });
  assert.ok(!evs.some(ev => ev.type === 'bossWind' && ev.kind === 'stomp'), 'no stomp on two broken legs');
});

test('juggernaut: the cannon only hurts inside its lane, and the lane fills before the shell', () => {
  const { S, e } = withWalker({ x: 22, z: 12, players: [starter('brannoch', 'p1'), starter('brannoch', 'p2')] });
  const [a, b] = S.mechs;
  e.face = 0; e.vx = e.vz = 0;
  a.x = e.x + 4.5; a.z = e.z;                          // in the lane
  b.x = e.x + 4.5; b.z = e.z + K.cannon.width / 2 + b.r + 0.35;   // just beside it
  const ha = a.hp, hb = b.hp;
  e.cds.cannon = 0;
  const evs = []; let windAt = null, strikeAt = null;
  for (let i = 0; i < 90 && strikeAt == null; i++) {
    a.x = e.x + 4.5; a.z = e.z; b.x = e.x + 4.5; b.z = e.z + K.cannon.width / 2 + b.r + 0.35; a.vx = a.vz = b.vx = b.vz = 0;   // they stand still
    for (const ev of stepMission(S, {}, 1 / 30)) { evs.push(ev); if (ev.type === 'bossWind' && ev.kind === 'cannon') windAt = S.time; if (ev.type === 'bossStrike' && ev.kind === 'cannon') strikeAt = S.time; }
  }
  assert.ok(windAt != null && strikeAt != null, 'it fired');
  assert.ok(strikeAt - windAt >= K.cannon.wind - 1e-6, `marked ${(strikeAt - windAt).toFixed(2)} s before`);
  assert.ok(a.hp < ha, 'the frame in the lane is hit');
  assert.equal(b.hp, hb, 'the frame beside the lane is untouched');
  assert.ok(inLane(e.x, e.z, 0, 9, 0.6, e.x + 3, e.z + 0.2) && !inLane(e.x, e.z, 0, 9, 0.6, e.x + 3, e.z + 0.6));
});

test('juggernaut: every attack is marked on the ground before its damage lands', () => {
  const S = mission({ waves: [{ at: 0.5, kind: 'juggernaut', count: 1, from: { x: 22, z: 14 } }] }, [strong('brannoch', 'p1'), strong('calyx', 'p2')], 3);
  const boss = () => S.enemies.find(q => q.kind === 'juggernaut');
  const wind = {}, gaps = { cannon: [], stomp: [] }, seenStrike = new Set(), strikeLead = [], kinds = new Set();
  let unmarked = 0, mineTrips = 0;
  for (let i = 0; i < 30 * 200 && !S.result; i++) {
    const inputs = {}; for (const p of S.players) inputs[p.id] = botInput(S, p.mech);
    const e = boss();
    if (e && e.hp / e.hpMax < 0.4 && e.phase < 2) e.hp = e.hpMax * 0.3;    // reach phase 2 (mines) quickly
    const evs = stepMission(S, inputs, 1 / 30);
    for (const k of S.strikes) if (!seenStrike.has(k)) { seenStrike.add(k); if (e && k.owner === e.id) strikeLead.push(k.t); }
    const struck = evs.some(ev => (ev.type === 'bossStrike' && (ev.kind === 'cannon' || ev.kind === 'stomp')) || (ev.type === 'boom' && ev.team === 'enemy'));
    for (const ev of evs) {
      if (ev.type === 'bossWind') wind[ev.kind] = S.time;
      if (ev.type === 'bossStrike') { kinds.add(ev.kind); if (gaps[ev.kind]) gaps[ev.kind].push(S.time - wind[ev.kind]); }
      if (ev.type === 'mineTrip') mineTrips++;
      if (ev.type === 'phit' && e && ev.from === e.id && !struck) unmarked++;
    }
  }
  for (const kind of ['cannon', 'stomp']) for (const g of gaps[kind]) assert.ok(g >= K[kind].wind - 1e-6, `${kind} landed ${g} s after its mark`);
  assert.ok(strikeLead.length > 0 && strikeLead.every(t => t > 0.5), 'missile and mine circles show for half a second or more');
  assert.equal(unmarked, 0, 'no hit from the walker without a mark');
  assert.ok(kinds.has('cannon') && kinds.has('barrage'), `attacks seen: ${[...kinds]}`);
});

test('juggernaut: phase 2 lays a row of mines; one trips into a filling circle, and they switch off when it dies', () => {
  const { S, e } = withWalker({ x: 22, z: 12, players: [starter('brannoch', 'p1')] });
  const me = S.mechs[0]; me.x = e.x - 4; me.z = e.z;
  e.phase = 2; e.cds.mines = 0;
  let laid = false;
  for (let i = 0; i < 90 && !laid; i++) { me.vx = me.vz = 0; me.x = e.x - 4; me.z = e.z; stepMission(S, {}, 1 / 30); laid = e.mines.length > 0; }
  assert.ok(laid, 'mines laid');
  assert.ok(e.mines.length >= 3, `${e.mines.length} mines in the row`);
  const n = e.mines[0]; me.x = n.x + 0.3; me.z = n.z;
  let trip = null;
  for (let i = 0; i < 60 && !trip; i++) { me.vx = me.vz = 0; for (const ev of stepMission(S, {}, 1 / 30)) if (ev.type === 'mineTrip') trip = ev; }
  assert.ok(trip, 'stepping next to an armed mine trips it');
  const k = S.strikes.find(s => s.owner === e.id && Math.hypot(s.x - trip.x, s.z - trip.z) < 1e-6);
  assert.ok(k && k.t > 0.5, 'a tripped mine is a circle that fills before it blows');
  S.killEnemy(e, 'm-p1');
  assert.equal(e.mines.length, 0, 'its mines switch off with it');
});

test('juggernaut: m10-iron-stride — it arrives mid-mission, a strong pair beats it, both get siege plate, then extract', () => {
  assert.ok(M10, 'the mission exists');
  const w = M10.waves.find(x => x.kind === 'juggernaut');
  assert.ok(w && w.at >= 30, 'it arrives mid-mission, not at the drop');
  assert.ok(M10.comms.some(c => c.event === 'boss'), 'a comms line mentions it when it arrives');
  for (const c of M10.comms) if (c.part) assert.ok(K.parts.some(p => p.id === c.part), c.part);
  const def = buildMissionDef(M10);
  const S = createMission(def, { kinds: KINDS, T, players: [strong('brannoch', 'p1'), strong('calyx', 'p2')], seed: 7 });
  let downAt = null;
  for (let i = 0; i < 30 * 600 && !S.result; i++) {
    const boss = S.enemies.find(q => q.kind === 'juggernaut');
    if (boss?.dead && downAt == null) downAt = S.time;
    const inputs = {};
    for (const p of S.players) inputs[p.id] = S.phase === 'extract' ? goTo(S, p.mech, def.extract) : botInput(S, p.mech);
    stepMission(S, inputs, 1 / 30);
  }
  const boss = S.enemies.find(q => q.kind === 'juggernaut');
  assert.ok(boss?.dead, `the Juggernaut fell (hp ${Math.round(boss?.hp)} at ${Math.round(S.time)} s, phase ${S.phase})`);
  assert.equal(S.phase, 'won', `phase ${S.phase} at ${Math.round(S.time)} s (down at ${Math.round(downAt)} s)`);
  for (const pid of ['p1', 'p2']) {
    const pl = S.players.find(p => p.id === pid);
    const got = (pl.mats.siegeplate || 0) + S.pickups.filter(p => p.owner === pid && p.mat === 'siegeplate').length;
    assert.ok(got > 0, `${pid} got siege plate`);
  }
  S.result.perPlayer.forEach((pp, i) => {
    const mine = [...S.pickups.filter(p => p.owner === 'p' + (i + 1)), ...pp.loot.map(l => ({ part: true, ...l }))];
    assert.ok(mine.some(p => p.part && p.boss), `boss-tier parts for p${i + 1}`);
  });
});

test('juggernaut: co-op browsers get what its drawing reads — dome, lane, mines, broken parts', () => {
  const { S, e } = withWalker({ x: 22, z: 12, players: [starter('brannoch', 'p1')] });
  const me = S.mechs[0]; me.x = e.x - 4; me.z = e.z;
  e.phase = 2; e.cds.mines = 0;
  for (let i = 0; i < 90 && !e.mines.length; i++) stepMission(S, {}, 1 / 30);
  breakIt(S, e, 'leg-rl'); e.stagger = 0;
  e.atk = { kind: 'cannon', t: 0.4, wind: 1.3, dir: e.face, len: 6, w: 0.6, x0: e.x, z0: e.z, lot: null };
  const packer = createPacker(), M = mission({ waves: [] }, [starter('brannoch', 'p1')]);
  applySnap(M, packer.pack(S, { full: true }));
  const m = M.enemies.find(q => q.kind === 'juggernaut');
  assert.ok(m && m.shield === true && m.mines.length === e.mines.length && m.mines.length > 0);
  assert.equal(m.atk.kind, 'cannon'); assert.equal(m.atk.len, 6);
  assert.ok(m.parts.find(p => p.id === 'leg-rl').broken);
  breakIt(S, e, 'generator');
  applySnap(M, packer.pack(S));
  assert.equal(m.shield, false, 'the dome drops on the mirror too');
});

test('juggernaut: same seed → same fight', () => {
  const sig = seed => { const S = mission({ waves: [{ at: 1, kind: 'juggernaut', count: 1, from: { x: 24, z: 24 } }] }, [starter()], seed); run(S, 50); const e = S.enemies.find(q => q.parts); return [Math.round(e.hp), e.x.toFixed(4), e.z.toFixed(4), e.phase, S.stats.kills, Math.round(S.mechs[0].hp)].join('|'); };
  assert.equal(sig(5), sig(5));
});
