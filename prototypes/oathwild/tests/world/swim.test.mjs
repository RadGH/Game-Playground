// Swimming (owner 2026-11-24: "I can't swim across water"): deep water is swum, not a wall — a hero walks down a river
// bank, swims across slower than walking and climbs out the far side, both ways; nothing spawns in deep water.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createTerrain } from '../../js/world/terrain.js';
import { createGround } from '../../js/game/ground.js';

const map = JSON.parse(fs.readFileSync(new URL('../../data/map.json', import.meta.url), 'utf8'));
const T = createTerrain(map), G = createGround(T, null, null);

// a straight line across the river east of Larkford, found from the terrain (not a hard-coded spot)
function crossing() {
  for (let z = -30; z <= 10; z += 5) {
    let a = null; for (let x = -250; x < -100; x += 0.5) if (T.swimmable(x, z)) { a = x; break; }
    if (a == null) continue;
    let b = a; while (T.swimmable(b, z)) b += 0.5;
    return { z, from: a - 10, to: b + 10 };
  }
  return null;
}
function walk(from, to, z) {
  let p = { x: from, z }, swum = 0, stuck = 0; const s = Math.sign(to - from);
  for (let i = 0; i < 2000 && (to - p.x) * s > 0; i++) {
    const sw = G.swimming(p.x, p.z); if (sw) swum++;
    const n = G.settle(p, { x: p.x + 5 * (sw ? 0.6 : 1) * 0.05 * s, z: p.z });
    if (n.x === p.x && ++stuck > 3) break;
    p = n;
  }
  return { x: p.x, swum };
}

test('a hero swims across a river and climbs out the far bank, both ways', () => {
  const c = crossing(); assert.ok(c, 'a river east of Larkford');
  const there = walk(c.from, c.to, c.z), back = walk(c.to, c.from, c.z);
  assert.ok(there.x >= c.to - 0.3, `east: stopped at ${there.x.toFixed(1)} of ${c.to}`);
  assert.ok(back.x <= c.from + 0.3, `west: stopped at ${back.x.toFixed(1)} of ${c.from}`);
  assert.ok(there.swum > 10 && back.swum > 10, 'part of the way is swum');
});

test('swimming height joins wading smoothly (no ledge at the deep edge), and the swimmer floats on the surface', () => {
  const c = crossing();
  let prev = null;
  for (let x = c.from; x <= c.to; x += 0.25) {
    const h = T.walkHeightAt(x, c.z);
    if (prev) assert.ok(Math.abs(h.y - prev.y) <= 0.35, `height jump at x ${x}: ${prev.y} → ${h.y}`);
    if (h.on === 'swim') assert.ok(Math.abs(h.y - (h.surface - map.limits.wadeDepth)) < 0.02);
    prev = h;
  }
});

test('nothing stands in deep water: walkable() (spawns, saved spots, scenery) stays dry ground or wading depth', () => {
  for (let x = map.bounds?.minX ?? -600; x < (map.bounds?.maxX ?? 600); x += 7) for (let z = map.bounds?.minZ ?? -400; z < (map.bounds?.maxZ ?? 400); z += 7) {
    if (T.swimmable(x, z)) assert.equal(T.walkable(x, z), false, `walkable deep water at ${x},${z}`);
  }
});
