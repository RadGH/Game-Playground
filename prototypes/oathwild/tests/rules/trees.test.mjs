// node --test prototypes/oathwild/tests/rules/trees.test.mjs
// The class-tree rules the owner set on 2026-11-26 (tools/trees/_dsl.mjs has them in words). Each test is one rule,
// checked over every class that is offered (round 1) — a new tree that breaks a rule fails here, not in his hands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rules } from './setup.mjs';
import { classDef, classIds, maxClassLevel, nodeName, nodeNeeds } from '../../js/rules/classes.js';
import { spellRow, maxRankOf } from '../../js/rules/spells.js';
import { itemNeeds } from '../../js/rules/proficiency.js';

const offered = classIds(rules).filter(c => classDef(rules, c).round !== 2 && (classDef(rules, c).round || 1) <= 1);
const nodesOf = c => classDef(rules, c).nodes;
const treeSpells = () => [...new Set(offered.flatMap(c => nodesOf(c).filter(n => n.spell).map(n => n.spell)))];

test('the data is built from tools/trees (node tools/build-trees.mjs --check)', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('../../tools/build-trees.mjs', import.meta.url)), '--check'], { stdio: 'pipe' });
});

test('no paths or subclasses in any class', () => {
  for (const c of classIds(rules)) {
    assert.equal(classDef(rules, c).paths, undefined, `${c} still has paths`);
    for (const n of nodesOf(c)) assert.equal(n.path, undefined, `${c}/${n.id} belongs to a path`);
  }
});

test('spells, trainings and modifiers are one rank a node; passives 1-5 ranks; a spell rank node needs the rank before it', () => {
  for (const c of offered) for (const n of nodesOf(c)) {
    assert.ok(!n.ranks || n.ranks === 1, `${c}/${n.id} has ${n.ranks} ranks`);
    if (n.kind === 'passive') assert.ok(!n.maxRank || (n.maxRank >= 2 && n.maxRank <= 5), `${c}/${n.id}: maxRank ${n.maxRank}`);
    else assert.equal(n.maxRank, undefined, `${c}/${n.id}: only passives are ranked (D8)`);
    if (n.kind === 'spell' && n.rank > 1) {
      assert.ok(n.rank <= maxRankOf(rules, n.spell), `${c}/${n.id}: the spell has no rank ${n.rank}`);
      const before = nodesOf(c).find(x => x.spell === n.spell && (x.rank || 1) === n.rank - 1);
      assert.ok(before, `${c}/${n.id}: no rank ${n.rank - 1} node`);
      assert.ok(nodeNeeds(n).includes(before.id), `${c}/${n.id} must need ${before.id}`);
      assert.ok(n.level > before.level, `${c}/${n.id} opens before the rank it needs`);
    }
  }
});

test('several choices at every class level ("more choices every tier")', () => {
  for (const c of offered) {
    const max = maxClassLevel(rules, c);
    for (let L = 1; L <= max; L++) {
      const here = nodesOf(c).filter(n => n.level === L && !n.free).length;
      assert.ok(here >= (L === max ? 2 : 3), `${c} level ${L}: ${here} choices (want ${L === max ? 2 : 3}+)`);
    }
  }
});

test('each training is its own node: one weapon or armour kind each, never grouped', () => {
  const names = rules.data.proficiency.names;
  for (const c of offered) for (const n of nodesOf(c).filter(x => x.kind === 'prof')) {
    assert.equal(n.grants.length, 1, `${c}/${n.id} grants ${n.grants.join(', ')}`);
    assert.ok(names[n.grants[0]], `${c}/${n.id}: unknown training ${n.grants[0]}`);
  }
  for (const [id, t] of Object.entries(rules.data.talents.talents)) assert.ok((t.grants?.prof || []).length <= 1, `talent ${id} grants several trainings`);
});

test("a class's starting kit is covered by its free level-1 training", () => {
  for (const c of offered) {
    const d = classDef(rules, c);
    if (d.tier !== 'base') continue;
    const free = new Set([...rules.data.proficiency.always, ...nodesOf(c).filter(n => n.kind === 'prof' && n.free && n.level === 1).map(n => n.grants[0])]);
    for (const key of d.starter || []) {
      const item = rules.rpg.loot.generate(key, 'normal', 'medium', { ilvl: 1, level: 1, rng: () => 0.5 });
      const need = item && itemNeeds(rules, item);
      if (need?.prof) assert.ok(free.has(need.prof), `${c} starts with ${key} but has no free ${need.prof} training`);
    }
  }
});

// percent-style mods: "no small percentage in the skill tree except for crit chance" — D8 (owner 2026-11-29): ranked
// passives take a small step a rank, so the rule is read at the TOP rank (a one-rank passive is its own top rank)
const PCT = k => /Pct$/.test(k) || ['dodge', 'blockChance', 'lifeSteal', 'critDamage'].includes(k);
const MIN = k => (['dodge', 'blockChance', 'lifeSteal'].includes(k) ? 10 : 20);
test('no small percentages: passives at their top rank and talents give 20%+ (crit chance excepted)', () => {
  const check = (where, mods, k1 = 1) => { for (const [k, v] of Object.entries(mods || {})) if (PCT(k)) assert.ok(Math.abs(v * k1) >= MIN(k), `${where}: ${k} ${v} x ${k1} ranks is too small`); };
  for (const c of offered) for (const n of nodesOf(c).filter(x => x.kind === 'passive')) check(`${c}/${n.id}`, n.mods, n.maxRank || 1);
  for (const [id, t] of Object.entries(rules.data.talents.talents)) { check(`talent ${id}`, t.grants?.mods); assert.equal(t.ranks || 1, 1, `talent ${id} has ranks`); }
});

