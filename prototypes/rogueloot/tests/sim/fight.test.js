import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, addPlayer, setInput, step, act, snapshot, DT } from '../../js/sim/world.js';
import { loadContent } from '../../js/sim/content.js';
import { makeFoe } from '../../js/sim/actors.js';
import { FALLBACK } from '../../js/sim/spawn.js';
import { newCharacter } from '../../js/rules/character.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const emptyArea = () => ({ id: 'flat', name: 'Flat', level: 1, bounds: { x0: -80, z0: -80, x1: 80, z1: 80 }, spawn: { x: 0, z: 0 }, blockers: [], props: [], spawns: [] });
function arena(seed = 1) { const w = createWorld({ seed, content, area: emptyArea() }); const p = addPlayer(w, 'p', { ...newCharacter({ name: 'T' }), skills: { sure_strike: 1, spark: 1, field_mend: 1 } }); return { w, p }; }   // skills are learned (owner 2026-11-16)
const run = (w, secs) => { for (let i = 0; i < secs / DT; i++) step(w); };

test('auto-attack kills a monster and pays experience', () => {
  const { w, p } = arena(3);
  const f = makeFoe(w, FALLBACK.test_raider, 1, 1.5, 0);
  assert.ok(act(w, 'p', { do: 'use', skill: 'attack', target: f.id }).ok);
  run(w, 60);
  assert.ok(f.dead || !w.foes.has(f.id), 'the raider died'); assert.ok(p.char.xp > 0, 'xp');
  assert.ok(w.charDirty.has('p'));
});
test('the global cooldown and mana gate skills', () => {
  const { w, p } = arena(4); const f = makeFoe(w, FALLBACK.test_raider, 1, 1.5, 0);
  assert.ok(act(w, 'p', { do: 'use', skill: 'sure_strike', target: f.id }).ok);
  assert.equal(act(w, 'p', { do: 'use', skill: 'sure_strike', target: f.id }).err, 'Not ready yet.');
  run(w, 1.6); assert.ok(act(w, 'p', { do: 'use', skill: 'sure_strike', target: f.id }).ok);
  p.mana = 0; run(w, 1.6); assert.equal(act(w, 'p', { do: 'use', skill: 'sure_strike', target: f.id }).err, 'Not enough mana.');
  assert.equal(act(w, 'p', { do: 'use', skill: 'meteor', target: f.id }).err, "You don't know that.");
});
test('a cast bar finishes into a bolt; moving cancels it', () => {
  const { w, p } = arena(5); const f = makeFoe(w, FALLBACK.test_raider, 1, 15, 0); f.def = { ...f.def, ai: { aggro: 0.1 } };
  act(w, 'p', { do: 'use', skill: 'spark', target: f.id }); assert.ok(p.cast);
  run(w, 2.5); assert.ok(f.hp < f.maxHp || snapshot(w).events.length >= 0); assert.ok(f.hp < f.maxHp, 'the spark landed');
  run(w, 0.1); act(w, 'p', { do: 'use', skill: 'spark', target: f.id }); assert.ok(p.cast);
  setInput(w, 'p', { mx: 1, mz: 0, seq: 1 }); step(w); assert.equal(p.cast, null, 'moving cancels a cast');
});
test("a class interrupt (the Mage's Stifle) stops a monster cast", () => {
  const w = createWorld({ seed: 6, content, area: emptyArea() }); const p = addPlayer(w, 'p', newCharacter({ name: 'T', path: 'mage' }));
  p.char = { ...p.char, level: 3, skills: { mage_stifle: 1 } }; p.level = 3;
  const f = makeFoe(w, FALLBACK.test_hexer, 2, 1.5, 0);
  f.state = 'chase'; f.threat.set('p', 5); f.cast = { name: 'Cinder Bolt', ab: FALLBACK.test_hexer.abilities[0], start: 0, end: 99, interruptible: true };
  let hit = false; for (let i = 0; i < 20 && !hit; i++) { act(w, 'p', { do: 'use', skill: 'mage_stifle', target: f.id }); step(w); if (!f.cast) hit = true; p.cds = {}; p.mana = 100; }
  assert.ok(hit, 'the cast was stopped');
});
test('Shove is gone: no skill, no bar slot, and an old save loses it', () => {
  assert.equal(content.skills.shove, undefined);
  assert.ok(!newCharacter({}).bar.includes('shove'));
  const w = createWorld({ seed: 6, content, area: emptyArea() }); const p = addPlayer(w, 'p', { ...newCharacter({ name: 'Old' }), bar: ['sure_strike', 'shove', null, null, null, null] });
  assert.ok(!p.char.bar.includes('shove'));
});
test('a pack never piles into one spot', () => {
  const { w, p } = arena(7);
  for (let i = 0; i < 6; i++) makeFoe(w, FALLBACK.test_raider, 1, 8 + i * 0.01, 0, { pack: 'k' });
  p.hp = p.maxHp = 1e9;
  run(w, 8);
  const live = [...w.foes.values()];
  for (const a of live) for (const b of live) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > (a.r + b.r) * 0.85, `${a.id}/${b.id} overlap`);
});
test('a monster pulled too far goes home and heals', () => {
  const { w, p } = arena(8); const f = makeFoe(w, FALLBACK.test_raider, 1, 3, 0); f.speed = 3; p.hp = p.maxHp = 1e9;
  act(w, 'p', { do: 'use', skill: 'attack', target: f.id }); step(w); f.hp = 5;
  let seq = 0; for (let i = 0; i < 20 * 20; i++) { setInput(w, 'p', { mx: -1, mz: 0, seq: ++seq }); step(w); }
  assert.ok(['return', 'idle', 'wander'].includes(f.state));
  run(w, 20); assert.equal(f.hp, f.maxHp);
});
test('death, a friend revives you; or release to the waypoint', () => {
  const { w, p } = arena(9); const q = addPlayer(w, 'q', newCharacter({ name: 'Q' })); q.hp = q.maxHp = 1e9; q.x = 30;
  p.hp = 1; const f = makeFoe(w, FALLBACK.test_raider, 3, 1.4, 0); f.dmg = 50;
  run(w, 6); assert.ok(p.dead, 'p died');
  q.x = p.x + 1; q.z = p.z; f.hp = 0; f.dead = true;
  assert.ok(act(w, 'q', { do: 'revive', target: 'p' }).ok); run(w, 3.2); assert.equal(p.dead, false);
  p.hp = 0; p.dead = true; assert.ok(act(w, 'p', { do: 'release' }).ok); assert.equal(p.x, w.area.spawn.x);
});
test('snapshots carry what the screen needs and drain events', () => {
  const { w } = arena(10); makeFoe(w, FALLBACK.test_raider, 1, 2, 0); run(w, 3);
  const s = snapshot(w); assert.ok(s.foes[0].mhp > 0); assert.ok(s.players[0].mhp > 0); assert.equal(snapshot(w).events.length, 0);
});
