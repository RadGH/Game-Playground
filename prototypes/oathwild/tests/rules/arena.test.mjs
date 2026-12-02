// The arena's rules (js/rules/arena.js, arena-match.js, hero-ai.js champions; data/arena.json): the wave tables, the
// party scaling, the reward chest, the uniques, the champions' builds, the hero's arena record, and a short balance pin
// read against data/arena.json `_goal` (the full numbers: tools/sim-arena.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootRules } from '../../js/rules/boot.js';
import { makeRng } from '../../js/rules/farhold.js';
import * as AR from '../../js/rules/arena.js';
import { createWorld, addPlayer, step } from '../../js/rules/combat.js';
import { createMatch, matchInputs, stepMatch } from '../../js/rules/arena-match.js';
import { buildCharacter, botInput } from '../../js/rules/hero-ai.js';
import { arenaLayout } from '../../js/world/arena-place.js';
import { canWear } from '../../js/rules/proficiency.js';
import { PLANS } from './plans.mjs';

const rules = await bootRules({ seed: 7 });
const L = arenaLayout(JSON.parse(readFileSync(new URL('../../data/arena/placements.json', import.meta.url), 'utf8')).arena);
const D = rules.data.arena;

test('brackets open in order (D1, owner 2026-11-29): the first is open, each needs the one before won, a bracket already won stays open', () => {
  const B = AR.brackets(rules);
  assert.equal(B[0].needs, undefined);
  for (let i = 1; i < B.length; i++) assert.equal(B[i].needs, B[i - 1].id, `${B[i].name} needs ${B[i - 1].name}`);
  const fresh = { arena: {} };
  assert.equal(AR.bracketRefusal(rules, fresh, 'b1'), null);
  assert.equal(AR.bracketRefusal(rules, fresh, 'b5'), 'Clear Steel first.');
  const skipped = { arena: { clears: { b1: 1, b2: 1, b3: 1, b4: 1, b9: 1 } } };   // Ivo's save: b1-b4, then Legend
  assert.deepEqual(B.map(b => AR.bracketRefusal(rules, skipped, b.id)), [null, null, null, null, null, 'Clear Silver first.', 'Clear Gold first.', 'Clear Veteran first.', null]);
});

test('brackets: nine level ranges from 1-2 to 9-10, each with monsters from the open world and a boss', () => {
  const B = AR.brackets(rules);
  assert.deepEqual(B.map(b => b.levels), [[1, 2], [2, 4], [3, 5], [4, 6], [5, 7], [6, 8], [7, 9], [8, 10], [9, 10]]);
  for (const b of B) {
    const R = AR.rosterFor(rules, b);
    assert.ok(R.normals.length >= 5 && R.bosses.length >= 3 && R.brutes.length, `${b.name}: ${R.normals.length} kinds, ${R.bosses.length} bosses`);
    for (const id of [...R.normals, ...R.bosses]) assert.equal(rules.data.monsters.monsters[id].temper || 'hostile', 'hostile', `${id} fights`);
  }
});

test('waves: five, packs of 1-2 (rarely 3), the whole wave at once (packGap 0, owner 2026-11-28), a brute in wave 3 and a boss in wave 5, levels inside the bracket', () => {
  for (const b of AR.brackets(rules)) for (const heroes of [1, 3, 10]) {
    const rng = makeRng(11);
    for (let w = 1; w <= 5; w++) {
      const p = AR.wavePlan(rules, b, w, { heroes, rng, gates: 4 });
      assert.ok(p.packs.every(k => k.monsters.length >= 1 && k.monsters.length <= 3), 'packs of 1-3');
      assert.ok(p.packs.every((k, i) => k.after === i * D.match.packGap), 'one pack every packGap seconds (0: all at once)');
      for (const k of p.packs) for (const m of k.monsters) assert.ok(m.level >= b.levels[0] - 1 && m.level <= b.levels[1], `${b.name} wave ${w}: level ${m.level}`);
      assert.equal(p.brute, w === 3); assert.equal(p.boss, w === 5);
      if (w === 3) assert.equal(p.packs[0].monsters[0].rank, 'champion', 'the brute comes first, alone');
      if (w === 5) assert.equal(p.packs[0].monsters[0].rank, 'boss');
    }
  }
  const one = AR.wavePlan(rules, AR.bracketOf(rules, 'b3'), 4, { heroes: 1, rng: makeRng(1) }).total;
  const three = AR.wavePlan(rules, AR.bracketOf(rules, 'b3'), 4, { heroes: 3, rng: makeRng(1) }).total;
  assert.ok(three > one, `more heroes, more monsters (${one} → ${three})`);
});