test('no plain projectiles: every ability is an area (nova, cone, line, circle, leap, charge) — bolts only for aiming a heal', () => {
  for (const id of treeSpells()) {
    const row = spellRow(rules, id, { rank: 1 });
    // the one exception (owner 2026-11-26): a projectile that EXPLODES (the Fireball) — never a plain bullet
    if (row.shape === 'bolt') assert.ok(row.target === 'ally' || row.explode?.radius >= 3, `${id} is a plain projectile`);
  }
});

const isHeal = row => row.target === 'ally' && !row.revive || !!row.heal || !!row.healPower || !!row.place?.heal;
const isDefence = row => !row.mult && !!(row.barrier || row.selfBuff?.resist || row.selfBuff?.armor || row.buffs?.some(b => b.resist || b.armor));
test('few heals and few defensive spells: at most one of each per class', () => {
  for (const c of offered) {
    const spells = [...new Set(nodesOf(c).filter(n => n.spell).map(n => n.spell))].map(id => spellRow(rules, id, { rank: 1 }));
    assert.ok(spells.filter(isHeal).length <= 1, `${c} heals: ${spells.filter(isHeal).map(r => r.name).join(', ')}`);
    assert.ok(spells.filter(isDefence).length <= 1, `${c} defensive spells: ${spells.filter(isDefence).map(r => r.name).join(', ')}`);
  }
});

test('big abilities throw enemies about: every class has knock-back or knock-down', () => {
  for (const c of offered) {
    const any = nodesOf(c).some(n => n.spell && spellRow(rules, n.spell, { rank: 1 }).knock);
    assert.ok(any, `${c} knocks nothing back`);
  }
});

// plain names: common words, no made-up or archaic ones (owner: "No made up names like Rim strike or Iron Gyre")
const BANNED = ['rim', 'gyre', 'shove'];
const ARCHAIC = /\b(thee|thou|thy|ye|hath|doth|wyrm|ere|anon|nigh|unto|whence|eldritch|aegis|aether|wrought|baleful|sundering|rime)\b|eth\b/i;
test('ability names are plain: short, common words, no banned or archaic ones', () => {
  for (const c of offered) for (const n of nodesOf(c)) {
    const name = nodeName(rules, n);
    for (const w of BANNED) assert.doesNotMatch(name, new RegExp(`\\b${w}`, 'i'), `${c}/${n.id}: "${name}" uses "${w}"`);
    assert.doesNotMatch(name, ARCHAIC, `${c}/${n.id}: "${name}" is archaic`);
    assert.ok(name.split(/\s+/).filter(w => !/^(I|II|III|of|the|and)$/.test(w)).length <= 3, `${c}/${n.id}: "${name}" is too long`);
  }
});

// ---------------------------------------------------------------- D8 (owner 2026-11-29): trainings free, ranked passives, synergies

test('D8: every training is free — it unlocks at its level and costs no point', () => {
  for (const c of classIds(rules)) for (const n of nodesOf(c).filter(x => x.kind === 'prof')) assert.equal(n.free, true, `${c}/${n.id} is not free`);
});

test('D8: every class has ranked passives from level 1, and points have somewhere to go at every class level', () => {
  const ppl = rules.data.classes.rules.pointsPerLevel;
  for (const c of offered) {
    const d = classDef(rules, c), max = maxClassLevel(rules, c);
    assert.ok(nodesOf(c).filter(n => n.kind === 'passive' && n.maxRank > 1 && n.level === 1).length >= 2, `${c}: fewer than 2 ranked passives at level 1`);
    for (let L = 1; L <= max; L++) {
      // what a class level L can hold: every non-free node opened, ranked passives up to their rank cap (one rank a level)
      let room = 0;
      for (const n of nodesOf(c)) if (!n.free && L >= n.level) room += n.maxRank > 1 ? Math.min(n.maxRank, L - n.level + 1) : 1;
      room -= nodesOf(c).filter(n => n.choice && L >= n.level).length - new Set(nodesOf(c).filter(n => n.choice && L >= n.level).map(n => n.choice)).size;
      assert.ok(room >= ppl * L, `${d.name} level ${L}: room for ${room} points, earns ${ppl * L}`);
    }
  }
});

test('D8: every spell that hits or heals lists 1-2 synergies, each a node of its own tree', () => {
  for (const c of offered) for (const n of nodesOf(c).filter(x => x.kind === 'spell' && !(x.rank > 1))) {
    const row = spellRow(rules, n.spell, { rank: 1 });
    const hits = !row.form && !row.formOnly && !!(row.mult || row.heal || row.healPower || row.place?.strike?.mult || row.place?.heal || row.summon || row.pet);
    const syn = Object.keys(n.synergy || {});
    if (!hits) { assert.equal(syn.length, 0, `${c}/${n.id}: a synergy on a spell whose power nothing reads`); continue; }
    assert.ok(syn.length >= 1 && syn.length <= 2, `${c}/${n.id}: ${syn.length} synergies`);
    for (const id of syn) { assert.ok(nodesOf(c).some(x => x.id === id), `${c}/${n.id}: synergy ${id} not in the tree`); assert.notEqual(id, n.id); }
  }
});
