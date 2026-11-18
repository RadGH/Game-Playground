// Bot teammates (sim/bots.js): they fight for real, stay with their human, pick up a downed teammate, plant a mast
// beside the leader, follow the leader to the extraction (never before), respect heat and energy like a player, leave
// human inputs alone and play out the same way from the same seed. Rules are asserted, not tuning numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, PARTS, P, T, starter } from './bossace-fixtures.mjs';
import { goTo } from './balance-fixtures.mjs';
import { buildMissionDef } from '../../js/sim/missiondef.js';
import { createMission, stepMission } from '../../js/sim/mission.js';
import { mechStats, weaponSpec } from '../../js/sim/loadout.js';
import { makeMech, heatMaxOf } from '../../js/sim/mech.js';
import { arm } from '../../js/sim/weapons.js';
import { blocked } from '../../js/sim/world.js';
import { BOT_NAMES, botName, botBuild, botInputs } from '../../js/sim/bots.js';

const ROOT = new URL('../../', import.meta.url);
const J = p => JSON.parse(readFileSync(new URL(p, ROOT)));
const MISSIONS = J('data/missions.json').missions, MAKERS = J('../../mechkit/data/makers.json').makers;
const M = id => MISSIONS.find(m => m.id === id);
const DT = 1 / 30;

/** A bot player in botBuild's frame for seat i. */
function bot(i) {
  const b = botBuild(PARTS, MAKERS, i), st = mechStats(b, P);
  return { id: 'b' + i, bot: true, name: botName(i), mech: makeMech({ id: 'm-b' + i, x: 0, z: 0, stats: st, paint: b.paint, name: botName(i), weapons: b.weapons.map((w, k) => w && arm(weaponSpec(P[w], null, st), k)).filter(Boolean) }) };
}

/** A real mission with one human (p1) and n bots. tough = nobody can be put down (for the following/extract rules). */
function setup(id, { bots = 2, seed = 7, noWaves = false, tough = false, humanTough = true } = {}) {
  const def = buildMissionDef(noWaves ? { ...M(id), waves: [] } : M(id));
  const human = starter('brannoch', 'p1');
  const players = [human, ...Array.from({ length: bots }, (_, i) => bot(i))];
  for (const p of players) if (tough || humanTough && !p.bot) p.mech.hp = p.mech.hpMax = 1e7;
  const S = createMission(def, { kinds: KINDS, T, players, seed });
  return { S, human: human.mech, bots: players.filter(p => p.bot).map(p => p.mech) };
}

