// Every monster, rare and boss in data/monsters.json builds with the bestiary kit, stays under its phone budget
// (ruling 14: monster ≤ 900 triangles, rare ≤ 1400, boss ≤ 4000, ≤ 6 materials) and animates through every state.
// Run: node --import /home/radgh/claude/playground/avatar-3d/tests/three-register.mjs --test tests/bestiary-kit.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMonster, animateMonster, triangleCount, materialCount, rowKind, rareScale, BUDGET, BUILT_IDS, RARE_IDS } from '../js/client/bestiary-kit.js';

const data = JSON.parse(readFileSync(new URL('../data/monsters.json', import.meta.url), 'utf8'));
const rows = [];
for (const [id, r] of Object.entries(data.monsters)) rows.push({ ...r, id });
for (const [id, r] of Object.entries(data.rares.list)) rows.push({ ...r, id });
for (const [id, r] of Object.entries(data.bosses)) if (id !== '_doc') rows.push({ ...r, id });

test('the bestiary has the expected shape', () => {
  assert.equal(rows.length, 58 + 11 + 8);
  for (const r of rows) if (rowKind(r) !== 'rare') assert.ok(r.look && r.look.bodyPlan, `${r.id} has a look`);
});

test('every row has its own builder (no body-plan stand-ins in the shipped set)', () => {
  const missing = rows.filter(r => rowKind(r) === 'rare' ? !RARE_IDS.includes(r.id) || !BUILT_IDS.includes(r.base) : !BUILT_IDS.includes(r.id)).map(r => r.id);
  assert.deepEqual(missing, []);
});

for (const row of rows) {
  const kind = rowKind(row);
  test(`${kind} ${row.id} builds under budget and animates`, () => {
    const g = buildMonster(row, { content: data });
    const u = g.userData;
    assert.ok(u.height > 0, 'height');
    assert.ok(u.radius > 0, 'radius');
    assert.ok(u.body && u.body.isObject3D, 'body');
    assert.ok(u.nodes.length > 0, 'animated nodes');
    const tri = triangleCount(g), mats = materialCount(g);
    assert.ok(tri <= BUDGET[kind], `${tri} triangles > ${BUDGET[kind]}`);
    assert.ok(mats <= BUDGET.materials, `${mats} materials > ${BUDGET.materials}`);
    // the size contract: height for things that stand, length for things that run, crawl, slither or fly
    const size = (kind === 'rare' ? data.monsters[row.base].size * rareScale(row) : row.size);
    const standing = u.height - (u.hover || 0) * u.scale;   // a flyer's height includes the height it hovers at
    assert.ok(standing > size * 0.2 && standing < size * 3.2, `${row.id} height ${standing.toFixed(2)} vs size ${size}`);
    for (const state of ['idle', 'walk', 'attack', 'cast', 'dead']) {
      for (const t of [0, 0.37, 1.9]) animateMonster(g, state, t, 0.016, { swing: 0.6, hit: 0.4, cast: state === 'cast', deadT: 0.5, landed: t > 1 });
      g.traverse(o => { if (o.isObject3D) for (const v of [o.position.x, o.position.y, o.position.z, o.rotation.x, o.scale.x]) assert.ok(Number.isFinite(v), `${row.id} ${state}: a transform went NaN`); });
    }
    // idle after a death: the pose comes back (nothing accumulates)
    animateMonster(g, 'dead', 2, 0.016, { deadT: 1 }); animateMonster(g, 'idle', 3, 0.016, {});
    assert.ok(Math.abs(u.body.rotation.x) < 0.2 && Math.abs(u.body.rotation.z) < 0.2, 'idle pose restored after death');
  });
}

test('a champion or rare rank adds an aura ring; a boss phase changes the look', () => {
  const champ = buildMonster({ ...data.monsters.hollowhorn_raider, id: 'hollowhorn_raider' }, { rank: 'champion' });
  assert.ok(champ.userData.aura, 'aura');
  const p1 = buildMonster({ ...data.bosses.harrowmund, id: 'harrowmund' }, { phase: 1 }), p3 = buildMonster({ ...data.bosses.harrowmund, id: 'harrowmund' }, { phase: 3 });
  assert.equal(p1.userData.candles.filter(f => f.visible).length, 4);
  assert.equal(p3.userData.candles.filter(f => f.visible).length, 12);
  const ruhk3 = buildMonster({ ...data.bosses.warlord_ruhk, id: 'warlord_ruhk' }, { phase: 3 });
  assert.ok(ruhk3.userData.stag, 'phase 3 Ruhk is mounted');
  assert.ok(triangleCount(ruhk3) <= BUDGET.boss);
});

test('materials and geometry are shared between instances', () => {
  const a = buildMonster({ ...data.monsters.brindle_wolf, id: 'brindle_wolf' }), b = buildMonster({ ...data.monsters.brindle_wolf, id: 'brindle_wolf' });
  const matsA = new Set(), geoA = new Set(); a.traverse(o => { if (o.isMesh) { if (!o.material.isMeshBasicMaterial) matsA.add(o.material); geoA.add(o.geometry); } });
  let sharedM = 0, sharedG = 0, total = 0; b.traverse(o => { if (o.isMesh) { total++; if (matsA.has(o.material)) sharedM++; if (geoA.has(o.geometry)) sharedG++; } });
  assert.equal(sharedG, total, 'every geometry is shared');
  assert.ok(sharedM > total * 0.8, 'lambert materials are shared (only the glow is per model)');
});

test('a row with an unknown body plan still builds (stand-in)', () => {
  const g = buildMonster({ id: 'nothing_like_this', size: 1.2, look: { bodyPlan: 'biped', palette: ['#123456', '#654321', '#abcdef', '#ffffff'] } });
  assert.ok(triangleCount(g) > 0 && g.userData.height > 0);
});
