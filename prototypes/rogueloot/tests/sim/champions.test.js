import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, addPlayer, step, snapshot, DT } from '../../js/sim/world.js';
import { loadContent } from '../../js/sim/content.js';
import { makeFoe } from '../../js/sim/actors.js';
import { hurt } from '../../js/sim/fight.js';
import { makeChampion, rollMods, MODS } from '../../js/sim/champions.js';
import { newCharacter } from '../../js/rules/character.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const area = () => ({ id: 'flat', level: 5, bounds: { x0: -40, z0: -40, x1: 40, z1: 40 }, spawn: { x: 0, z: 0 }, props: [], spawns: [], blockers: [], chests: [] });
const brute = Object.values(content.monsters).find(m => m.role === 'brute');
const run = (w, s) => { for (let i = 0; i < s / DT; i++) step(w); };

test('every modifier in the data has a rule in code', () => { for (const id of Object.keys(content.champions.modifiers)) assert.ok(MODS[id], id); });
test('roll counts follow the area level and never pair excluded mods', () => {
  const w = createWorld({ seed: 1, content, area: area() });
  for (let i = 0; i < 300; i++) { const L = 1 + (i % 20), m = rollMods(w, L); assert.equal(m.length, L <= 7 ? 1 : L <= 14 ? 2 : 3); for (const a of m) for (const b of m) assert.ok(!(content.champions.modifiers[a].excludes || []).includes(b)); }
});
test('a champion is tougher, named for its mods, and drops at least magic', () => {
  const w = createWorld({ seed: 2, content, area: area() }); const p = addPlayer(w, 'p', newCharacter({}));
  const f = makeFoe(w, brute, 5, 3, 0); const hp0 = f.maxHp; makeChampion(w, f, ['brawny']);
  assert.ok(f.maxHp >= hp0 * 3 * 1.6 - 1); assert.match(f.name, /^Brawny /); assert.equal(f.rank, 'champion');
  hurt(w, p, f, { result: 'hit', amount: 1e9 }, 'physical');
  const drops = snapshot(w).events.filter(e => e.k === 'drop' && e.what === 'item');
  assert.ok(drops.length >= 1 && drops.some(d => d.real !== 'normal'), JSON.stringify(drops.map(d => d.real)));
});
test('thorned reflects melee; warded soaks first', () => {
  const w = createWorld({ seed: 3, content, area: area() }); const p = addPlayer(w, 'p', newCharacter({})); p.x = 1; p.hp = p.maxHp = 1e6;
  const f = makeFoe(w, brute, 5, 2, 0); makeChampion(w, f, ['thorned', 'warded']);
  const ward = f.ward, hp = f.hp;
  hurt(w, p, f, { result: 'hit', amount: 10 }, 'physical');
  assert.equal(f.ward, ward - 10); assert.equal(f.hp, hp, 'the ward took it'); assert.ok(p.hp < 1e6, 'thorns hurt back');
});
test('volatile bursts after a moment; summoners call their swarm', () => {
  const w = createWorld({ seed: 4, content, area: area() }); const p = addPlayer(w, 'p', newCharacter({})); p.x = 1; p.hp = p.maxHp = 1e6;
  const f = makeFoe(w, brute, 5, 2, 0); makeChampion(w, f, ['volatile']);
  hurt(w, p, f, { result: 'hit', amount: 1e9 }, 'physical'); const h0 = p.hp; run(w, 1.5); assert.ok(p.hp < h0, 'the burst landed');
  const fam = Object.values(content.monsters).find(m => Object.values(content.monsters).some(s => s.family === m.family && s.role === 'swarm') && m.role !== 'swarm');
  const g = makeFoe(w, fam, 5, 4, 0); makeChampion(w, g, ['summoning']); g.state = 'chase'; g.threat.set('p', 1); g.pulledAt = w.time - 9;
  const n0 = w.foes.size; run(w, 0.5); assert.ok(w.foes.size >= n0 + 2, 'two came');
});
test('named rares sometimes appear in their zone', () => {
  let seen = 0; for (let s = 1; s <= 30; s++) { const w = createWorld({ seed: s, content, zone: 'proving_meadow', area: undefined }); void w; }
  const rare = Object.entries(content.rares.list)[0];
  for (let s = 1; s <= 40; s++) { const z = { ...content.zones.proving_meadow, id: rare[1].zone }; const w = createWorld({ seed: s, content: { ...content, zones: { ...content.zones, [rare[1].zone]: z } }, zone: rare[1].zone }); if ([...w.foes.values()].some(f => f.rareId === rare[0])) seen++; }
  assert.ok(seen > 5 && seen < 25, `${seen} of 40 sessions`);
});
test('a marked spawn spot rolls the rows written for it (a perch in Thornwood gets spinners)', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const a = { id: 'thornwood', table: 'thornwood', level: 6, bounds: { x0: -60, z0: -60, x1: 60, z1: 60 }, spawn: { x: 0, z: 0 }, props: [], blockers: [], chests: [], spawns: [{ x: 30, z: 30, level: 6, marker: 'perch' }] };
    const w = createWorld({ seed, content, area: a });
    const ids = [...w.foes.values()].filter(f => Math.hypot(f.x - 30, f.z - 30) < 8 && f.rank === 'normal').map(f => f.def.id);
    assert.ok(ids.length && ids.every(id => id === 'web_spinner'), `seed ${seed}: ${ids}`);
  }
});
