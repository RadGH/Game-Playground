// The first boss (sim/boss.js, data/enemies.json broodmother): part-breakable, phases once each, wind-ups before every
// hit, never spawns inside a building, beatable by the balance bot in a starter frame, same seed → same fight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, mission, run, starter } from './bossace-fixtures.mjs';
import { bossSpeedMul, partWorld } from '../../js/sim/boss.js';
import { lotAt } from '../../js/sim/world.js';

const K = KINDS.broodmother;
/** A boss placed straight away, players far off (so nothing else touches her), fight phase. */
function withBoss({ x = 22, z = 22, players } = {}) {
  const S = mission({ waves: [{ at: 0, kind: 'broodmother', count: 1, from: { x, z } }] }, players);
  run(S, 2.5, { idle: true });
  const e = S.enemies.find(q => q.kind === 'broodmother');
  return { S, e };
}
/** Hit her where a part sits (a bullet landing on that side). */
const hitPart = (S, e, id, amount) => { const at = partWorld(S, e, id); return S.damageEnemy(e, amount, 'kinetic', 'm-p1', 0, at.x, at.z); };
/** Just enough to break it (a huge hit would also kill her through the body share). */
const breakIt = (S, e, id) => hitPart(S, e, id, e.parts.find(p => p.id === id).hp + 1);

test('boss: every part listed in the data is a part the City Kit model can break', () => {
  const recipeParts = ['claw-left', 'claw-right', 'sac-left', 'sac-right', 'crest'];
  for (const p of K.parts) assert.ok(recipeParts.includes(p.id), p.id);
  assert.equal(K.recipe, 'sw-broodmother'); assert.equal(K.job, 'boss');
});

test('boss: a hit on a part damages the part and (less) the body; breaking it drops chitin for every player', () => {
  const { S, e } = withBoss({ players: [starter('brannoch', 'p1'), starter('calyx', 'p2')] });
  assert.ok(e && e.state !== 'warn');
  const sac = e.parts.find(p => p.id === 'sac-left'), hp0 = e.hp;
  hitPart(S, e, 'sac-left', 1000);
  assert.equal(Math.round(sac.hpMax - sac.hp), 1000);
  assert.ok(e.hp < hp0 && hp0 - e.hp < 1000, 'body takes less than the part');
  const before = S.pickups.length;
  hitPart(S, e, 'sac-left', sac.hp + 10);
  assert.ok(sac.broken);
  const chitin = S.pickups.slice(before).filter(p => p.mat === 'chitin');
  assert.ok(chitin.some(p => p.owner === 'p1') && chitin.some(p => p.owner === 'p2'), 'each player gets their own chitin');
  assert.ok(S.events.some(ev => ev.type === 'bossPart' && ev.part === 'sac-left'));
});

test('boss: broken egg sacs stop spawning; broken claws slow her', () => {
  const { S, e } = withBoss();
  const kids = () => S.enemies.filter(q => q.parent === e.id).length;
  run(S, 12, { idle: true });
  assert.ok(kids() > 0, 'whole sacs spawn swarmers');
  for (const id of ['sac-left', 'sac-right']) breakIt(S, e, id);
  const n = kids(); run(S, 25, { idle: true });
  assert.equal(kids(), n, 'no swarmers from broken sacs');
  const v0 = bossSpeedMul(S, e); breakIt(S, e, 'claw-left');
  assert.ok(bossSpeedMul(S, e) < v0, 'one claw off: slower');
});

test('boss: the head plate is armoured until both sacs break, then it is a weak point', () => {
  const { S, e } = withBoss();
  const crest = e.parts.find(p => p.id === 'crest');
  assert.ok(crest.locked);
  hitPart(S, e, 'crest', 2000); assert.equal(crest.hp, crest.hpMax, 'locked: the plate takes nothing');
  breakIt(S, e, 'sac-left'); assert.ok(crest.locked, 'one sac is not enough');
  breakIt(S, e, 'sac-right');
  assert.ok(!crest.locked && S.events.some(ev => ev.type === 'bossOpen'));
  const hp0 = e.hp; hitPart(S, e, 'crest', 2000);
  assert.ok(crest.hp < crest.hpMax && hp0 - e.hp > 2000, 'open: the body takes more than the hit (weak point)');
});