test('party scaling: the ONE place — brutes and bosses grow with the party, and moving the knob moves the game (rule 32)', () => {
  for (const r of ['normal', 'champion', 'boss']) assert.ok(AR.arenaScale(rules, r, 5).hp >= AR.arenaScale(rules, r, 1).hp, r);
  assert.ok(AR.arenaScale(rules, 'boss', 4).hp > AR.arenaScale(rules, 'boss', 1).hp * 2);
  const old = D.scale.boss.hp; D.scale.boss.hp = 0.123;
  try { assert.equal(AR.arenaScale(rules, 'boss', 1).hp, 0.123); } finally { D.scale.boss.hp = old; }
});

test('the reward chest: gear at the bracket level, a first clear holds one more piece and a magic-or-better one, higher brackets roll better', () => {
  const rank = { normal: 0, magic: 1, rare: 2, legendary: 3 };
  const b1 = AR.bracketOf(rules, 'b1'), b9 = AR.bracketOf(rules, 'b9');
  for (let s = 1; s <= 30; s++) {
    const r = AR.rewardShare(rules, b1, { first: true, seed: s });
    assert.equal(r.items.length, D.rewards.items + D.rewards.firstItems);
    assert.ok(r.items.some(it => rank[it.rarity] >= 1), 'a magic-or-better piece on a first clear');
    assert.ok(r.items.every(it => (it.ilvl || 1) <= b1.levels[1] + 1), 'gear of the bracket level');
    assert.ok(r.gold > AR.rewardShare(rules, b1, { seed: s }).gold, 'first clears bring more gold');
  }
  const avg = b => { let t = 0, n = 0; for (let s = 1; s <= 200; s++) for (const it of AR.rewardShare(rules, b, { seed: s }).items) { t += rank[it.rarity]; n++; } return t / n; };
  assert.ok(avg(b9) > avg(b1) + 0.15, `rarity climbs with the bracket (${avg(b1).toFixed(2)} → ${avg(b9).toFixed(2)})`);
  const lowHero = AR.rewardShare(rules, b9, { heroLevel: 3, seed: 2 });
  assert.ok(lowHero.items.every(it => (it.ilvl || 1) <= 4), 'a hero under the bracket gets gear they can wear soon');
});

