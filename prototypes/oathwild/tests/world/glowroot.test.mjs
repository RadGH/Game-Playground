// node --test prototypes/oathwild/tests/world/glowroot.test.mjs
// The Glowroot Caverns (K1, Dungeon Kit, 2026-12-04) as data and ground (dungeonkit README "How Oathwild builds a dungeon"
// step 7): the baked plan is what the kit builds today and passes every kit check, every spawn fits on the walk grid,
// and a hero walks from the cave mouth to the boss once the lever is pulled (and not before).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bake } from '../../tools/bake-dungeon.mjs';
import { compactPlan } from '../../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../../dungeonkit/js/validate.js';
import { buildKitDungeon } from '../../js/world/dungeon/kit.js';
import { rules } from '../rules/setup.mjs';

const spec = JSON.parse(readFileSync(new URL('../../data/dungeons/glowroot.json', import.meta.url), 'utf8'));
const baked = JSON.parse(readFileSync(new URL('../../' + spec.plan, import.meta.url), 'utf8'));

test('the baked plan is current and passes every kit check', () => {
  const { plan, v } = bake('glowroot');
  assert.ok(v.ok, v.checks.filter(c => !c.ok).map(c => c.id + ': ' + c.problems.join('; ')).join(' | '));
  assert.equal(JSON.stringify(compactPlan(plan)), JSON.stringify(baked), 'data/dungeons/glowroot.plan.json is out of date: node tools/bake-dungeon.mjs glowroot');
  assert.ok(validateDungeon(buildKitDungeon(baked).kit).ok);
});

test('every monster is a real monster, every spawn fits, levels follow the band', () => {
  const D = buildKitDungeon(baked);
  const M = rules.data.monsters.monsters;
  let n = 0;
  for (const pk of D.encounters.packs) for (const m of pk.members) {
    n++;
    assert.ok(M[m.monster], `${m.monster} is in data/monsters.json`);
    assert.ok(D.walk.fits(m.at[0], m.at[1], 0.7), `${pk.id} ${m.monster} fits at ${m.at}`);
    assert.ok(m.level >= spec.levels[0] && m.level <= spec.bossLevel, `${m.monster} level ${m.level} inside ${spec.levels[0]}-${spec.bossLevel}`);
  }
  assert.ok(n >= 30, `${n} monsters`);
  const boss = D.encounters.packs.find(p => p.kind === 'boss');
  assert.equal(boss.members.find(m => m.rank === 'boss').monster, 'deep_troll');
  for (const pk of D.encounters.packs.filter(p => p.patrol)) for (const p of pk.patrol) assert.ok(D.walk.standAt(p[0], p[1]), 'patrol points on the floor');
  for (const l of D.kit.loot) assert.ok(D.walk.standAt(l.at[0], l.at[2]), `${l.id} reachable`);
  for (const h of D.kit.hazards.filter(x => x.size && !x.pit)) assert.ok(h.tell, `${h.id} has a visible tell`);
});

test('a hero walks from the cave mouth to the boss — only with the lever pulled', () => {
  const D = buildKitDungeon(baked);
  const start = D.plan.entrances.find(e => e.id === 'main');
  const boss = D.kit.encounters.find(e => e.kind === 'boss');
  const goal = D.walk.standAt(boss.home[0], boss.home[2], 0.7);
  const from = D.walk.standAt(start.at[0], start.at[1], 0.7);
  const gate = D.plan.features.find(f => f.kind === 'gate' && f.opens === 'lever');
  assert.equal(D.state.open[gate.id], false);
  assert.equal(D.pather.path(from, goal), null, 'the shut gate blocks the way');
  D.pullLever(gate.lever);
  const route = D.pather.path(from, goal);
  assert.ok(route && route.points.length > 10, 'a walking path to the boss');
  const path = route.points.map(([x, z]) => ({ x, z }));
  // walk it with the game's own ground: every step settles where it was meant to go
  let at = { x: from.x, z: from.z };
  for (const p of path) {
    for (let k = 0; k < 40 && Math.hypot(p.x - at.x, p.z - at.z) > 0.3; k++) {
      const d = Math.hypot(p.x - at.x, p.z - at.z), s = Math.min(0.5, d);
      at = D.walk.settle(at, { x: at.x + (p.x - at.x) / d * s, z: at.z + (p.z - at.z) / d * s }, { body: 0.4 });
    }
  }
  assert.ok(Math.hypot(at.x - goal.x, at.z - goal.z) < 1.5, `reached the boss (${at.x.toFixed(1)}, ${at.z.toFixed(1)} vs ${goal.x}, ${goal.z})`);
});
