import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, addPlayer, act, step, DT } from '../../js/sim/world.js';
import { loadContent } from '../../js/sim/content.js';
import { makeFoe } from '../../js/sim/actors.js';
import { newCharacter, gainXp } from '../../js/rules/character.js';
import { xpAtLevel } from '../../js/rules/progression.js';
import { shapeSkill } from '../../js/sim/legendary.js';
import { atRank } from '../../js/sim/skills.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const area = () => ({ id: 'flat', level: 10, bounds: { x0: -60, z0: -60, x1: 60, z1: 60 }, spawn: { x: 0, z: 0 }, props: [], spawns: [], blockers: [], chests: [] });
const brute = Object.values(content.monsters).find(m => m.role === 'brute');
const atLevel = L => { const c = gainXp(newCharacter({}), xpAtLevel(L)); delete c.levelled; return c; };
const powers = Object.values(content.items.powers);

for (const pw of powers.filter(x => x.skill)) test(`legendary ${pw.id} (${pw.rule.type}) shapes ${pw.skill} and the skill still fires`, () => {
  const sk = content.skills[pw.skill]; assert.ok(sk, 'its skill exists');
  const w = createWorld({ seed: 3, content, area: area() });
  const ch = atLevel(10); ch.path = sk.owner; ch.skills = Object.fromEntries(Object.values(content.skills).filter(s => s.owner === sk.owner).map(s => [s.id, 1]));
  ch.equip = { ...ch.equip, ring1: { uid: 'L', base: 'copper_ring', ilvl: 20, rarity: 'legendary', affixes: [], power: pw.id, quality: 0, ided: true, dur: null } };
  const p = addPlayer(w, 'p', ch); p.hp = p.maxHp = 1e6; p.mana = p.maxMana = 1e5; p.rage = 100; p.energy = 100;
  if (sk.weaponOnly === 'ranged') p.weapon = { ...p.weapon, ranged: true, reach: 24 };
  const shaped = shapeSkill(w, p, sk, atRank(sk, 1));
  assert.ok(shaped.ctx.powers?.includes(pw.id));
  const f = makeFoe(w, brute, 10, 1.6, 0); f.yaw = Math.atan2(-1, 0);
  const r = act(w, 'p', { do: 'use', skill: sk.id, target: sk.target === 'ally' ? 'p' : f.id, at: { x: 1.6, z: 0 } });
  assert.ok(r.ok, r.err);
  for (let i = 0; i < 3 / DT; i++) step(w);
});
test('charges: two quick casts of a 2-charge skill, the third waits', () => {
  const pw = powers.find(x => x.rule.type === 'skillCharges'), sk = content.skills[pw.skill];
  const w = createWorld({ seed: 4, content, area: area() });
  const ch = atLevel(10); ch.path = sk.owner; ch.skills = { [sk.id]: 1 }; for (const s of content.paths[sk.owner].starter) ch.skills[s] = 1;
  ch.equip = { ...ch.equip, ring1: { uid: 'L', base: 'copper_ring', ilvl: 20, rarity: 'legendary', affixes: [], power: pw.id, quality: 0, ided: true, dur: null } };
  const p = addPlayer(w, 'p', ch); p.mana = p.maxMana = 1e5; p.rage = 100;
  const f = makeFoe(w, brute, 10, 8, 0);
  const use = () => { p.gcdUntil = 0; p.cast = null; p.rage = 100; p.x = 0; p.z = 0; return act(w, 'p', { do: 'use', skill: sk.id, target: f.id, at: { x: 3, z: 0 } }); };
  assert.ok(use().ok); assert.ok(use().ok); assert.equal(use().err, 'Not ready yet.');
});
