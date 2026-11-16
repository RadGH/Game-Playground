// The talent data (docs/TALENTS.md): every row is something the engine and the tree screen can use. Pure node test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadContent } from '../../js/sim/content.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const S = content.skills, specs = content.specs, paths = content.paths;
import { PATH_ROWS, SPEC_ROWS } from '../../js/sim/talents.js';
import { SPEC_LEVEL } from '../../js/rules/progression.js';
export { PATH_ROWS, SPEC_ROWS };
test('spec trees open at the spec pick and end at the cap', () => { assert.equal(SPEC_ROWS[0], SPEC_LEVEL); assert.equal(SPEC_ROWS.at(-1), 20); });
test('every spec skill opens at or after the spec pick', () => { for (const s of Object.values(S)) if (specs[s.owner] && s.kind === 'active') assert.ok((s.reqLevel || 1) >= SPEC_LEVEL, s.id); });
const STATS = new Set(['damage', 'heal', 'duration', 'radius', 'cost', 'cooldown', 'cast', 'crit']);
const PASSIVE = new Set(['crit', 'maxHp', 'resistAll', 'moveSpeed', 'manaRegen', 'spellPower', 'dodge', 'castSpeed', 'meleePower', 'lifeOnHit', 'attackSpeed', 'maxMana', 'armourPct', 'healPower', 'energyRegen', 'rageGen', 'rangedPower', 'threat', 'hpRegen', 'critDamage', 'blockChance', 'doubleGrip']);
const TYPES = new Set(['physical', 'fire', 'frost', 'storm', 'poison', 'shadow', 'heal']);
const TALENT = new Set(['passive', 'synergy', 'talent']);
const talents = Object.values(S).filter(s => TALENT.has(s.kind) && s.owner !== 'wanderer');
const treeIds = new Set([...Object.values(paths).map(p => p.tree.id), ...Object.values(specs).flatMap(sp => sp.trees.map(t => t.id))]);
const isPathOwner = o => !!paths[o];

