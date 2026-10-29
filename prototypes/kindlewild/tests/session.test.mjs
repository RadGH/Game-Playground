// The session (the player's hand: mana, loadout, cooldowns) and challenge objectives + stars.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../js/game/session.js';
import { setCell } from '../js/sim/world.js';
import { data, steps } from './helpers.mjs';

const levelById = (id) => data().levels.acts.flatMap(a => a.levels).find(l => l.id === id);
const challenge = (level, extra = {}) => createSession(data(), { mode: 'challenge', level, ...extra });

/** A tiny made-up level on the blank field, so goals can be tested one at a time. */
function miniLevel(over = {}) {
  return {
    id: 'test', name: 'Test', map: { W: 96, H: 96, seed: 5, recipe: 'blank', freezeTime: true, clock: 0.5 },
    villages: [{ at: [48, 60], people: 4, prebuilt: ['cottage', 'cottage', 'cottage', 'farm'] }],
    herds: [], spawns: [], mana: { start: 50, max: 100, regen: 1 },
    loadout: ['spell:fireball', 'spell:meteor', 'tool:inspect'],
    goals: [{ type: 'survive', secs: 3, text: 'Wait' }],
    stars: [{ type: 'win', text: 'win' }, { type: 'timeMax', secs: 1, text: 'fast' }, { type: 'manaUsedMax', n: 100, text: 'frugal' }],
    ...over,
  };
}
function runUntilResult(s, maxTicks) { for (let k = 0; k < maxTicks && !s.result; k++) s.step(); return s.result; }
function killAll(s, pred, cause = 'blast', by = 'test') { for (const c of s.sim.creatures.list) if (c.alive && pred(c)) s.sim.creatures.hurt(c, 1e6, cause, by); }
function flattenHouses(s) {
  const w = s.sim.world;
  for (const v of s.sim.village.list) for (const b of v.buildings) if (b.beds > 0) for (const c of b.cells) setCell(w, c.y * w.W + c.x, 0);
}

// ---------- the hand ----------

test('use() refuses a spell when out of mana and spends mana when it works', () => {
  const s = challenge(levelById('1-1'));
  const cost = data().spells.spells.meteor.cost;
  s.mana.cur = cost - 1;
  const no = s.use('spell:meteor', 80, 60);
  assert.equal(no.ok, false);
  assert.match(no.reason, /mana/i);
  assert.equal(s.mana.cur, cost - 1, 'nothing spent on a refusal');
  assert.equal(s.sim.spells.active.length, 0, 'nothing cast');
  s.mana.cur = 100;
  const yes = s.use('spell:meteor', 80, 60);
  assert.equal(yes.ok, true);
  assert.equal(yes.cost, cost);
  assert.ok(Math.abs(s.mana.cur - (100 - cost)) < 1e-6);
  assert.equal(s.stats.casts.meteor, 1);
});

test('a challenge loadout limits the tools: has() and use() refuse what is not in it', () => {
  const lv = levelById('1-1');
  const s = challenge(lv);
  for (const p of lv.loadout) assert.ok(s.has(p), p);
  assert.equal(s.has('spell:rain'), false);
  const r = s.use('spell:rain', 80, 80);
  assert.equal(r.ok, false);
  assert.match(r.reason, /unlock/i);
  assert.equal(s.sim.world.rain.length, 0);
  // extraTools add to it
  const s2 = challenge(lv, { extraTools: ['spell:rain'] });
  assert.ok(s2.has('spell:rain'));
});

test('a sandbox with "everything" has every page; without it only the unlocked ones', () => {
  const all = createSession(data(), { mode: 'sandbox', recipe: 'blank', W: 64, H: 64, seed: 1, everything: true });
  for (const p of data().grimoire.pages) assert.ok(all.has(p.id), p.id);
  const some = createSession(data(), { mode: 'sandbox', recipe: 'blank', W: 64, H: 64, seed: 1, unlocked: ['spell:fireball'] });
  assert.ok(some.has('spell:fireball'));
  assert.equal(some.has('spell:meteor'), false);
});

test('a cooldown refuses a recast until it has passed', () => {
  const s = challenge(levelById('1-1'));
  s.mana.cur = 100; s.mana.max = 1000;
  assert.equal(s.use('spell:meteor', 80, 60).ok, true);
  s.mana.cur = 100;
  const again = s.use('spell:meteor', 80, 60);
  assert.equal(again.ok, false);
  assert.equal(again.cooldown, true);
  assert.equal(s.mana.cur, 100, 'a refused recast costs nothing');
  assert.ok(s.cooldown('spell:meteor') > 0);
  steps(s, Math.ceil(data().spells.spells.meteor.cd * 30) + 1);
  if (!s.result) {
    s.mana.cur = 100;
    assert.equal(s.use('spell:meteor', 80, 60).ok, true, 'ready again');
  }
});

