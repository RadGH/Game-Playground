// Rival aces (sim/ace.js, data/aces.json): real Mech Kit builds under the player's own movement rules, enemies ignore
// them, they never count as players, beaten = gone with boss-style loot, beatable by the balance bot, same seed → same fight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, ACES, P, T, mission, run, starter, TEST_MISSIONS } from './bossace-fixtures.mjs';
import { ACE_WEAPON_KINDS, aceInput } from '../../js/sim/ace.js';
import { energyMaxOf, heatMaxOf } from '../../js/sim/mech.js';
import { weaponSpec } from '../../js/sim/loadout.js';

const withAce = (id = 'sawtooth', opts = {}) => {
  const S = mission({ waves: [{ at: 0, kind: 'ace:' + id, count: 1, from: opts.from || { x: 20, z: 20 }, warn: 0.2 }, ...(opts.waves || [])], objectives: opts.objectives || [] }, opts.players);
  run(S, 1, { idle: true });
  return { S, a: S.mechs.find(m => m.ace === id) };
};

test('aces: every build is real Mech Kit parts with projectile weapons only, original names, comms lines for each moment', () => {
  const names = new Set();
  for (const A of ACES.aces) {
    for (const [slot, id] of Object.entries(A.build)) if (slot !== 'weapons') assert.equal(P[id]?.slot, slot, `${A.id} ${slot} ${id}`);
    const ws = A.build.weapons.filter(Boolean);
    assert.ok(ws.length >= 2, A.id);
    for (const w of ws) assert.ok(ACE_WEAPON_KINDS.has(weaponSpec(P[w]).kind), `${A.id}: ${w} can't be flown by an ace`);
    for (const k of ['in', 'taunt', 'hurt', 'win', 'down']) assert.ok(A.lines[k]?.length, `${A.id} lines.${k}`);
    assert.ok(!/muster|ember|veil/i.test(JSON.stringify(A)), A.id);
    assert.ok(!names.has(A.callsign)); names.add(A.callsign);
    assert.ok(KINDS['ace:' + A.id]?.ace.specs.filter(Boolean).length === ws.length, A.id);
  }
});

test('aces: an ace is an enemy-team mech; swarm and army enemies never target it or hurt it', () => {
  const { S, a } = withAce('sawtooth', { from: { x: 26, z: 26 }, waves: [{ at: 0, kind: 'swarmer', count: 12, from: { x: 25, z: 25 }, spread: 1, warn: 0.1 }, { at: 0, kind: 'trooper', count: 2, from: { x: 27, z: 24 }, warn: 0.1 }] });
  assert.equal(a.team, 'enemy'); assert.ok(S.mechs.find(m => m.team === 'player'));
  const hp0 = a.hp; let targeted = 0;
  for (let i = 0; i < 30 * 8; i++) { run(S, 1 / 30, { idle: true }); for (const e of S.enemies) if (e.target === a.id) targeted++; }
  assert.equal(targeted, 0, 'no enemy picked the ace');
  assert.equal(a.hp, hp0, 'no enemy hurt the ace');
});

test('aces: player shots hit the ace; the ace\'s shots hurt players', () => {
  const { S, a } = withAce('lancet', { from: { x: 10, z: 10 } });
  const p = S.mechs.find(m => m.team === 'player'), hp0 = a.hp, php0 = p.hp;
  run(S, 20);
  assert.ok(a.hp < hp0 || a.dead, 'the bot hurt the ace');
  assert.ok(p.hp < php0 || p.down, 'the ace hurt the player');
});