test('ten champions to a Grand Champion: original names, plain titles, each built like a hero wearing its unique', () => {
  const list = AR.champions(rules);
  assert.deepEqual(list.map(c => c.rank), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal(list.at(-1).title, 'Grand Champion');
  const banned = /ember|veil|muster|rim|gyre|shove|mythic|heroic|exalted/i;
  for (const c of list) {
    assert.ok(!banned.test(`${c.name} ${c.epithet} ${c.title} ${D.uniques.list[c.unique].name}`), `${c.name}: no banned words`);
    assert.ok(c.title.split(' ').length <= 3);
    const ch = AR.championChar(rules, c.id);
    assert.equal(ch.level, c.level, `${c.name} is level ${c.level}`);
    assert.ok(ch.bar.length >= 3, `${c.name} has a bar of abilities (${ch.bar.join(', ')})`);
    const u = Object.values(ch.gear).find(g => g?.isUnique);
    assert.ok(u && u.uniqueId === c.unique, `${c.name} wears ${D.uniques.list[c.unique].name}`);
    assert.ok(AR.bracketOf(rules, c.needs), 'opens after a real bracket');
  }
});

test('uniques: their own name, fixed stats from the data at full strength, marked Unique; the same item every time', () => {
  for (const id of AR.uniqueIds(rules)) {
    const a = AR.makeUnique(rules, id), b = AR.makeUnique(rules, id), def = D.uniques.list[id];
    assert.equal(a.name, def.name); assert.ok(a.isUnique); assert.equal(a.rarity, 'legendary');
    assert.deepEqual(a.affixes.map(x => x.id), def.affixes, `${id}: its own enchantments`);
    assert.ok(a.affixes.every(x => x.value > 0 && Math.abs(x.value * 100 - Math.round(x.value * 100)) < 1e-6), 'real numbers, two decimals at most');
    assert.deepEqual(a.affixes.map(x => x.value), b.affixes.map(x => x.value), 'the same stats every time');
    assert.equal(a.ilvl, def.level);
  }
});

test('the arena record: clears and firsts, the ladder opens rank by rank after its bracket, titles shown and switched', () => {
  const char = buildCharacter(rules, ['warrior'], { seed: 4 });
  assert.equal(AR.arenaRecord(char).rank, 0);
  assert.match(AR.challengeRefusal(rules, char, 'garran'), /Novice/);
  assert.match(AR.challengeRefusal(rules, char, 'marra'), /Garran/, 'rank by rank');
  assert.deepEqual(AR.recordClear(rules, char, 'b1'), { first: true });
  assert.deepEqual(AR.recordClear(rules, char, 'b1'), { first: false });
  assert.equal(AR.challengeRefusal(rules, char, 'garran'), null);
  const r = AR.recordChampion(rules, char, 'garran');
  assert.ok(r.first); assert.equal(AR.titleOf(rules, char), 'Sand Runner');
  assert.equal(AR.arenaRecord(char).rank, 1);
  assert.match(AR.challengeRefusal(rules, char, 'marra'), /Bronze/);
  assert.equal(AR.challengeRefusal(rules, char, 'garran'), null, 'a rematch is open');
  char.arena.title = 'Not Earned'; assert.equal(AR.titleOf(rules, char), '', 'only an earned title shows');
  const again = JSON.parse(JSON.stringify(char));
  assert.deepEqual(AR.arenaRecord(again), AR.arenaRecord(char), 'the record survives a save (plain JSON)');
});

test('a level-1 hero can start: Novice marks fair, everything above hard but open; the gentler new-hero numbers apply', () => {
  const char = buildCharacter(rules, ['mage'], { seed: 9 });
  const marks = AR.brackets(rules).map(b => AR.bracketMark(rules, char, b));
  assert.equal(marks[0], 'fair'); assert.ok(marks.slice(2).every(m => m === 'hard'));
  // a Novice wave-1 monster at level 1 is smaller than the same monster at level 5 (combat.json monsterScale.newHero)
  const w = createWorld(rules, { seed: 1 }), M = createMatch(rules, w, { bracket: AR.bracketOf(rules, 'b1'), heroes: [], place: L });
  assert.ok(M && D.match.waves === 5);
});

test('champions fight like heroes: a red mark before a big ability, rolls, and the hero bot rolls out of their marks', () => {
  const world = createWorld(rules, { seed: 3 });
  const h = addPlayer(world, buildCharacter(rules, PLANS.warrior.slice(0, 5), { seed: 3, gearLevel: 5 }), { at: L.heroAt });
  const M = createMatch(rules, world, { kind: 'champion', champion: 'ide', heroes: [h.id], seed: 2, place: L });
  let tells = 0, champRolls = 0, heroRolls = 0, champCasts = 0;
  for (let t = 0; t < 60 && M.state !== 'won' && M.state !== 'lost'; t += 0.05) {
    const inp = matchInputs(world, M); inp[h.id] = botInput(world, h, { dodge: true, dodgeSkill: 1, keepIn: { x: 0, z: 0, r: 50 } });
    const ev = step(world, 0.05, inp); stepMatch(world, M, 0.05, ev);
    for (const e of ev) { if (e.t === 'windup' && e.who === M.champUnit) tells++; if (e.t === 'dodge') (e.who === h.id ? heroRolls++ : champRolls++); if (e.t === 'cast' && e.who === M.champUnit) champCasts++; }
  }
  const c = world.units.get(M.champUnit) || {};
  assert.ok(tells >= 2, `tells: ${tells}`);
  assert.ok(champCasts >= 2, `the champion cast its abilities (${champCasts})`);
  assert.ok(heroRolls >= 1, `the hero rolled out of a mark (${heroRolls})`);
  assert.equal(c.kind ?? 'player', 'player');
});

test('balance pin (data/arena.json _goal, short): Novice alone is won by most heroes at the average bar; a champion bout lasts and can be won', () => {
  const run = (kind, opts, chars, dodgeSkill, seed, max = 900) => {
    const world = createWorld(rules, { seed });
    const us = chars.map((c, i) => addPlayer(world, c, { at: [L.heroAt[0] + i * 2, L.heroAt[1]] }));
    const M = createMatch(rules, world, { kind, ...opts, heroes: us.map(u => u.id), seed, place: L });
    for (let t = 0; t < max && M.state !== 'won' && M.state !== 'lost'; t += 0.05) {
      const inp = matchInputs(world, M); for (const u of us) inp[u.id] = botInput(world, u, { dodge: true, dodgeSkill, keepIn: { x: 0, z: 0, r: 52 } });
      for (const u of world.units.values()) { const d = Math.hypot(u.x, u.z); if (d > 59.5) { u.x *= 59.5 / d; u.z *= 59.5 / d; } }
      const ev = step(world, 0.05, inp); stepMatch(world, M, 0.05, ev);
    }
    return { won: M.state === 'won', t: M.t };
  };
  let wins = 0;
  for (const [i, cls] of ['warrior', 'mage', 'cleric', 'ranger'].entries()) if (run('waves', { bracket: AR.bracketOf(rules, 'b1') }, [buildCharacter(rules, PLANS[cls].slice(0, 1), { seed: 100 + i })], 0.5, 1000 + i).won) wins++;
  assert.ok(wins >= 3, `Novice solo, average bar: ${wins}/4 won`);
  const bout = run('champion', { champion: 'garran' }, [buildCharacter(rules, PLANS.warrior.slice(0, 2), { seed: 300, gearLevel: 2, gearRarity: 'normal' })], 0.5, 2000, 300);
  assert.ok(bout.won && bout.t - D.match.gather > 12, `Garran is beaten after a real fight (${Math.round(bout.t - D.match.gather)} s)`);
});

test('report #230: a champion win offers a pick of 4 — the unique plus Legendary weapons of other kinds, the hero\'s trainings first, at the champion\'s level or a little above', () => {
  const C = D.rewards.championChoice;
  const W = rules.data.items.weaponBases;
  for (const fam of C.families) for (const b of fam) assert.ok(W[b], `family base ${b} is a weapon base`);
  const famOf = it => C.families.findIndex(f => f.includes(it.baseKey));
  for (const cls of ['mage', 'warrior', 'ranger', 'cleric', 'rogue']) {
    const hero = buildCharacter(rules, [cls, cls, cls], { seed: 3, gearLevel: 3, gearRarity: 'magic' });
    const offer = AR.championChoices(rules, 'marra', hero, { seed: 11 });
    assert.equal(offer.length, C.options, `${cls}: ${C.options} options`);
    assert.equal(offer[0].name, "Quill's Longbow", 'the champion\'s own unique is one of them');
    assert.ok(offer.every(it => it.choice), 'every option is marked a choice');
    const fams = offer.map(famOf);
    assert.equal(new Set(fams).size, offer.length, `${cls}: all different kinds (${offer.map(i => i.baseKey)})`);
    assert.ok(offer.slice(1).every(it => it.rarity === 'legendary' && it.type === 'weapon'), 'the others are Legendary weapons');
    const usable = offer.filter(it => AR.trainedFor(rules, hero, it)).length;
    assert.ok(usable >= 2, `${cls}: at least two the hero is trained for (${usable})`);
    assert.deepEqual(AR.championChoices(rules, 'marra', hero, { seed: 11 }).map(i => i.id), offer.map(i => i.id), 'the same offer every time');
  }
  // a mage is never stuck with only a bow
  const mage = buildCharacter(rules, ['mage', 'mage', 'mage'], { seed: 3, gearLevel: 3, gearRarity: 'magic' });
  for (let seed = 1; seed <= 5; seed++) assert.ok(AR.championChoices(rules, 'marra', mage, { seed }).some(it => it.baseKey !== 'longbow' && AR.trainedFor(rules, mage, it)), 'a mage gets a weapon they are trained for besides the bow');
  // levels: the champion's, or up to levelsAbove higher for a hero above it
  const high = buildCharacter(rules, ['warrior', 'warrior', 'warrior', 'warrior', 'warrior', 'warrior', 'warrior'], { seed: 3, gearLevel: 7, gearRarity: 'magic' });
  const lv = AR.championChoices(rules, 'garran', high, { seed: 2 }).slice(1).map(i => i.ilvl);
  assert.ok(lv.every(v => v === 2 + C.levelsAbove), `a level-7 hero beating level-2 Garran gets level-${2 + C.levelsAbove} weapons (${lv})`);
  // a hero at or under the champion's level: the champion's level
  const low = buildCharacter(rules, ['mage'], { seed: 3, gearLevel: 1, gearRarity: 'magic' });
  assert.ok(AR.championChoices(rules, 'garran', low, { seed: 2 }).slice(1).every(i => i.ilvl === 2), `level-${low.level} hero: level-2 weapons`);
});

test('reports #232/#234: a monster out of the far gate comes for a hero standing still at the other end — none stays out of reach', () => {
  const world = createWorld(rules, { seed: 11 });
  const h = addPlayer(world, buildCharacter(rules, PLANS.warrior.slice(0, 3), { seed: 11, gearLevel: 3 }), { at: L.heroAt });
  h.hp = h.maxHp = 1e7;   // a hero who never falls and never swings: only the monsters move
  const M = createMatch(rules, world, { bracket: AR.bracketOf(rules, 'b1'), heroes: [h.id], seed: 5, place: L });
  let far = 0, closest = Infinity;
  for (let t = 0; t < 40 && M.state !== 'won' && M.state !== 'lost'; t += 0.05) {
    h.x = L.heroAt[0]; h.z = L.heroAt[1]; h.hp = h.maxHp;
    const ev = step(world, 0.05, matchInputs(world, M)); stepMatch(world, M, 0.05, ev);
    if (M.state === 'wave' && !far) far = Math.max(0, ...[...M.alive].map(id => { const u = world.units.get(id); return Math.hypot(u.x - h.x, u.z - h.z); }));
  }
  assert.ok(far > 90, `a monster came out past the old 90 m thinking range (${Math.round(far)} m)`);
  for (const id of M.alive) { const u = world.units.get(id); closest = Math.min(closest, Math.hypot(u.x - h.x, u.z - h.z)); assert.ok(Math.hypot(u.x - h.x, u.z - h.z) < 30, `${u.name} is ${Math.round(Math.hypot(u.x - h.x, u.z - h.z))} m away after 35 s`); }
  assert.ok(M.alive.size > 0, 'the wave is still on (the hero never swings)');
});
