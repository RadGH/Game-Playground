// Deepmark round D8 — the Endless Deep (js/rules/deep.js, data/world.json endless). Pure (node):
//   node --test prototypes/deepmark/tests/deep.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero } from '../js/rules/hero.js';
import { ensureTrip, afterDescent } from '../js/rules/journey.js';
import { simDungeon, populateDungeon } from '../js/rules/sim-place.js';
import { floorLevels } from '../js/rules/zones.js';
import {
  depthScale, unitScale, deepRow, modifiersOf, modsTotal, worthOf, createDeepRun, spawnGuardian, guardianOf, deepDrops,
  deepReward, deepUnlocked, openTo, noteDepth, deepRecord, parSeconds, guardianSpot,
} from '../js/rules/deep.js';
import { sayOf } from '../js/rules/bossfight.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';
import { createWorld } from '../../oathwild/js/rules/combat.js';
import { levelGate, canWear } from '../../oathwild/js/rules/proficiency.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const purposes = J('../../../dungeonkit/data/purposes.json'), TOWN = J('../data/town.json');
const { rules, D } = await bootDeepmark({ seed: 7 });
const E = D.world.endless, cap = D.levels.cap;

test('depthScale: depth 1 suits a hero who just beat the act; a level a depth to the cap + overCap, then health and damage climb with no ceiling; loot a level a depth', () => {
  const d1 = depthScale(D, 1);
  assert.equal(d1.level, E.baseLevel); assert.equal(d1.hp, 1); assert.equal(d1.dmg, 1); assert.equal(d1.ilvl, E.ilvlBase);
  assert.ok(d1.recommended <= 12, 'a hero fresh from Lord Hadric (level 10-12) is at depth 1\'s level');
  let prev = d1;
  for (let d = 2; d <= 400; d++) {
    const s = depthScale(D, d);
    assert.ok(s.level >= prev.level, `depth ${d}: the level never falls`);
    assert.ok(s.hp > prev.hp && s.dmg > prev.dmg, `depth ${d}: tougher every depth`);
    assert.equal(s.ilvl, prev.ilvl + E.perDepth.ilvl, `depth ${d}: loot a level up`);
    assert.ok(s.top <= cap + E.overCap, `depth ${d}: never past the cap + ${E.overCap}`);
    assert.ok(s.reqIlvl <= cap, 'what loot asks is never past the hero cap');
    assert.ok(s.recommended <= cap);
    assert.equal(s.top - s.level, s.floors - 1, 'a level a floor');
    prev = s;
  }
  const far = depthScale(D, 1000);
  assert.ok(far.hp > 50 && far.dmg > 30, 'no ceiling');
  assert.equal(depthScale(D, 2.7).depth, 2); assert.equal(depthScale(D, -5).depth, 1);
  // bigger floors deeper down
  assert.ok(depthScale(D, 40).floors >= depthScale(D, 1).floors && depthScale(D, 40).rooms > depthScale(D, 1).rooms);
});

test('above the stat level a monster grows like a hero (measured), not like Oathwild\'s 32 % a level', () => {
  const at = unitScale(D, E.statLevel);
  assert.deepEqual([at.stat, at.hp, at.dmg, at.xp], [E.statLevel, 1, 1, 1]);
  const u = unitScale(D, E.statLevel + 10);
  assert.equal(u.stat, E.statLevel);
  assert.ok(Math.abs(u.hp - Math.pow(E.heroGrowth.hp, 10)) < 1e-9 && u.hp < Math.pow(1.316, 10) / 3);
  assert.equal(unitScale(D, 5).stat, 5, 'below it nothing changes (act 1 is Oathwild\'s own curve)');
});