test('painting a material spends mana by the cells painted (mana rules on)', () => {
  const s = createSession(data(), { mode: 'sandbox', recipe: 'blank', W: 64, H: 64, seed: 1, everything: true, manaStart: 50 });
  const before = s.mana.cur;
  const r = s.use('material:wall_stone', 30, 30, { brush: 3 });
  assert.equal(r.ok, true);
  assert.ok(s.mana.cur < before);
  assert.ok(Math.abs(before - s.mana.cur - r.cost) < 1e-6);
});

test('mana regenerates up to the cap', () => {
  const s = challenge(levelById('1-1'));
  s.mana.cur = 0;
  steps(s, 30);
  assert.ok(Math.abs(s.mana.cur - s.mana.regen) < 0.01, `one second of regen (${s.mana.cur})`);
  s.mana.cur = s.mana.max - 0.01;
  steps(s, 30);
  assert.equal(s.mana.cur, s.mana.max);
});

test('a level\'s mana numbers are read from levels.json (start 13 in a copy)', () => {
  const lv = structuredClone(levelById('1-1'));
  lv.mana.start = 13; lv.mana.max = 77;
  const s = challenge(lv);
  // a player with no boons gets 75% of the written numbers
  assert.equal(s.mana.cur, Math.round(13 * 0.75));
  assert.equal(s.mana.max, Math.round(77 * 0.75));
});

test('mana boons widen a level\'s pool and flow (cfg.manaScale / regenScale)', () => {
  const lv = structuredClone(levelById('1-1'));
  lv.mana = { start: 40, max: 100, regen: 2 };
  const s = createSession(data(), { mode: 'challenge', level: lv, manaScale: 1.25, regenScale: 1.15 });
  assert.equal(s.mana.max, 125);
  assert.equal(s.mana.cur, 50);
  assert.equal(s.mana.regen, 2.3);
});

test('placing a creature costs its mana and puts it there', () => {
  const s = createSession(data(), { mode: 'sandbox', recipe: 'blank', W: 64, H: 64, seed: 1, everything: true, manaStart: 50 });
  const r = s.use('creature:sheep', 30, 30);
  assert.equal(r.ok, true);
  assert.equal(r.creature.sp.id, 'sheep');
  assert.ok(Math.abs(50 - s.mana.cur - data().creatures.species.sheep.cost) < 1e-6);
  assert.equal(s.use('creature:fish', 30, 30).ok, false, 'fish need water');
});

// ---------- objectives ----------

function killLevel() {
  return miniLevel({
    spawns: [{ species: 'goblin', count: 12, at: [20, 20], spread: 4 }],
    goals: [{ type: 'kill', team: 'monster', pct: 1, text: 'Wipe them out' }],
    stars: [{ type: 'win' }, { type: 'killedBy', team: 'monster', by: ['meteor'], count: 6 }, { type: 'housesLostMax', n: 0 }],
  });
}

test('kill goal: the level is won when enough monsters die (and the stars are evaluated)', () => {
  const s = challenge(killLevel());
  steps(s, 10);
  assert.equal(s.result, null);
  const monsters = s.sim.creatures.list.filter(c => c.alive && c.team === 'monster');
  assert.equal(monsters.length, 12);
  // half of them "by meteor" for the second star, the rest by anything
  monsters.slice(0, 6).forEach(c => s.sim.creatures.hurt(c, 1e6, 'blast', 'meteor'));
  steps(s, 10);
  assert.equal(s.result, null, 'not done with half left');
  killAll(s, c => c.team === 'monster');
  runUntilResult(s, 30);
  assert.ok(s.result, 'finished');
  assert.equal(s.result.won, true);
  assert.deepEqual(s.result.stars, [true, true, true]);
  assert.equal(s.result.starCount, 3);
});

test('kill goal stars: kills by the wrong cause do not earn the "by meteor" star', () => {
  const s = challenge(killLevel());
  steps(s, 10);
  killAll(s, c => c.team === 'monster', 'blast', 'fireball');
  runUntilResult(s, 30);
  assert.equal(s.result.won, true);
  assert.equal(s.result.stars[1], false);
});

test('kill goal on a real level (1-1) reports progress as monsters die', () => {
  const s = challenge(levelById('1-1'));
  steps(s, 10);
  const monsters = s.sim.creatures.list.filter(c => c.alive && c.team === 'monster');
  assert.ok(monsters.length > 5);
  monsters.slice(0, 5).forEach(c => s.sim.creatures.hurt(c, 1e6, 'blast', 'meteor'));
  steps(s, 20);
  const g = s.objectives.status().find(g => g.type === 'kill');
  assert.equal(g.done, false);
  assert.ok(g.progress > 0 && g.progress < 0.5, `progress ${g.progress}`);
});