/** Step `sec` seconds; human(S) gives the human's input; each(S) runs after every step; returns every event. */
function run(S, sec, human = () => ({}), each = null) {
  const ev = [];
  for (let i = 0; i < sec * 30 && !S.result; i++) { for (const e of stepMission(S, { p1: human(S) }, DT)) ev.push(e); each?.(S); }
  return ev;
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('bots: twelve original callsigns and a real starter frame per maker, painted apart from factory colours', () => {
  assert.equal(BOT_NAMES.length, 12);
  assert.equal(new Set(BOT_NAMES).size, 12);
  for (const n of BOT_NAMES) assert.ok(!/muster|ember|veil/i.test(n), n);
  assert.equal(botName(0), BOT_NAMES[0]); assert.equal(botName(13), BOT_NAMES[1]);
  const makersSeen = new Set();
  for (let i = 0; i < 8; i++) {
    const b = botBuild(PARTS, MAKERS, i);
    for (const slot of ['head', 'core', 'arms', 'legs', 'booster', 'generator', 'cooling', 'cpu']) assert.equal(P[b[slot]]?.slot, slot, `bot ${i} ${slot}`);
    assert.equal(P[b.core].maker, MAKERS[i % 4].id); makersSeen.add(P[b.core].maker);
    assert.ok(b.weapons.filter(Boolean).length >= 3);
    for (const w of b.weapons.filter(Boolean)) assert.equal(P[w]?.slot, 'weapon');
    assert.ok(b.paint && b.paint !== 'maker' && b.paint.primary, 'bots wear a scheme, not factory colours');
  }
  assert.equal(makersSeen.size, 4);
});

test('bots: botInputs fills every bot seat and leaves human inputs untouched', () => {
  const { S } = setup('m01-drop-zone');
  run(S, 6);
  const mine = { mx: 0.3, mz: -0.2, ax: 5, az: 5, fire: [true, false, false, false], boost: true };
  const copy = JSON.parse(JSON.stringify(mine)), inputs = { p1: mine };
  botInputs(S, inputs, DT);
  assert.equal(inputs.p1, mine); assert.deepEqual(inputs.p1, copy);
  for (const b of ['b0', 'b1']) { assert.ok(inputs[b]); for (const k of ['mx', 'mz', 'fire', 'boost', 'qb']) assert.ok(k in inputs[b], `${b}.${k}`); assert.ok(inputs[b].fire.length >= 4); }
});

test('bots: on the first mission they kill enemies for real while the human idles, without living overheated or stalled', () => {
  const { S, bots } = setup('m01-drop-zone', { bots: 2 });
  const steps = { all: 0, hot: 0, stall: 0 };
  run(S, 65, () => ({}), S => { if (S.phase === 'drop') return; for (const b of bots) { if (b.down) continue; steps.all++; if (b.overheated) steps.hot++; if (b.stall > 0) steps.stall++; } });
  const kills = bots.reduce((s, b) => s + b.kills, 0), dealt = bots.reduce((s, b) => s + b.dealt, 0);
  assert.ok(kills >= 10, `bots killed ${kills}`);
  assert.ok(dealt > 0);
  assert.ok(steps.all > 0);
  assert.ok(steps.hot / steps.all < 0.08, `overheated ${(100 * steps.hot / steps.all).toFixed(1)}% of the time`);
  assert.ok(steps.stall / steps.all < 0.08, `stalled ${(100 * steps.stall / steps.all).toFixed(1)}% of the time`);
  for (const b of bots) assert.ok(heatMaxOf(b, T) > 0);
});

test('bots: stay with their human through a long run (the human walks the district, then holds)', () => {
  const { S, human, bots } = setup('m01-drop-zone', { bots: 3, tough: true });
  const ex = S.def.extract, mid = { x: (S.def.start[0].x + ex.x) / 2, z: (S.def.start[0].z + ex.z) / 2 };
  let worst = 0, n = 0;
  const walk = S => { if (S.phase === 'drop') return {}; const t = S.time; if (t > 30 && t < 80 && dist(human, mid) > 1) { const g = goTo(S, human, mid); return { ...g, boost: t % 6 < 2 }; } return {}; };
  for (let s = 0; s < 120 && !S.result; s++) {
    run(S, 1, walk);
    if (S.phase === 'drop') continue;
    for (const b of bots) if (!b.down) { worst = Math.max(worst, dist(b, human)); n++; }
  }
  assert.ok(n > 200);
  assert.ok(dist(human, mid) < 6, 'the human really walked across');
  assert.ok(worst <= 8, `a bot strayed ${worst.toFixed(1)} tiles from its human`);
});

test('bots: a downed human gets revived by a bot within 15 seconds', () => {
  const { S, human, bots } = setup('m01-drop-zone', { bots: 2, humanTough: false });
  run(S, 12);
  assert.ok(!human.down, 'set-up: human still up');
  human.hp = 0; human.down = true; human.downT = 0; human.reviveT = 0;
  let revived = null;
  run(S, 15, () => ({}), S => { if (revived == null && !human.down) revived = S.time; });
  assert.ok(revived != null, `not revived (bots down: ${bots.filter(b => b.down).length}, nearest ${Math.min(...bots.map(b => dist(b, human))).toFixed(1)})`);
});

test('bots: a mast next to the human gets planted by a bot while the human just stands guard', () => {
  const { S, human } = setup('m05-dead-air', { bots: 2, noWaves: true, tough: true });
  run(S, 6);
  const pl = S.ops.plants[0];
  // put the human two tiles from the mast (on open ground) and the bots beside the human
  for (let a = 0; a < 16; a++) { const x = pl.x + Math.cos(a * Math.PI / 8) * 2, z = pl.z + Math.sin(a * Math.PI / 8) * 2; if (x > 1 && z > 1 && x < S.world.w - 1 && z < S.world.h - 1 && !blocked(S.world, x, z, 0) && !blocked(S.world, x + 0.3, z + 0.3, 0) && !blocked(S.world, x - 0.3, z - 0.3, 0)) { human.x = x; human.z = z; break; } }
  for (const p of S.players) if (p.bot) { p.mech.x = human.x + 0.5; p.mech.z = human.z + 0.5; }
  run(S, 15);
  assert.ok(pl.done, `mast not planted (t ${pl.t.toFixed(1)})`);
  assert.ok(dist(human, pl) > 0.6, 'the human never stood on it');
});

test('bots: in extraction they wait for their human to head there, then the whole team gets in and the mission is won', () => {
  const { S, human, bots } = setup('m01-drop-zone', { bots: 2, tough: true });
  run(S, 8);
  for (const o of S.objectives) { o.done = true; }
  run(S, 0.2);
  assert.equal(S.phase, 'extract');
  const ex = S.def.extract, d0 = bots.map(b => dist(b, ex));
  run(S, 10);                                                     // the human holds at the drop point
  for (const [i, b] of bots.entries()) assert.ok(dist(b, ex) > d0[i] - 4 && dist(b, human) < 8, 'no bot runs off to the extraction alone');
  run(S, 150, S => (dist(human, ex) > 0.6 ? goTo(S, human, ex) : {}));
  assert.equal(S.phase, 'won', `bots at ${bots.map(b => dist(b, ex).toFixed(1))}, human at ${dist(human, ex).toFixed(1)}`);
});

test('bots: same seed → same fight', () => {
  const play = () => { const { S, bots } = setup('m01-drop-zone', { bots: 2, seed: 11 }); run(S, 30); return { kills: S.stats.kills, pos: bots.map(b => [b.x.toFixed(4), b.z.toFixed(4), b.kills, Math.round(b.dealt)]) }; };
  assert.deepEqual(play(), play());
});