test('the old ?depth bug: a floor below another is always a level deeper (the kit\'s curve check never dips)', () => {
  assert.deepEqual(floorLevels([30, 31], 3), [30, 31, 32]);
  assert.deepEqual(floorLevels([8, 10], 3), [8, 9, 10], 'the Broken Keep unchanged');
  assert.deepEqual(floorLevels([1, 3], 2), [1, 3], 'the cellar unchanged');
  for (let n = 1; n <= 5; n++) { const L = floorLevels([7, 7], n); for (let i = 1; i < L.length; i++) assert.ok(L[i] > L[i - 1]); }
});

test('every depth 1..50 and some far ones builds, passes the Dungeon Kit\'s checks, mixes templates, and the same seed + depth is the same place', () => {
  const seen = new Set();
  for (const depth of [...Array.from({ length: 50 }, (_, i) => i + 1), 75, 120, 333, 1000, 5000]) {
    const seed = 900 + depth * 13;
    const S = simDungeon(D, purposes, { depth, seed });
    const v = validateDungeon(S.made.plan);
    assert.ok(v.ok, `depth ${depth}: ${v.checks.filter(c => !c.ok).map(c => c.id).join(', ')}`);
    assert.equal(S.deep.depth, depth);
    assert.equal(S.made.brief.levels.length, S.deep.floors);
    assert.deepEqual(S.made.brief.levels.map(l => l.monsterLevel), floorLevels([S.deep.level, S.deep.top], S.deep.floors));
    assert.ok(new Set(S.row.mix).size >= 2 || S.deep.floors === 1, `depth ${depth}: its floors mix templates (${S.row.mix})`);
    assert.ok(S.made.plan.name.includes(`depth ${depth}`));
    seen.add(S.row.template);
    if (depth % 10 === 3) {
      const again = simDungeon(D, purposes, { depth, seed });
      assert.equal(JSON.stringify(again.made.plan.grid.cells), JSON.stringify(S.made.plan.grid.cells), 'same seed + depth = same layout');
      assert.deepEqual(again.arrive, S.arrive);
      assert.deepEqual(again.mods, S.mods);
    }
  }
  assert.ok(seen.size >= 5, `many templates lead the depths (${[...seen]})`);
  assert.deepEqual(deepRow(D, 7, 3), deepRow(D, 7, 3));
});

test('modifiers: none before fromDepth, more deeper down, seeded by the depth alone; their effects multiply', () => {
  assert.deepEqual(modifiersOf(D, 1), []);
  assert.deepEqual(modifiersOf(D, E.modifiers.fromDepth - 1), []);
  assert.equal(modifiersOf(D, E.modifiers.fromDepth).length, 1);
  assert.equal(modifiersOf(D, 30).length, 3);
  assert.deepEqual(modifiersOf(D, 17), modifiersOf(D, 17));
  for (const d of [5, 20, 40]) { const ids = modifiersOf(D, d).map(m => m.id); assert.equal(new Set(ids).size, ids.length, 'never twice'); }
  for (const d of [5, 20, 40]) for (const m of modifiersOf(D, d)) assert.ok(m.name && m.text && !/[A-Z]{3}/.test(m.text), 'player words');
  const K = modsTotal([{ hp: 1.2 }, { hp: 0.85, worth: 0.75 }, { bossExtra: 1 }]);
  assert.ok(Math.abs(K.hp - 1.02) < 1e-9); assert.equal(K.worth, 0.75); assert.equal(K.bossExtra, 1); assert.equal(K.dmg, 1);
});