test('boss: phases at 66% and 33% each trigger once, in order, with a brood wave', () => {
  const { S, e } = withBoss();
  const phases = [];
  e.hp = e.hpMax * 0.6; phases.push(...run(S, 4, { idle: true }).filter(ev => ev.type === 'bossPhase'));
  run(S, 4, { idle: true }).forEach(ev => ev.type === 'bossPhase' && phases.push(ev));
  e.hp = e.hpMax * 0.3; phases.push(...run(S, 6, { idle: true }).filter(ev => ev.type === 'bossPhase'));
  assert.deepEqual(phases.map(p => p.phase), [1, 2]);
  assert.ok(S.enemies.filter(q => q.kind === 'leaper').length >= 1, 'the first phase calls leapers');
});

test('boss: never spawns inside a building, even when asked to', () => {
  for (const [x, z] of [[13, 9], [19.5, 19], [7, 16.5]]) {
    const { S, e } = withBoss({ x, z });
    assert.ok(e, 'she found a spot');
    for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI * 2, q = k ? e.r * 0.85 : 0, l = lotAt(S.world, e.x + Math.cos(a) * q, e.z + Math.sin(a) * q); assert.ok(!l || !l.solid || l.stage >= 3, `inside ${l?.id} at ${e.x},${e.z}`); }
  }
});

test('boss: every attack winds up before it lands (claw, charge), and the barrage marks the ground first', () => {
  const S = mission({ waves: [{ at: 0, kind: 'broodmother', count: 1, from: { x: 16, z: 12 } }] });
  const evs = run(S, 150);
  const e = S.enemies.find(q => q.kind === 'broodmother');
  for (const kind of ['claw', 'charge']) {
    const winds = evs.filter(ev => ev.type === 'bossWind' && ev.kind === kind).length, strikes = evs.filter(ev => ev.type === 'bossStrike' && ev.kind === kind).length;
    assert.ok(strikes <= winds, `${kind}: ${strikes} strikes, ${winds} wind-ups`);
  }
  assert.ok(K.barrage.warn >= 1, 'barrage circles show for at least a second');
  assert.ok(e.dead || e.phase >= 1);
});

test('boss: the balance bot beats her in a Brannoch starter frame inside 5 minutes', () => {
  const S = mission({ waves: [{ at: 1, kind: 'broodmother', count: 1, from: { x: 24, z: 24 } }], objectives: [{ id: 'k', type: 'kill', kind: 'broodmother', count: 1, label: 'Kill her' }] });
  run(S, 300);
  assert.equal(S.phase, 'won', `phase ${S.phase} at ${Math.round(S.time)} s, boss hp ${Math.round(S.enemies.find(q => q.parts)?.hp)}`);
  const mine = [...S.pickups.filter(p => p.owner === 'p1'), ...S.result.perPlayer[0].loot.map(l => ({ part: true, ...l }))];
  assert.ok(mine.some(p => p.part && p.boss), 'she drops boss-tier parts');
});

test('boss: same seed → same fight', () => {
  const sig = seed => { const S = mission({ waves: [{ at: 1, kind: 'broodmother', count: 1, from: { x: 24, z: 24 } }] }, [starter()], seed); run(S, 60); const e = S.enemies.find(q => q.parts); return [Math.round(e.hp), e.x.toFixed(4), e.z.toFixed(4), e.phase, S.stats.kills, Math.round(S.mechs[0].hp)].join('|'); };
  assert.equal(sig(5), sig(5));
});

test('boss: the test mission m09-brood-queen spawns her and the comms lines name only real parts', async () => {
  const { TEST_MISSIONS } = await import('./bossace-fixtures.mjs');
  const m = TEST_MISSIONS.find(x => x.id === 'm09-brood-queen');
  assert.ok(m.waves.some(w => w.kind === 'broodmother'));
  for (const c of m.comms) if (c.part) assert.ok(K.parts.some(p => p.id === c.part), c.part);
});
