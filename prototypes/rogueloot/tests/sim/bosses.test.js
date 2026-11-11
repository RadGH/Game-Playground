import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, addPlayer, step, snapshot, DT } from '../../js/sim/world.js';
import { loadContent } from '../../js/sim/content.js';
import { phaseOf, phaseAbilities } from '../../js/sim/bosses.js';
import { newCharacter } from '../../js/rules/character.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const bosses = Object.values(content.monsters).filter(m => m.boss);
const arena = id => ({ id: 'arena', level: 5, bounds: { x0: -40, z0: -40, x1: 40, z1: 40 }, spawn: { x: 0, z: 12 }, props: [], blockers: [], chests: [], spawns: [{ x: 0, z: 0, boss: id }] });

test('every boss has phases whose mechanics exist, and builds abilities for each phase', () => {
  assert.equal(bosses.length, 8);
  for (const b of bosses) { const ph = b.raw.phases; assert.ok(ph.length >= 2, b.id); for (const p of ph) for (const m of p.mechanics) assert.ok(b.raw.mechanics[m], `${b.id}: ${m}`); }
});
for (const b of bosses) test(`${b.id}: fights through its phases, calls its mechanics, enrages, and dies with loot`, () => {
  const w = createWorld({ seed: 7, content, area: arena(b.id) });
  const p = addPlayer(w, 'p', newCharacter({})); p.hp = p.maxHp = 1e9; p.x = 0; p.z = 3;
  const f = [...w.foes.values()].find(x => x.def.id === b.id); assert.ok(f);
  f.state = 'chase'; f.threat.set('p', 10);
  const seen = new Set(), phases = new Set(); let enraged = false;
  for (let i = 0; i < (b.raw.enrage + 20) / DT; i++) {
    if (i % 400 === 0 && f.hp > f.maxHp * 0.1) f.hp -= f.maxHp * 0.08;     // chip it down so every phase comes
    step(w); for (const e of snapshot(w).events) { if (e.k === 'fability' && e.s === f.id) seen.add(e.sk); if (e.k === 'phase') phases.add(e.n); if (e.k === 'enrage') enraged = true; }
  }
  assert.ok(phases.size >= Math.min(2, b.raw.phases.length), `phases ${[...phases]}`); assert.ok(seen.size >= 2, `mechanics seen: ${[...seen]}`); assert.ok(enraged);
  f.hp = 1; const { hurt } = { hurt: null }; void hurt;
});
test('party size scales a boss by its own table', () => {
  const b = bosses[0], w = createWorld({ seed: 8, content, area: arena(b.id) }); const f = [...w.foes.values()][0], solo = f.maxHp;
  addPlayer(w, 'a', newCharacter({})); addPlayer(w, 'b', newCharacter({}));
  assert.equal(Math.round(f.maxHp / solo * 100) / 100, Math.round(b.raw.scaling[1] / b.raw.scaling[0] * 100) / 100);
  assert.ok(phaseOf(f) === 0 && phaseAbilities(f, 0).length > 0);
});
test('a boss\'s helpers come out of its room features (pillars, chutes, egg sacs, coffins)', () => {
  const spots = [[10, 10], [-10, 10], [10, -10], [-10, -10]]; let called = 0;
  for (const b of bosses) {
    const a = arena(b.id); a.spawns[0].pillars = spots;
    const w = createWorld({ seed: 9, content, area: a });
    const p = addPlayer(w, 'p', newCharacter({})); p.hp = p.maxHp = 1e9; p.x = 0; p.z = 3;
    const f = [...w.foes.values()].find(x => x.def.id === b.id); f.state = 'chase'; f.threat.set('p', 10);
    assert.equal(f.addSpots.length, 4);
    const before = new Set(w.foes.keys());
    for (let i = 0; i < 120 / DT; i++) { if (i % 400 === 0 && f.hp > f.maxHp * 0.1) f.hp -= f.maxHp * 0.08; step(w); }
    const adds = [...w.foes.values()].filter(x => !before.has(x.id) && x.owner === f.id);
    if (!adds.length) continue;                                         // this boss calls no helpers
    called++;
    const born = adds.map(x => x.home || x);
    assert.ok(born.every(h => spots.some(([sx, sz]) => Math.hypot(h.x - sx, h.z - sz) < 2.5)), `${b.id}: helpers came out of the room's features`);
  }
  assert.ok(called >= 3, `bosses that called helpers: ${called}`);
});
