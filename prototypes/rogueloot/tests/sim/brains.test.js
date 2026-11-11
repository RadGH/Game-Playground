import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, addPlayer, setInput, step, act, DT } from '../../js/sim/world.js';
import { loadContent } from '../../js/sim/content.js';
import { makeFoe } from '../../js/sim/actors.js';
import { inside, parseEffect } from '../../js/sim/abilities.js';
import { clearLine, flowTo, downhill } from '../../js/sim/paths.js';
import { newCharacter } from '../../js/rules/character.js';

const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));
const run = (w, secs, each) => { for (let i = 0; i < secs / DT; i++) { each?.(i); step(w); } };

test('the bestiary loads: every monster has sane numbers at its levels', () => {
  const ids = Object.keys(content.monsters); assert.ok(ids.length >= 50, `${ids.length} monsters`);
  for (const id of ids) {
    const d = content.monsters[id]; assert.ok(d.hp > 0 && d.dmg >= 0 && d.speed > 0, id);
    assert.ok(content.baseline.hp(d.levelRange[0]) > 0);
  }
});
test('soak: four heroes kite packs round the meadow for three minutes — nothing stuck, piled, or out of bounds', () => {
  const w = createWorld({ seed: 21, content });
  const heroes = ['a', 'b', 'c', 'd'].map(id => { const p = addPlayer(w, id, newCharacter({ name: id })); p.maxHp = p.hp = 1e7; return p; });
  let seq = 0;
  run(w, 180, i => {
    heroes.forEach((p, k) => { const t = i * DT * 0.35 + k * 1.6; setInput(w, p.id, { mx: Math.cos(t), mz: Math.sin(t * 0.8), seq: ++seq }); if (i % 40 === k) { const f = [...w.foes.values()].find(f => !f.dead && Math.hypot(f.x - p.x, f.z - p.z) < 12); if (f) act(w, p.id, { do: 'use', skill: 'attack', target: f.id }); } });
  });
  const live = [...w.foes.values()].filter(f => !f.dead);
  assert.ok(live.length > 5);
  const B = w.area.bounds;
  for (const f of live) {
    assert.ok(f.x >= B.x0 && f.x <= B.x1 && f.z >= B.z0 && f.z <= B.z1, `${f.id} out of bounds`);
    for (const b of w.area.blockers) assert.ok(Math.hypot(f.x - b.x, f.z - b.z) >= b.r + f.r - 0.05, `${f.id} inside a ${b.kind}`);
    assert.ok((f.unstuck || 0) < 30, `${f.id} needed ${f.unstuck} unstick hops`);
  }
  let overlaps = 0; for (const a of live) for (const b of live) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < (a.r + b.r) * 0.6) overlaps++;
  assert.ok(overlaps <= 2, `${overlaps / 2} piled pairs`);
});
test('flow field leads round a wall instead of into it', () => {
  const area = { id: 'wall', bounds: { x0: -20, z0: -20, x1: 20, z1: 20 }, spawn: { x: 0, z: 0 }, props: [], spawns: [], blockers: [] };
  for (let x = -10; x <= 10; x += 1) area.blockers.push({ x, z: 0, r: 0.6 });
  const w = createWorld({ seed: 2, content, area });
  assert.equal(clearLine(area, 0, -5, 0, 5), false);
  const field = flowTo(w, 0, 5); let x = 0, z = -5;
  for (let i = 0; i < 60; i++) { const n = downhill(w, field, x, z); if (!n) break; [x, z] = n; }
  assert.ok(Math.hypot(x - 0, z - 5) < 1.5, `ended at ${x.toFixed(1)}, ${z.toFixed(1)}`);
});
test('telegraph shapes hit only who is inside', () => {
  const f = { x: 0, z: 0 }, aim = { x: 0, z: 5, yaw: 0 };
  assert.ok(inside('circle', f, aim, {}, 2, { x: 0.5, z: 5.5, r: 0.4 })); assert.ok(!inside('circle', f, aim, {}, 2, { x: 4, z: 5, r: 0.4 }));
  assert.ok(inside('line', f, aim, { width: 2 }, 8, { x: 0.5, z: 6, r: 0.4 })); assert.ok(!inside('line', f, aim, { width: 2 }, 8, { x: 3, z: 6, r: 0.4 }));
  assert.ok(inside('cone', f, aim, { angle: 60 }, 6, { x: 1, z: 4, r: 0.4 })); assert.ok(!inside('cone', f, aim, { angle: 60 }, 6, { x: 4, z: 1, r: 0.4 }));
  assert.ok(inside('ring', f, aim, { innerSize: 2 }, 4, { x: 3, z: 0, r: 0.4 })); assert.ok(!inside('ring', f, aim, { innerSize: 2 }, 4, { x: 1, z: 0, r: 0.4 }));
});
test('effect text gives the numbers', () => {
  const e = parseEffect('frost bolt, slows 30% for 2 s'); assert.equal(e.slow, 30); assert.equal(e.secs, 2);
  assert.ok(parseEffect('stuns for 1.5 s').stun);
});
test('a leader at low health runs to another pack and wakes it', () => {
  const area = { id: 'flat', bounds: { x0: -60, z0: -60, x1: 60, z1: 60 }, spawn: { x: 0, z: 0 }, props: [], spawns: [], blockers: [] };
  const w = createWorld({ seed: 3, content, area }); const p = addPlayer(w, 'p', newCharacter({})); p.hp = p.maxHp = 1e7;
  const leaderDef = Object.values(content.monsters).find(m => m.role === 'leader');
  const L = makeFoe(w, leaderDef, leaderDef.levelRange[0], 3, 0, { pack: 'A' });
  const helper = makeFoe(w, Object.values(content.monsters).find(m => m.role === 'brute'), 3, 25, 0, { pack: 'B' });
  L.state = 'chase'; L.threat.set('p', 10); L.hp = L.maxHp * 0.2;
  run(w, 10);
  assert.ok(L.fled, 'leader fled'); assert.ok(['chase', 'attack'].includes(helper.state), 'the other pack came');
});
test('a shaman heals a badly hurt packmate', () => {
  const area = { id: 'flat', bounds: { x0: -60, z0: -60, x1: 60, z1: 60 }, spawn: { x: 0, z: 0 }, props: [], spawns: [], blockers: [] };
  const sh = Object.values(content.monsters).find(m => m.role === 'shaman' && m.abilities.some(a => a.kind === 'heal'));
  if (!sh) return;
  const w = createWorld({ seed: 4, content, area }); const p = addPlayer(w, 'p', newCharacter({})); p.hp = p.maxHp = 1e7; p.x = 0; p.z = 0;
  const s = makeFoe(w, sh, sh.levelRange[0], 6, 0, { pack: 'A' }), b = makeFoe(w, Object.values(content.monsters).find(m => m.role === 'brute'), sh.levelRange[0], 2, 0, { pack: 'A' });
  s.state = b.state = 'chase'; s.threat.set('p', 1); b.threat.set('p', 1); b.hp = b.maxHp * 0.3; const before = b.hp;
  run(w, 8);
  assert.ok(b.hp > before, 'healed');
});