test('a depth filled: monsters at their real level (stat level under the hood), no boss waiting, the bar fills by worth, the guardian rises near the hero, its fight is designed', () => {
  const S = simDungeon(D, purposes, { depth: 16, seed: 77 });
  const w = createWorld(rules, { seed: 5 });
  const r = populateDungeon(w, D, S, { heroLevel: 25 });
  assert.equal(r.bossId, null, 'no boss in the plan\'s room');
  const mons = [...w.units.values()].filter(u => u.kind === 'monster');
  assert.equal(mons.length, r.monsters); assert.ok(mons.length > 20);
  assert.ok(mons.every(u => u.level >= S.deep.level && u.level <= S.deep.top + 1), 'shown at the depth\'s levels');
  assert.ok(mons.every(u => u.rank !== 'boss'));
  const hero = { x: S.arrive.x, z: S.arrive.z, downed: null, facing: S.facing };
  let spawned = null;
  const run = createDeepRun({ D, world: w, S, heroes: () => [hero], spawn: near => (spawned = spawnGuardian(w, D, S, near, { seed: 77 })) });
  assert.ok(run.goal > 5 && run.goal < run.total, `goal ${run.goal} of ${run.total}`);
  const K = modsTotal(S.mods);
  const elite = mons.find(u => u.rank === 'champion'), plain = mons.find(u => u.rank === 'normal' && !u.dmNamed);
  if (elite) assert.ok(worthOf(D, elite, K) > worthOf(D, plain, K), 'an elite is worth more');
  let n = 0;
  for (const u of mons) { if (run.state().phase !== 'hunt') break; const out = run.onDeath(u.id, hero); n++; if (out?.guardian) break; }
  assert.equal(run.state().phase, 'guardian');
  assert.ok(n < mons.length, 'the guardian comes before every monster is dead');
  assert.ok(spawned && spawned.rank === 'boss' && spawned.dmGuardian, 'the guardian');
  assert.equal(spawned.level, S.deep.top + D.world.bossStep);
  assert.ok(D.bosses.fights[spawned.defId], 'its fight is designed');
  assert.deepEqual({ id: spawned.defId, name: spawned.name }, guardianOf(D, 16, 77));
  const dist = Math.hypot(spawned.x - hero.x, spawned.z - hero.z);
  assert.ok(dist >= 4 && dist <= 10.5, `it rises near the hero (${dist.toFixed(1)} m)`);
  const ahead = Math.abs(Math.atan2(Math.sin(Math.atan2(spawned.x - hero.x, spawned.z - hero.z) - hero.facing), Math.cos(Math.atan2(spawned.x - hero.x, spawned.z - hero.z) - hero.facing)));
  assert.ok(ahead <= 2.6, `in front of the hero rather than behind (${ahead.toFixed(2)} rad off its facing)`);
  assert.ok(S.sees({ x: hero.x, z: hero.z }, spawned), 'in sight of the hero');
  assert.ok(S.walk.walkable(spawned.x, spawned.z));
  assert.equal(run.onDeath(mons.at(-1).id, hero), null, 'kills after the bar is full add nothing');
  const done = run.guardianDown();
  assert.equal(run.state().phase, 'done'); assert.equal(typeof done.swift, 'boolean');
  assert.equal(run.guardianDown(), null, 'once');
  assert.ok(parSeconds(D, S.deep) >= 300);
});

test('loot in a depth: the depth\'s item level (affix tiers keep opening), never asking a level past the cap; the guardian\'s reward fits the class', () => {
  const c = createHero(rules, D, { cls: 'ranger', name: 'Deep' }, makeRng(4));
  c.level = cap;
  const rng = makeRng(9);
  const S = { deep: depthScale(D, 60), mods: [] };
  let items = [];
  for (let i = 0; i < 40; i++) items.push(...deepDrops(rules, D, S, { table: 'humanoid', level: 5, char: c, rng, monster: 'skeleton_warrior' }).items);
  const gear = items.filter(it => it.ilvl);
  assert.ok(gear.length > 5);
  assert.ok(gear.every(it => it.ilvl >= S.deep.ilvl - 2), 'rolled at the depth\'s item level, not the monster\'s');
  assert.ok(gear.every(it => levelGate(rules, it) <= cap), 'never asks past the cap');
  const R = deepReward(rules, D, c, S.deep, { swift: true, rng: makeRng(3) });
  assert.ok(R.guaranteed, 'a guaranteed piece');
  assert.ok(['rare', 'legendary'].includes(R.guaranteed.rarity));
  assert.ok(canWear(rules, c, R.guaranteed, {}).ok, 'the hero can wear it now');
  assert.ok(R.items.length >= 1 + E.reward.extra, 'and the extra rolls (+1 swift)');
  assert.ok(R.gold > E.reward.gold[0]);
  // a young hero at depth 1: still wearable
  const y = createHero(rules, D, { cls: 'mage', name: 'Young' }, makeRng(5)); y.level = 11;
  const r1 = deepReward(rules, D, y, depthScale(D, 1), { rng: makeRng(8) });
  assert.ok(r1.guaranteed && canWear(rules, y, r1.guaranteed, {}).ok);
});