test('protect goal: the level fails when houses drop below the minimum', () => {
  const s = challenge(levelById('1-1'));
  steps(s, 10);
  flattenHouses(s);
  runUntilResult(s, 200);
  assert.ok(s.result, 'finished');
  assert.equal(s.result.won, false);
  assert.ok(s.result.reason, 'it says why');
  // and use() refuses once the level is over
  assert.equal(s.use('spell:fireball', 10, 10).ok, false);
});

test('survive goal completes after the time; stars: win yes, too slow no, mana kept yes', () => {
  const s = challenge(miniLevel());
  runUntilResult(s, 30 * 5);
  assert.ok(s.result);
  assert.equal(s.result.won, true);
  assert.ok(s.result.secs >= 3);
  assert.deepEqual(s.result.stars, [true, false, true]);
  assert.equal(s.result.starCount, 2);
});

test('survive goal is not done early', () => {
  const s = challenge(miniLevel());
  steps(s, 60);
  assert.equal(s.result, null);
  const g = s.objectives.status()[0];
  assert.ok(g.progress > 0.5 && g.progress < 1);
});

test('stars read the level: housesLostMax counts houses lost during the level', () => {
  const lv = miniLevel({ goals: [{ type: 'survive', secs: 4, text: 'Wait' }], stars: [{ type: 'win' }, { type: 'housesLostMax', n: 0 }, { type: 'aliveMin', species: 'villager', n: 1 }] });
  const s = challenge(lv);
  steps(s, 10);
  const v = s.sim.village.list[0];
  const b = v.buildings.find(b => b.kind === 'cottage');
  for (const c of b.cells) setCell(s.sim.world, c.y * 96 + c.x, 0);
  runUntilResult(s, 30 * 6);
  assert.equal(s.result.won, true);
  assert.deepEqual(s.result.stars, [true, false, true]);
});

test('a time limit loses the level when the win goals are not done', () => {
  const lv = miniLevel({ goals: [{ type: 'grow', species: 'sheep', count: 500, text: 'Lots of sheep' }], timeLimit: 2, failText: 'Too slow' });
  const s = challenge(lv);
  runUntilResult(s, 30 * 4);
  assert.equal(s.result.won, false);
  assert.equal(s.result.reason, 'Too slow');
});

test('grow goal completes when the species count reaches the target', () => {
  const lv = miniLevel({ goals: [{ type: 'grow', species: 'sheep', count: 5, text: 'Five sheep' }] });
  const s = challenge(lv);
  steps(s, 10);
  assert.equal(s.result, null);
  for (let k = 0; k < 5; k++) s.sim.creatures.add('sheep', 20 + k, 20);
  runUntilResult(s, 20);
  assert.equal(s.result?.won, true);
});

test('people goal fails when too many villagers die', () => {
  const lv = miniLevel({ goals: [{ type: 'survive', secs: 30, text: 'Wait' }, { type: 'people', min: 3, text: 'Keep 3' }] });
  const s = challenge(lv);
  steps(s, 10);
  killAll(s, c => c.sp.kind === 'person');
  runUntilResult(s, 30);
  assert.equal(s.result?.won, false);
});

test('contain goal fails when the material enters the zone', () => {
  const lv = miniLevel({ goals: [{ type: 'survive', secs: 30, text: 'Wait' }, { type: 'contain', material: 'lava', zone: [20, 20, 6], text: 'No lava', failText: 'Lava got in' }] });
  const s = challenge(lv);
  steps(s, 40);
  assert.equal(s.result, null);
  setCell(s.sim.world, 20 * 96 + 21, s.sim.M.id.lava);
  runUntilResult(s, 60);
  assert.equal(s.result?.won, false);
  assert.equal(s.result.reason, 'Lava got in');
});

test('timed spawns arrive on time', () => {
  const lv = miniLevel({ spawns: [{ species: 'wolf', count: 3, at: [20, 20], time: 1 }], goals: [{ type: 'survive', secs: 30, text: 'Wait' }] });
  const s = challenge(lv);
  steps(s, 20);
  assert.equal(s.sim.creatures.counts.wolf || 0, 0);
  steps(s, 20);
  assert.equal(s.sim.creatures.counts.wolf, 3);
});

test('every real challenge level builds and runs 5 seconds without throwing', () => {
  for (const lv of data().levels.acts.flatMap(a => a.levels)) {
    const s = challenge(lv);
    assert.ok(s.objectives, lv.id);
    assert.equal(s.objectives.status().length, lv.goals.length);
    steps(s, 150);
    assert.ok(s.result === null || typeof s.result.won === 'boolean');
  }
});