test('aces: the same energy and heat rules as a player — it can\'t boost forever and never runs past its heat limit', () => {
  const { S, a } = withAce('sawtooth', { from: { x: 28, z: 28 } });
  const A = KINDS['ace:sawtooth'].ace; A.ai = { ...A.ai, boostFloor: 0 };       // a greedy pilot: boosts whenever it wants
  const eMax = energyMaxOf(a, T), hMax = heatMaxOf(a, T);
  let boosted = 0, stalled = 0, minE = Infinity, maxH = 0;
  for (let i = 0; i < 30 * 30; i++) {
    run(S, 1 / 30, { idle: true });
    if (a.boosting) boosted++; if (a.stall > 0 || a.energy < eMax * 0.05) stalled++;
    minE = Math.min(minE, a.energy); maxH = Math.max(maxH, a.heat);
  }
  A.ai.boostFloor = ACES.aces.find(x => x.id === 'sawtooth').ai.boostFloor;
  assert.ok(boosted > 0, 'it boosts');
  assert.ok(boosted < 30 * 30 * 0.9, `it can't boost all the time (${boosted} steps)`);
  assert.ok(minE >= 0 && minE < eMax * 0.5, `energy drains (lowest ${Math.round(minE)} of ${Math.round(eMax)})`);
  assert.ok(maxH <= hMax * 1.1 + 1e-6, 'heat is capped like a player\'s');
});

test('aces: it stops firing its hot weapons near the heat limit', () => {
  const { S, a } = withAce('jackdaw', { from: { x: 9, z: 9 } });
  a.heat = heatMaxOf(a, T) * 0.97;
  const inp = aceInput(S, a, KINDS['ace:jackdaw'].ace, 1 / 30);
  a.weapons.forEach((w, i) => { if (w.spec.heat > 0) assert.equal(inp.fire[i], false, w.spec.name); });
});

test('aces: never a player — no revive, no extraction wait, the mission fails when the players are down even with the ace up', () => {
  const { S, a } = withAce('sawtooth', { from: { x: 12, z: 6 } });
  const p = S.mechs.find(m => m.team === 'player');
  p.hp = 1; S.hurtPlayer(p, 9999, 'kinetic', a);
  run(S, 3, { idle: true });
  assert.equal(S.phase, 'failed');
  assert.ok(!a.dead);
});

test('aces: beaten = gone for good, event aceDown, a comms line, boss-style loot for every player', () => {
  const { S, a } = withAce('lancet', { players: [starter('brannoch', 'p1'), starter('calyx', 'p2')], objectives: [{ id: 'k', type: 'kill', kind: 'ace:lancet', count: 1, label: 'Beat her' }] });
  const before = S.pickups.length;
  S.damageEnemy(a, a.hp + 10, 'kinetic', 'm-p1', 0);
  assert.ok(a.dead && a.down);
  assert.ok(S.events.some(e => e.type === 'aceDown' && e.ace === 'lancet'));
  assert.ok(S.events.some(e => e.type === 'say' && e.who === 'ace:lancet' && e.line === 'down'));
  const drops = S.pickups.slice(before);
  for (const pid of ['p1', 'p2']) assert.ok(drops.some(d => d.owner === pid && d.part && d.boss), pid + ' gets a boss-tier part');
  assert.ok(S.objectives[0].progress >= 1);
  run(S, 5, { idle: true });
  assert.ok(a.dead, 'no revive');
  assert.equal(S.candidates ? [...S.candidates(a.x, a.z, 2)].includes(a) : false, false, 'no longer a target');
});

for (const id of ['sawtooth', 'lancet', 'jackdaw']) test(`aces: the balance bot beats ${id} in a Brannoch starter frame inside 3 minutes`, () => {
  const { S } = withAce(id, { objectives: [{ id: 'k', type: 'kill', kind: 'ace:' + id, count: 1, label: 'Beat it' }] });
  run(S, 180);
  assert.equal(S.phase, 'won', `${id}: ${S.phase} at ${Math.round(S.time)} s`);
});

test('aces: same seed → same fight', () => {
  const sig = () => { const { S, a } = withAce('jackdaw'); run(S, 20); return [Math.round(a.hp), a.x.toFixed(4), a.z.toFixed(4), Math.round(a.energy), Math.round(S.mechs[0].hp)].join('|'); };
  assert.equal(sig(), sig());
});

test('aces: the test mission m07-ace brings Sawtooth and asks you to beat her', () => {
  const m = TEST_MISSIONS.find(x => x.id === 'm07-ace');
  assert.ok(m.waves.some(w => w.kind === 'ace:sawtooth') && m.objectives.some(o => o.kind === 'ace:sawtooth'));
  assert.ok(KINDS['ace:sawtooth']);
});