test('every talent sits in a real tree, on a row level, in its own column', () => {
  const seen = new Map();
  for (const t of talents) {
    const own = isPathOwner(t.owner) ? paths[t.owner] : specs[t.owner];
    assert.ok(own, `${t.id}: owner ${t.owner}`);
    const trees = isPathOwner(t.owner) ? [own.tree.id] : own.trees.map(x => x.id);
    assert.ok(trees.includes(t.tree), `${t.id}: tree ${t.tree} is not ${t.owner}'s`);
    const rows = isPathOwner(t.owner) ? PATH_ROWS : SPEC_ROWS;
    assert.ok(rows.includes(t.reqLevel), `${t.id}: reqLevel ${t.reqLevel} is not a row (${rows})`);
    assert.ok(Number.isInteger(t.col) && t.col >= 0 && t.col <= 3, `${t.id}: col ${t.col}`);
    const k = `${t.owner}/${t.tree}/${t.reqLevel}/${t.col}`;
    assert.ok(!seen.has(k), `${t.id} and ${seen.get(k)} share a cell`); seen.set(k, t.id);
    assert.ok(t.maxRank >= 1 && t.maxRank <= 5, `${t.id}: maxRank ${t.maxRank}`);
  }
});
test('prerequisites are earlier talents of the same tree', () => {
  for (const t of talents) for (const p of t.prereq || []) {
    const q = S[p]; assert.ok(q, `${t.id} needs ${p}`);
    assert.ok(TALENT.has(q.kind), `${t.id}: prereq ${p} is a skill, not a talent`);
    assert.equal(q.tree, t.tree, `${t.id}: prereq ${p} is in another tree`);
    assert.ok(q.reqLevel < t.reqLevel, `${t.id}: prereq ${p} is not in an earlier row`);
  }
});
test('every mod names a stat the engine knows and targets skills that exist', () => {
  for (const t of talents) {
    assert.ok(t.mods?.length || t.passive || t.synergy, `${t.id} does nothing`);
    if (t.passive) assert.ok(PASSIVE.has(t.passive.stat), `${t.id}: passive stat ${t.passive.stat}`);
    if (t.synergy) assert.ok(S[t.synergy.skill]?.kind === 'active', `${t.id}: synergy on ${t.synergy.skill}`);
    for (const m of t.mods || []) {
      assert.ok(STATS.has(m.stat), `${t.id}: stat ${m.stat}`);
      assert.ok(m.perRank > 0 && m.perRank <= 40, `${t.id}: perRank ${m.perRank}`);
      const to = m.to || {}, keys = Object.keys(to);
      assert.equal(keys.length, 1, `${t.id}: one target kind per mod`);
      if (to.skill) assert.equal(S[to.skill]?.kind, 'active', `${t.id}: ${to.skill} is not a skill`);
      if (to.skills) for (const id of to.skills) assert.equal(S[id]?.kind, 'active', `${t.id}: ${id} is not a skill`);
      if (to.owner) assert.ok(paths[to.owner] || specs[to.owner], `${t.id}: owner ${to.owner}`);
      if (to.tree) assert.ok(treeIds.has(to.tree), `${t.id}: tree ${to.tree}`);
      if (to.type) assert.ok(TYPES.has(to.type), `${t.id}: type ${to.type}`);
    }
    for (const s of t.when?.spec || []) assert.ok(specs[s], `${t.id}: when.spec ${s}`);
    for (const p of t.when?.path || []) assert.ok(paths[p], `${t.id}: when.path ${p}`);
  }
});
test('every tree is full: class trees 14+, spec trees 10+, a capstone, and synergies across class and subclass', () => {
  for (const [pid, p] of Object.entries(paths)) {
    const ts = talents.filter(t => t.owner === pid);
    assert.ok(ts.length >= 14, `${p.name}: ${ts.length} talents`);
    for (const [sid, sp] of Object.entries(specs)) if (sp.paths.includes(pid)) assert.ok(ts.some(t => t.when?.spec?.includes(sid)), `${p.name} has no talent for ${sp.name}`);
  }
  for (const [sid, sp] of Object.entries(specs)) for (const tr of sp.trees) {
    const ts = talents.filter(t => t.owner === sid && t.tree === tr.id);
    assert.ok(ts.length >= 10, `${sp.name} / ${tr.name}: ${ts.length} talents`);
    assert.ok(ts.some(t => t.reqLevel === 20 && t.maxRank === 1), `${sp.name} / ${tr.name}: no capstone`);
    const hitsPath = ts.filter(t => (t.mods || []).some(m => sp.paths.includes(S[m.to.skill]?.owner) || (m.to.skills || []).some(id => sp.paths.includes(S[id]?.owner)) || sp.paths.includes(m.to.owner)));
    assert.ok(hitsPath.length >= 3, `${sp.name} / ${tr.name}: ${hitsPath.length} talents boost class skills (want 3)`);
  }
});

test('one talent on one skill tops out at +30% damage or healing (old synergy rows included)', () => {
  const over = [];
  for (const t of talents) {
    const mr = t.maxRank || 1;
    if (t.synergy && ['damage', 'heal'].includes(t.synergy.stat) && t.synergy.pctPerRank * mr > 30) over.push(`${t.id} ${t.synergy.pctPerRank * mr}%`);
    for (const m of t.mods || []) if (m.to?.skill && ['damage', 'heal'].includes(m.stat) && m.perRank * mr > 30) over.push(`${t.id} ${m.perRank * mr}%`);
  }
  assert.deepEqual(over, []);
});

test('no arrow on the tree screen runs through another talent', () => {
  const cells = new Map();
  for (const t of talents) cells.set(`${t.owner}/${t.tree}/${t.reqLevel}/${t.col}`, t.id);
  const bad = [];
  for (const t of talents) for (const p of t.prereq || []) {
    const a = S[p]; if (!a) continue;
    for (const c of new Set([a.col, t.col])) for (const L of [...PATH_ROWS, ...SPEC_ROWS]) if (L > a.reqLevel && L < t.reqLevel && cells.has(`${t.owner}/${t.tree}/${L}/${c}`)) bad.push(`${p} -> ${t.id} crosses ${cells.get(`${t.owner}/${t.tree}/${L}/${c}`)}`);
  }
  assert.deepEqual([...new Set(bad)], []);
});