test('the record: open once Lord Hadric falls; best + 1 open; times kept; a depth never counts as the reeve\'s cellar', () => {
  const c = createHero(rules, D, { cls: 'warrior', name: 'R' }, makeRng(2));
  ensureTrip(c, TOWN);
  assert.equal(deepUnlocked(D, c), false);
  (c.dm.trip.cleared ||= {})['broken-keep'] = true;
  assert.equal(deepUnlocked(D, c), true);
  assert.equal(openTo(c), 1);
  let r = noteDepth(c, 1, 420, false);
  assert.deepEqual([r.best, r.newBest, r.opens], [1, true, 2]);
  r = noteDepth(c, 1, 300, true);
  assert.equal(r.newBest, false); assert.equal(deepRecord(c).times[1], 300); assert.equal(deepRecord(c).runs, 2);
  noteDepth(c, 2, 500);
  assert.equal(openTo(c), 3);
  // the reeve's first task is the cellar's only
  c.dm.trip.quests = { [TOWN.quest.id]: { state: 'active' } };
  afterDescent(c, TOWN, { cleared: true, owner: 'deep' });
  assert.equal(c.dm.trip.quests[TOWN.quest.id].state, 'active');
});

test('round D8b: the guardian rises in front of the hero, 7-10 m off, in sight, on walkable ground — wherever the hero stands in many depths', () => {
  let ahead = 0, n = 0;
  for (const depth of [1, 4, 9, 16, 22, 31, 47]) {
    const S = simDungeon(D, purposes, { depth, seed: 300 + depth });
    // every room's heart, the hero facing each of four ways
    for (const room of S.Dg.plan.rooms.slice(0, 6)) {
      const at = room.heart || room.center || null; if (!at) continue;
      const st = S.walk.standAt(at[0], at[1]);
      for (const facing of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const p = guardianSpot(S, { x: st.x, z: st.z, facing });
        const d = Math.hypot(p.x - st.x, p.z - st.z);
        assert.ok(S.walk.walkable(p.x, p.z), `depth ${depth}: on the walk`);
        assert.ok(d >= 3.9 && d <= 10.6, `depth ${depth} ${room.id}: ${d.toFixed(1)} m`);
        assert.ok(S.sees({ x: st.x, z: st.z }, p), `depth ${depth} ${room.id}: in sight`);
        const off = Math.abs(Math.atan2(Math.sin(Math.atan2(p.x - st.x, p.z - st.z) - facing), Math.cos(Math.atan2(p.x - st.x, p.z - st.z) - facing)));
        if (off <= 1.1) ahead++;
        n++;
      }
    }
  }
  assert.ok(n > 40 && ahead / n >= 0.8, `mostly straight ahead (${ahead} of ${n} within 60°)`);
});

test("round D8b: a guardian's words vary with its name (each depth names it anew), the same on every page", () => {
  for (const id of D.world.endless.guardians) {
    const F = D.bosses.fights[id];
    for (const P of F.phases) assert.ok(P.says?.length >= 3, `${id}: variants`);
    const words = new Set();
    for (let depth = 1; depth <= 30; depth++) words.add(sayOf(F.phases[0], guardianOf(D, depth, 7).name));
    assert.ok(words.size >= 3, `${id}: ${words.size} different openings over 30 depths`);
    assert.equal(sayOf(F.phases[0], 'Vorm the Hollow'), sayOf(F.phases[0], 'Vorm the Hollow'));
  }
});
